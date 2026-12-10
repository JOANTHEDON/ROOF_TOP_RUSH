#!/usr/bin/env python3
"""sfx.py: find, audition and fetch free sound effects for a demo (Openverse audio API, mostly Freesound).

No key needed (anonymous limits: 100 requests a minute, 1000 a day). Licences: CC0 and public domain by default,
--allow-by adds CC BY (credited in CREDITS.md). NC, ND and SA are never returned. Needs ffmpeg for `get`.

  sfx.py search   "<query>" [--max-sec 3] [--min-sec 0] [-n 12] [--allow-by] [--any-source]
  sfx.py audition "<query>" <demo_dir> [-k 5] [same filters]  -> <demo_dir>/sfx/audition/<query>/01_....mp3
  sfx.py ui       <demo_dir> [--port 8765]                     -> http://127.0.0.1:8765: search, listen, Keep
  sfx.py get      <id> <demo_dir> --name <name> [--start S] [--dur S] [--keep-silence] [--fade 0.03] [--peak -1]
                                                                 -> <demo_dir>/sfx/<name>.mp3, line in CREDITS.md

`ui` is for the user: they listen and sort by ear, Keep runs `get`. The agent cannot hear: `search` ranks by duration and tags, `audition` lays out candidates the user plays, `get`
makes the final file (silence trimmed, peak normalised, short fade out). The original stays in sfx/src/.
"""
import argparse, json, os, re, shutil, ssl, subprocess, sys, time, urllib.parse, urllib.request, urllib.error

API = 'https://api.openverse.org/v1/audio/'


def ssl_context():
    """python.org builds on macOS ship without root certificates: try certifi, then the system bundle."""
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        pass
    for f in ('/etc/ssl/cert.pem', '/etc/ssl/certs/ca-certificates.crt'):
        if os.path.exists(f):
            return ssl.create_default_context(cafile=f)
    return ssl.create_default_context()


CTX = ssl_context()
UA = {'User-Agent': 'sfx-fetch/1.0'}
PAGE = 20          # anonymous maximum page size
MAX_PAGES = 12     # the anonymous cap: 240 results per query


def http(url, binary=False):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30, context=CTX) as r:
                data = r.read()
                return data if binary else json.loads(data)
        except urllib.error.HTTPError as e:
            if e.code == 429:
                sys.exit('Openverse rate limit hit (100/min, 1000/day anonymous): wait and retry.')
            if e.code >= 500 and attempt < 2:
                time.sleep(2); continue
            raise


def licences(a):
    return 'cc0,pdm,by' if a.allow_by else 'cc0,pdm'


def search(a):
    """Scan pages until n results fit the duration window."""
    from concurrent.futures import ThreadPoolExecutor
    q = {'q': a.query, 'license': licences(a), 'page_size': PAGE}
    if not a.any_source:
        q['source'] = 'freesound'
    # No `length=shortest`: with it the API repeats page 2 for every later page (checked 2026-12).
    fetch = lambda p: http(API + '?' + urllib.parse.urlencode({**q, 'page': p}))
    out, seen = [], set()

    def keep(d):
        for r in d.get('results', []):
            sec = (r.get('duration') or 0) / 1000
            if r['id'] not in seen and a.min_sec <= sec <= a.max_sec:
                seen.add(r['id'])
                out.append(r)

    first = fetch(1)
    keep(first)
    last = min(MAX_PAGES, first.get('page_count') or 1)
    nxt = 2
    with ThreadPoolExecutor(4) as ex:  # waves of 4 pages in parallel, stopping once there are enough
        while len(out) < a.n and nxt <= last:
            wave = range(nxt, min(nxt + 4, last + 1))
            for d in ex.map(fetch, wave):
                keep(d)
            nxt = wave[-1] + 1
    return out[:a.n]


def show(rows):
    if not rows:
        print('nothing in that duration window: widen --max-sec, change the words, or try --allow-by')
        return
    for i, r in enumerate(rows, 1):
        tags = ', '.join(t['name'] for t in (r.get('tags') or [])[:6])
        print(f"{i:2d}. {r['id']}  {r['duration'] / 1000:5.1f}s  {r['license']:4s}  {r['title'][:48]}")
        print(f"    tags: {tags}")
        print(f"    {r['foreign_landing_url']}")


def slug(s):
    return re.sub(r'[^a-z0-9]+', '_', s.lower()).strip('_')[:40] or 'sound'


