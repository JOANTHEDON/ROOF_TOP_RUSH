#!/usr/bin/env python3
"""What an engine recording and a synthesised engine can be compared on, since the agent hears nothing.
usage: sound_traits.py <wav>[@from:to seconds] ...
Prints, per file: level, crest factor, share of energy per octave band, centroid, the pitch found (lowest strong
line and the spacing of the lines), how many spectral lines stand out, how much of the energy sits on lines (tonal)
against between them (noise), how much the cycle-to-cycle level moves, and the slope of the spectrum."""
import sys, wave, numpy as np
from scipy import signal

def load(spec):
    path, _, cut = spec.partition('@')
    w = wave.open(path); rate = w.getframerate(); n = w.getnframes(); ch = w.getnchannels()
    x = np.frombuffer(w.readframes(n), dtype='<i2').astype(float) / 32768
    if ch > 1: x = x.reshape(-1, ch).mean(axis=1)
    if cut:
        a, b = (float(v) for v in cut.split(':')); x = x[int(a * rate):int(b * rate)]
    return x, rate

def traits(x, rate):
    out = {}
    rms = np.sqrt(np.mean(x * x)); out['rms dB'] = round(20 * np.log10(rms + 1e-12), 1)
    out['crest dB'] = round(20 * np.log10(np.max(np.abs(x)) / (rms + 1e-12)), 1)
    f, p = signal.welch(x, rate, nperseg=min(len(x), 8192), noverlap=None)
    tot = p.sum()
    bands = [(31, 63), (63, 125), (125, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (8000, 16000)]
    out['octaves dB'] = ' '.join('%5.1f' % (10 * np.log10(p[(f >= a) & (f < b)].sum() / tot + 1e-12)) for a, b in bands)
    out['centroid Hz'] = int((f * p).sum() / tot)
    keep = (f > 60) & (f < 6000) & (p > 0)
    slope = np.polyfit(np.log2(f[keep]), 10 * np.log10(p[keep]), 1)[0]; out['slope dB/oct'] = round(slope, 1)
    # spectral lines on short frames, so that a moving pitch does not smear them
    size = 4096 if rate >= 32000 else 2048; hop = size // 2; win = np.hanning(size)
    tonal, lines, f0s, wob = [], [], [], []
    for at in range(0, len(x) - size, hop):
        frame = x[at:at + size] * win; s = np.abs(np.fft.rfft(frame)) ** 2; ff = np.fft.rfftfreq(size, 1 / rate)
        lim = ff < 4000; s = s[lim]; ff = ff[lim]
        floor = signal.medfilt(s, 31) + 1e-15
        peaks, _ = signal.find_peaks(s, height=floor * 8, distance=2)
        if len(peaks) < 3: continue
        on = sum(s[max(0, k - 2):k + 3].sum() for k in peaks)
        tonal.append(on / s.sum()); lines.append(len(peaks))
        # the pitch by autocorrelation of the frame, within 25..700 Hz
        ac = np.fft.irfft(np.abs(np.fft.rfft(x[at:at + size] * win)) ** 2); lo, hi = int(rate / 700), int(rate / 25)
        lag = lo + np.argmax(ac[lo:hi]); f0s.append(rate / lag)
    out['lines per frame'] = round(float(np.mean(lines)), 1) if lines else 0
    out['tonal share'] = round(float(np.mean(tonal)), 2) if tonal else 0
    out['pitch Hz (min..max)'] = '%d..%d' % (min(f0s), max(f0s)) if f0s else '-'
    # level movement: the envelope over 5 ms, its swing within 40 ms (cycles) and within 0.5 s (breathing)
    env = np.sqrt(signal.lfilter(np.ones(int(rate * 0.005)) / int(rate * 0.005), 1, x * x) + 1e-12)
    e = 20 * np.log10(env[::int(rate * 0.005)] + 1e-9)
    out['level swing dB (fast)'] = round(float(np.std(np.diff(e))), 2)
    mod_f, mod_p = signal.welch(env - env.mean(), rate, nperseg=min(len(env), rate))
    share = lambda a, b: mod_p[(mod_f >= a) & (mod_f < b)].sum() / (env.mean() ** 2 * len(env) / rate + 1e-12)
    out['envelope mod 4-20 Hz'] = '%.2e' % share(4, 20); out['envelope mod 20-150 Hz'] = '%.2e' % share(20, 150)
    return out

if __name__ == '__main__':
    rows = [(s, traits(*load(s))) for s in sys.argv[1:]]
    for key in rows[0][1]:
        print(key)
        for s, t in rows: print('   %-58s %s' % (s.split('/')[-1], t[key]))
