import numpy as np
from scipy.io import wavfile
import os

SR = 22050
OUT = "/workspace/assets/audio"
os.makedirs(OUT, exist_ok=True)


def save_wav(name, data):
    peak = np.max(np.abs(data))
    if peak > 0:
        data = data / peak * 0.82
    pcm = np.int16(np.clip(data, -1.0, 1.0) * 32767)
    wavfile.write(os.path.join(OUT, name), SR, pcm)
    print(f"Wrote {name} ({len(pcm) / SR:.2f}s)")


def make_coin():
    t = np.linspace(0, 0.34, int(SR * 0.34), False)
    s1 = np.sin(2 * np.pi * 1046.5 * t) * np.exp(-t * 14) * (t < 0.14)
    t2 = np.maximum(0, t - 0.075)
    s2 = (np.sin(2 * np.pi * 1567.98 * t2) + 0.35 * np.sin(2 * np.pi * 3135.96 * t2)) * np.exp(-t2 * 10) * (t >= 0.075)
    save_wav("sfx_coin.wav", s1 + s2)


def make_jump():
    dur = 0.42
    t = np.linspace(0, dur, int(SR * dur), False)
    freq = 220 + 580 * (t / dur) ** 1.3 + 40 * np.sin(2 * np.pi * 18 * t)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    env = np.sin(np.pi * t / dur) ** 0.6 * np.exp(-t * 2.5)
    sig = (np.sin(phase) + 0.3 * np.sin(2 * phase)) * env
    save_wav("sfx_jump.wav", sig)


def make_land():
    dur = 0.22
    t = np.linspace(0, dur, int(SR * dur), False)
    freq = 140 * np.exp(-t * 12) + 45
    phase = 2 * np.pi * np.cumsum(freq) / SR
    noise = np.random.default_rng(7).normal(0, 0.25, len(t)) * np.exp(-t * 24)
    sig = np.sin(phase) * np.exp(-t * 14) + noise
    save_wav("sfx_land.wav", sig)


def make_crash():
    dur = 0.65
    t = np.linspace(0, dur, int(SR * dur), False)
    rng = np.random.default_rng(42)
    # Cartoon metallic bonk + tire screech
    bonk = np.sin(2 * np.pi * (190 * np.exp(-t * 9) + 55) * t) * np.exp(-t * 7)
    noise = rng.normal(0, 1.0, len(t)) * np.exp(-t * 9) * 0.55
    screech_t = np.maximum(0, t - 0.08)
    screech = np.sin(2 * np.pi * (920 - 300 * screech_t) * screech_t) * np.exp(-screech_t * 5) * (t > 0.08) * 0.35
    save_wav("sfx_crash.wav", bonk + noise + screech)


def make_pigeon():
    dur = 0.45
    t = np.linspace(0, dur, int(SR * dur), False)
    rng = np.random.default_rng(99)
    # Flutter bursts + comical coo
    flutter = rng.normal(0, 1.0, len(t)) * (0.5 + 0.5 * np.sin(2 * np.pi * 24 * t)) * np.exp(-t * 5) * 0.45
    coo_freq = 540 + 180 * np.sin(2 * np.pi * 7 * t)
    coo = np.sin(2 * np.pi * np.cumsum(coo_freq) / SR) * np.exp(-t * 6.5) * 0.55
    save_wav("sfx_pigeon.wav", flutter + coo)


def make_upgrade():
    dur = 0.65
    t = np.linspace(0, dur, int(SR * dur), False)
    notes = [(0.0, 523.25), (0.10, 659.25), (0.20, 783.99), (0.30, 1046.50)]
    sig = np.zeros_like(t)
    for start, f in notes:
        dt = np.maximum(0, t - start)
        mask = t >= start
        sig += (np.sin(2 * np.pi * f * dt) + 0.3 * np.sin(4 * np.pi * f * dt)) * np.exp(-dt * 6.5) * mask
    save_wav("sfx_upgrade.wav", sig)


def make_click():
    dur = 0.09
    t = np.linspace(0, dur, int(SR * dur), False)
    sig = np.sin(2 * np.pi * (680 - 240 * t / dur) * t) * np.exp(-t * 45)
    save_wav("sfx_click.wav", sig)


def make_engine():
    # Seamless 2.0s quirky compact car purr loop
    dur = 2.0
    n = int(SR * dur)
    t = np.linspace(0, dur, n, False)
    # Exact integer cycles in 2.0s for seamless loop
    f0 = 52.0  # 104 cycles in 2s
    sig = (
        0.50 * np.sin(2 * np.pi * f0 * t)
        + 0.30 * np.sin(2 * np.pi * (f0 * 2) * t)
        + 0.16 * np.sin(2 * np.pi * (f0 * 3) * t)
        + 0.08 * np.sin(2 * np.pi * (f0 * 4) * t)
    )
    # Slight quirky sputter modulation (6 Hz exact)
    sig *= 0.85 + 0.15 * np.sin(2 * np.pi * 6.0 * t)
    save_wav("sfx_engine.wav", sig * 0.35)


def make_rain():
    # Seamless 3.0s filtered pink-ish rain loop
    dur = 3.0
    n = int(SR * dur)
    rng = np.random.default_rng(123)
    white = rng.normal(0, 1.0, n)
    # Simple FFT band-shape for soft rain patter
    spec = np.fft.rfft(white)
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    filt = np.exp(-((freqs - 1800.0) / 1400.0) ** 2) + 0.35 * np.exp(-((freqs - 5200.0) / 2200.0) ** 2)
    rain = np.fft.irfft(spec * filt, n=n)
    save_wav("sfx_rain.wav", rain * 0.45)


if __name__ == "__main__":
    make_coin()
    make_jump()
    make_land()
    make_crash()
    make_pigeon()
    make_upgrade()
    make_click()
    make_engine()
    make_rain()
    print("All SFX generated!")
