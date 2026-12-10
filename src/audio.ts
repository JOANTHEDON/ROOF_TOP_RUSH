import { Howl, Howler } from 'howler';

export type SfxName =
  | 'coin'
  | 'jump'
  | 'land'
  | 'crash'
  | 'pigeon'
  | 'upgrade'
  | 'click';

export class AudioManager {
  private unlocked = false;
  private muted = false;
  private bgm: Howl;
  private engine: Howl;
  private rain: Howl;
  private engineId: number | null = null;
  private rainId: number | null = null;
  private sfx: Record<SfxName, Howl>;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
    Howler.mute(this.muted);

    this.bgm = new Howl({
      src: ['assets/audio/bgm_chase.mp3'],
      loop: true,
      volume: 0.34,
      preload: true,
    });

    this.engine = new Howl({
      src: ['assets/audio/sfx_engine.wav'],
      loop: true,
      volume: 0.16,
      preload: true,
    });

    this.rain = new Howl({
      src: ['assets/audio/sfx_rain.wav'],
      loop: true,
      volume: 0.0,
      preload: true,
    });

    this.sfx = {
      coin: new Howl({ src: ['assets/audio/sfx_coin.wav'], volume: 0.45 }),
      jump: new Howl({ src: ['assets/audio/sfx_jump.wav'], volume: 0.50 }),
      land: new Howl({ src: ['assets/audio/sfx_land.wav'], volume: 0.48 }),
      crash: new Howl({ src: ['assets/audio/sfx_crash.wav'], volume: 0.58 }),
      pigeon: new Howl({ src: ['assets/audio/sfx_pigeon.wav'], volume: 0.42 }),
      upgrade: new Howl({ src: ['assets/audio/sfx_upgrade.wav'], volume: 0.55 }),
      click: new Howl({ src: ['assets/audio/sfx_click.wav'], volume: 0.40 }),
    };
  }

  public unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    if (!this.bgm.playing()) {
      this.bgm.play();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    Howler.mute(this.muted);
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public play(name: SfxName, rate = 1.0): void {
    if (!this.unlocked || this.muted) return;
    const h = this.sfx[name];
    const id = h.play();
    if (rate !== 1.0) {
      h.rate(rate, id);
    }
  }

  public setDrivingAudio(active: boolean, speedNorm: number, rainLevel: number): void {
    if (!this.unlocked) return;

    if (active && !this.muted) {
      if (this.engineId === null || !this.engine.playing(this.engineId)) {
        this.engineId = this.engine.play();
      }
      const targetRate = 0.72 + Math.min(1.2, Math.max(0, speedNorm)) * 0.88;
      this.engine.rate(targetRate, this.engineId);
      this.engine.volume(0.11 + Math.min(1, speedNorm) * 0.11, this.engineId);
    } else if (this.engineId !== null && this.engine.playing(this.engineId)) {
      this.engine.stop(this.engineId);
      this.engineId = null;
    }

    if (active && rainLevel > 0.02 && !this.muted) {
      if (this.rainId === null || !this.rain.playing(this.rainId)) {
        this.rainId = this.rain.play();
      }
      this.rain.volume(rainLevel * 0.28, this.rainId);
    } else if (this.rainId !== null && this.rain.playing(this.rainId)) {
      this.rain.stop(this.rainId);
      this.rainId = null;
    }
  }
}