def download(r, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(http(r['url'], binary=True))


def ext(r):
    m = re.search(r'\.(mp3|ogg|wav|flac|m4a|aac|opus)(\?|$)', r['url'], re.I)
    return (m.group(1) if m else r.get('filetype') or 'mp3').lower()


def audition(a):
    rows = search(a)
    show(rows)
    d = os.path.join(a.demo_dir, 'sfx', 'audition', slug(a.query))
    for i, r in enumerate(rows[:a.k], 1):
        p = os.path.join(d, f"{i:02d}_{slug(r['title'])}__{r['id'][:8]}.{ext(r)}")
        download(r, p)
    print(f'\n{min(a.k, len(rows))} candidates in {d}\nAsk the user to play them, then: sfx.py get <id> {a.demo_dir} --name <name>')


def ffmpeg(*args):
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', *args], check=True)


def peak_db(path):
    p = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-af', 'volumedetect', '-f', 'null', '-'],
                       capture_output=True, text=True)
    m = re.search(r'max_volume: (-?[\d.]+) dB', p.stderr)
    return float(m.group(1)) if m else 0.0


def duration(path):
    p = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
                       capture_output=True, text=True)
    return float(p.stdout.strip() or 0)


def get(a):
    """Fetch, trim, normalise and credit one sound; returns a one-line summary. Raises ValueError on refusal."""
    if not shutil.which('ffmpeg'):
        raise ValueError('ffmpeg not found')
    a.name = slug(a.name)
    r = http(API + urllib.parse.quote(a.id) + '/')
    if r['license'] not in ('cc0', 'pdm', 'by'):
        raise ValueError(f"licence {r['license']} is not allowed here (cc0, pdm, by only)")
    root = os.path.join(a.demo_dir, 'sfx')
    src = os.path.join(root, 'src', f"{a.name}__{r['id'][:8]}.{ext(r)}")
    download(r, src)

    chain = []
    if a.start or a.dur:
        chain.append(f'atrim=start={a.start}' + (f':duration={a.dur}' if a.dur else '') + ',asetpts=PTS-STARTPTS')
    if not a.keep_silence:  # leading and trailing silence below -50 dB
        s = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.01'
        chain += [s, 'areverse', s, 'areverse']
    tmp = os.path.join(root, f'.{a.name}.wav')
    ffmpeg('-i', src, *(['-af', ','.join(chain)] if chain else []), tmp)
    length = duration(tmp)
    gain = a.peak - peak_db(tmp)
    post = [f'volume={gain:.2f}dB']
    if a.fade and length > 4 * a.fade:
        post.append(f'afade=t=out:st={length - a.fade:.3f}:d={a.fade}')
    out = os.path.join(root, f'{a.name}.mp3')
    ffmpeg('-i', tmp, '-af', ','.join(post), '-c:a', 'libmp3lame', '-q:a', '2', out)
    os.remove(tmp)

    credit = f"- `{a.name}.mp3`: {r['attribution']} Source: {r['foreign_landing_url']}\n"
    cpath = os.path.join(root, 'CREDITS.md')
    old = open(cpath).read() if os.path.exists(cpath) else '# Sound credits\n\n'
    old = ''.join(l for l in old.splitlines(True) if not l.startswith(f'- `{a.name}.mp3`'))
    with open(cpath, 'w') as f:
        f.write(old + credit)
    need = 'attribution REQUIRED (CC BY): keep CREDITS.md with the demo' if r['license'] == 'by' else 'no attribution required'
    return f"{out}  {length:.2f}s  {os.path.getsize(out) // 1024} KB  gain {gain:+.1f} dB  [{r['license']}: {need}]"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)

    def filters(p):
        p.add_argument('--min-sec', type=float, default=0)
        p.add_argument('--max-sec', type=float, default=5)
        p.add_argument('-n', type=int, default=12)
        p.add_argument('--allow-by', action='store_true', help='include CC BY (attribution required)')
        p.add_argument('--any-source', action='store_true', help='not only Freesound (Wikimedia, Jamendo music)')

    p = sub.add_parser('search'); p.add_argument('query'); filters(p)
    p = sub.add_parser('audition'); p.add_argument('query'); p.add_argument('demo_dir'); filters(p)
    p.add_argument('-k', type=int, default=5)
    p = sub.add_parser('get'); p.add_argument('id'); p.add_argument('demo_dir')
    p.add_argument('--name', required=True)
    p.add_argument('--start', type=float, default=0)
    p.add_argument('--dur', type=float, default=0)
    p.add_argument('--keep-silence', action='store_true')
    p.add_argument('--fade', type=float, default=0.03, help='fade out, seconds')
    p.add_argument('--peak', type=float, default=-1.0, help='peak level, dBFS')
    p = sub.add_parser('ui', help='local page to search, listen and keep sounds')
    p.add_argument('demo_dir'); p.add_argument('--port', type=int, default=8765)
    a = ap.parse_args()
    if a.cmd == 'search':
        show(search(a))
    elif a.cmd == 'audition':
        audition(a)
    elif a.cmd == 'ui':
        from sfx_ui import serve
        serve(a.demo_dir, a.port)
    else:
        try:
            print(get(a))
        except ValueError as e:
            sys.exit(str(e))


if __name__ == '__main__':
    main()
