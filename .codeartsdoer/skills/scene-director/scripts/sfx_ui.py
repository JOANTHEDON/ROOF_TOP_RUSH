"""sfx_ui.py: the listening page behind `sfx.py ui <demo_dir>` (127.0.0.1 only, stdlib only).

The user searches, plays candidates straight from the Freesound CDN, sorts by ear (arrow keys move and play, Space
replays, K keeps), and Keep runs sfx.get into <demo_dir>/sfx/ with its credit. The Kept column plays the final files.
"""
import argparse, json, os, re, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from sfx import get, search, slug

PAGE_HTML = r"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>SFX picker</title>
<style>
:root{--bg:#121316;--panel:#1a1c20;--line:#2a2d33;--text:#e7e8ea;--dim:#8b8f97;--accent:#7cc4ff;--ok:#7ddc9a;--warn:#f0c674}
*{box-sizing:border-box}body{margin:0;font:14px/1.4 -apple-system,system-ui,sans-serif;background:var(--bg);color:var(--text)}
header{position:sticky;top:0;z-index:2;display:flex;gap:10px;align-items:center;padding:12px 16px;background:var(--panel);border-bottom:1px solid var(--line)}
header input[type=text]{flex:1;min-width:180px}
input,button{font:inherit;color:inherit;background:#0e0f11;border:1px solid var(--line);border-radius:6px;padding:6px 8px}
input[type=number]{width:62px}button{cursor:pointer;background:#24272d}button:hover{border-color:var(--accent)}
label{color:var(--dim);display:flex;gap:4px;align-items:center;white-space:nowrap}
main{display:grid;grid-template-columns:1fr 340px;gap:0;min-height:calc(100vh - 58px)}
#results{padding:8px 16px}#kept{border-left:1px solid var(--line);padding:12px 16px;background:var(--panel)}
.row{display:grid;grid-template-columns:34px 1fr auto;gap:10px;align-items:center;padding:8px;border-radius:8px;border:1px solid transparent}
.row.sel{border-color:var(--accent);background:#17202a}.row:hover{background:#181a1e}
.play{width:34px;height:34px;border-radius:50%;padding:0}.title{font-weight:600}
.meta{color:var(--dim);font-size:12px}.meta a{color:var(--dim)}
.badge{display:inline-block;font-size:11px;padding:1px 6px;border-radius:4px;margin-right:6px;background:#23332a;color:var(--ok)}
.badge.by{background:#3a3220;color:var(--warn)}
.keep{display:flex;gap:6px;align-items:center}.keep input[type=text]{width:130px}.keep input[type=number]{width:54px}
.bar{height:3px;background:var(--line);border-radius:2px;margin-top:5px;overflow:hidden}.bar i{display:block;height:100%;width:0;background:var(--accent)}
#status{color:var(--dim);padding:8px 0}h2{font-size:13px;color:var(--dim);text-transform:uppercase;letter-spacing:.06em;margin:4px 0 10px}
.k{margin-bottom:12px}.k audio{width:100%;height:30px}.k .meta{word-break:break-word}kbd{border:1px solid var(--line);border-radius:3px;padding:0 4px;font-size:11px}
</style></head><body>
<header>
 <input id="q" type="text" placeholder="whoosh, ui click, footsteps gravel, door creak..." autofocus>
 <label>min <input id="min" type="number" step="0.5" value="0">s</label>
 <label>max <input id="max" type="number" step="0.5" value="5">s</label>
 <label><input id="by" type="checkbox"> CC BY</label>
 <label><input id="any" type="checkbox"> all sources</label>
 <button id="go">Search</button>
</header>
<main>
 <section id="results"><div id="status"><kbd>↑</kbd><kbd>↓</kbd> move and play · <kbd>Space</kbd> replay · <kbd>K</kbd> keep · start / dur trim the source (s)</div><div id="list"></div></section>
 <aside id="kept"><h2>Kept in <span id="dir"></span></h2><div id="klist"></div></aside>
</main>
<script>
const $=s=>document.querySelector(s), audio=new Audio(); let rows=[], sel=-1, query='';
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'').slice(0,40)||'sound';
async function doSearch(){
  query=$('#q').value.trim(); if(!query) return; $('#status').textContent='Searching...'; $('#list').innerHTML='';
  const p=new URLSearchParams({q:query,min:$('#min').value,max:$('#max').value,by:$('#by').checked?1:0,any:$('#any').checked?1:0});
  const r=await fetch('/api/search?'+p); const d=await r.json();
  if(d.error){$('#status').textContent=d.error;return}
  rows=d.results; $('#status').textContent=rows.length?`${rows.length} results`:'Nothing in that window: widen max, change words, or allow CC BY.';
  $('#list').innerHTML=rows.map((r,i)=>`<div class="row" data-i="${i}">
    <button class="play" data-i="${i}">▶</button>
    <div><div class="title">${esc(r.title)}</div>
      <div class="meta"><span class="badge ${r.license==='by'?'by':''}">${r.license.toUpperCase()}</span>${r.sec.toFixed(1)} s · ${esc(r.creator||'')} · ${esc(r.tags.join(', '))} · <a href="${r.page}" target="_blank">page ↗</a></div>
      <div class="bar"><i></i></div></div>
    <div class="keep"><input type="text" value="${slug(query)}" title="file name"><input type="number" step="0.1" placeholder="start" title="start (s)"><input type="number" step="0.1" placeholder="dur" title="duration (s)"><button class="kbtn" data-i="${i}">Keep</button></div></div>`).join('');
  sel=-1; if(rows.length) select(0,false);
}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function rowEl(i){return document.querySelector(`.row[data-i="${i}"]`)}
function select(i,play=true){
  if(i<0||i>=rows.length) return; rowEl(sel)?.classList.remove('sel'); sel=i; const el=rowEl(i); el.classList.add('sel');
  el.scrollIntoView({block:'nearest'}); if(play) playRow(i);
}
function playRow(i){
  document.querySelectorAll('.play').forEach(b=>b.textContent='▶');
  if(audio.dataset.i==i && !audio.paused){audio.pause();return}
  if(audio.dataset.i!=i){audio.src=rows[i].url; audio.dataset.i=i} audio.currentTime=0; audio.play(); rowEl(i).querySelector('.play').textContent='❚❚';
}
audio.ontimeupdate=()=>{const el=rowEl(audio.dataset.i); if(el&&audio.duration) el.querySelector('.bar i').style.width=(100*audio.currentTime/audio.duration)+'%'};
audio.onended=()=>document.querySelectorAll('.play').forEach(b=>b.textContent='▶');
async function keep(i){
  const el=rowEl(i), [name,start,dur]=el.querySelectorAll('.keep input'), b=el.querySelector('.kbtn');
  b.textContent='...'; b.disabled=true;
  const r=await fetch('/api/get',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:rows[i].id,name:name.value,start:+start.value||0,dur:+dur.value||0})});
  const d=await r.json(); b.disabled=false; b.textContent=d.error?'Error':'Kept ✓'; if(d.error) alert(d.error); loadKept();
}
async function loadKept(){
  const d=await (await fetch('/api/kept')).json(); $('#dir').textContent=d.dir;
  $('#klist').innerHTML=d.files.length?d.files.map(f=>`<div class="k"><div class="title">${esc(f.name)}</div><audio controls preload="none" src="/kept/${encodeURIComponent(f.name)}?t=${f.mtime}"></audio><div class="meta">${f.sec.toFixed(2)} s · ${esc(f.credit)}</div></div>`).join(''):'<div class="meta">Nothing kept yet.</div>';
}
$('#go').onclick=doSearch; $('#q').onkeydown=e=>{if(e.key==='Enter')doSearch()};
$('#list').onclick=e=>{const t=e.target; if(t.classList.contains('play')) {select(+t.dataset.i,false);playRow(+t.dataset.i)} else if(t.classList.contains('kbtn')) keep(+t.dataset.i); else if(t.closest('.row')&&!t.closest('.keep')&&t.tagName!=='A') select(+t.closest('.row').dataset.i)};
document.onkeydown=e=>{ if(e.target.tagName==='INPUT') return;
  if(e.key==='ArrowDown'){e.preventDefault();select(sel+1)} else if(e.key==='ArrowUp'){e.preventDefault();select(sel-1)}
  else if(e.key===' '){e.preventDefault();if(sel>=0){audio.pause();audio.dataset.i=-1;playRow(sel)}} else if(e.key==='k'||e.key==='K'){if(sel>=0)keep(sel)} };
loadKept();
</script></body></html>"""


def serve(demo_dir, port):
    demo_dir = os.path.abspath(os.path.expanduser(demo_dir))
    root = os.path.join(demo_dir, 'sfx')

    def kept():
        credits = {}
        cpath = os.path.join(root, 'CREDITS.md')
        if os.path.exists(cpath):
            for line in open(cpath):
                m = re.match(r'- `([^`]+)`: (.*)', line)
                if m:
                    credits[m.group(1)] = m.group(2).strip()
        files = []
        if os.path.isdir(root):
            from sfx import duration
            for f in sorted(os.listdir(root)):
                if f.endswith('.mp3'):
                    p = os.path.join(root, f)
                    files.append({'name': f, 'sec': duration(p), 'mtime': int(os.path.getmtime(p)),
                                  'credit': credits.get(f, '')})
        return {'dir': demo_dir, 'files': files}

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def send(self, code, body, ctype='application/json'):
            data = body if isinstance(body, bytes) else (body if ctype != 'application/json' else json.dumps(body)).encode()
            self.send_response(code)
            self.send_header('Content-Type', ctype)
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            u = urllib.parse.urlparse(self.path)
            q = dict(urllib.parse.parse_qsl(u.query))
            if u.path == '/':
                return self.send(200, PAGE_HTML, 'text/html; charset=utf-8')
            if u.path == '/api/search':
                a = argparse.Namespace(query=q.get('q', ''), min_sec=float(q.get('min') or 0),
                                       max_sec=float(q.get('max') or 5), n=40, allow_by=q.get('by') == '1',
                                       any_source=q.get('any') == '1')
                try:
                    res = search(a)
                except SystemExit as e:  # rate limit message
                    return self.send(200, {'error': str(e)})
                except Exception as e:
                    return self.send(200, {'error': f'search failed: {e}'})
                return self.send(200, {'results': [{
                    'id': r['id'], 'title': r['title'], 'sec': (r.get('duration') or 0) / 1000, 'license': r['license'],
                    'creator': r.get('creator'), 'url': r['url'], 'page': r['foreign_landing_url'],
                    'tags': [t['name'] for t in (r.get('tags') or [])[:6]]} for r in res]})
            if u.path == '/api/kept':
                return self.send(200, kept())
            m = re.fullmatch(r'/kept/([a-z0-9_]+\.mp3)', u.path)
            if m and os.path.exists(os.path.join(root, m.group(1))):
                return self.send(200, open(os.path.join(root, m.group(1)), 'rb').read(), 'audio/mpeg')
            self.send(404, {'error': 'not found'})

        def do_POST(self):
            if self.path != '/api/get':
                return self.send(404, {'error': 'not found'})
            b = json.loads(self.rfile.read(int(self.headers.get('Content-Length', 0))) or b'{}')
            a = argparse.Namespace(id=str(b.get('id', '')), demo_dir=demo_dir, name=str(b.get('name') or 'sound'),
                                   start=float(b.get('start') or 0), dur=float(b.get('dur') or 0),
                                   keep_silence=False, fade=0.03, peak=-1.0)
            try:
                return self.send(200, {'ok': get(a)})
            except SystemExit as e:
                return self.send(200, {'error': str(e)})
            except Exception as e:
                return self.send(200, {'error': f'{type(e).__name__}: {e}'})

    srv = ThreadingHTTPServer(('127.0.0.1', port), H)
    print(f'SFX picker on http://127.0.0.1:{port}  (kept sounds go to {root}; Ctrl+C to stop)')
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
