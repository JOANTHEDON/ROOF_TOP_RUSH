import { GameScreen, GameStateSnapshot, InputState, UPGRADES, UpgradeId } from './types';

export interface UICallbacks {
  onStart: () => void;
  onRetry: () => void;
  onPause: () => void;
  onResume: () => void;
  onTitle: () => void;
  onToggleMute: () => boolean;
  onBuyUpgrade: (id: UpgradeId) => boolean;
  onAnyInteraction: () => void;
}

export class GameUI {
  private hudTop = document.getElementById('hud-top')!;
  private hudBottom = document.getElementById('hud-bottom')!;
  private hudHearts = document.getElementById('hud-hearts')!;
  private hudShield = document.getElementById('hud-shield')!;
  private hudCoins = document.getElementById('hud-coins')!;
  private hudDist = document.getElementById('hud-dist')!;
  private hudSlope = document.getElementById('hud-slope')!;
  private hudRain = document.getElementById('hud-rain')!;
  private hudSpeed = document.getElementById('hud-speed')!;
  private popupEl = document.getElementById('comic-popup')!;

  private screenTitle = document.getElementById('screen-title')!;
  private screenGarage = document.getElementById('screen-garage')!;
  private screenPause = document.getElementById('screen-pause')!;
  private screenGameOver = document.getElementById('screen-gameover')!;

  private titleBank = document.getElementById('title-bank')!;
  private garageBank = document.getElementById('garage-bank')!;
  private garageGrid = document.getElementById('garage-grid')!;

  private goDist = document.getElementById('go-dist')!;
  private goCoins = document.getElementById('go-coins')!;
  private goBest = document.getElementById('go-best')!;

  private btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  private btnLeft = document.getElementById('btn-left') as HTMLButtonElement;
  private btnRight = document.getElementById('btn-right') as HTMLButtonElement;
  private btnBrake = document.getElementById('btn-brake') as HTMLButtonElement;
  private btnGas = document.getElementById('btn-gas') as HTMLButtonElement;

  private popupTimer: number | null = null;
  private garageReturnTo: GameScreen = 'title';
  private lastScreen: GameScreen = 'title';
  private callbacks: UICallbacks;

  constructor(input: InputState, callbacks: UICallbacks) {
    this.callbacks = callbacks;

    // Button listeners
    document.getElementById('btn-start')!.addEventListener('click', () => {
      callbacks.onAnyInteraction();
      callbacks.onStart();
    });
    document.getElementById('btn-title-garage')!.addEventListener('click', () => {
      callbacks.onAnyInteraction();
      this.openGarage('title');
    });
    document.getElementById('btn-garage-drive')!.addEventListener('click', () => {
      callbacks.onAnyInteraction();
      this.closeGarage();
      callbacks.onStart();
    });
    document.getElementById('btn-garage-back')!.addEventListener('click', () => {
      callbacks.onAnyInteraction();
      this.closeGarage();
      this.setScreen(this.garageReturnTo);
    });
    document.getElementById('btn-pause')!.addEventListener('click', () => {
      callbacks.onAnyInteraction();
      callbacks.onPause();
    });
    document.getElementById('btn-resume')!.addEventListener('click', () => {
      callbacks.onAnyInteraction();
      callbacks.onResume();
    });
    document.getElementById('btn-pause-restart')!.addEventListener('click', () => {
      callbacks.onAnyInteraction();
      callbacks.onRetry();
    });
    document.getElementById('btn-pause-title')!.addEventListener('click', () => {
      callbacks.onAnyInteraction();
      callbacks.onTitle();
    });
    document.getElementById('btn-retry')!.addEventListener('click', () => {
      callbacks.onAnyInteraction();
      callbacks.onRetry();
    });
    document.getElementById('btn-go-garage')!.addEventListener('click', () => {
      callbacks.onAnyInteraction();
      this.openGarage('gameover');
    });
    document.getElementById('btn-go-title')!.addEventListener('click', () => {
      callbacks.onAnyInteraction();
      callbacks.onTitle();
    });
    this.btnMute.addEventListener('click', () => {
      callbacks.onAnyInteraction();
      const muted = callbacks.onToggleMute();
      this.setMuteLabel(muted);
    });

    // Touch & pointer controls for continuous steering and pedals
    this.bindHoldButton(this.btnLeft, (down) => {
      input.left = down;
    });
    this.bindHoldButton(this.btnRight, (down) => {
      input.right = down;
    });
    this.bindHoldButton(this.btnBrake, (down) => {
      input.brake = down;
    });
    this.bindHoldButton(this.btnGas, (down) => {
      input.gas = down;
    });
  }

  private bindHoldButton(btn: HTMLButtonElement, onChange: (down: boolean) => void): void {
    const down = (e: Event) => {
      e.preventDefault();
      this.callbacks.onAnyInteraction();
      btn.classList.add('pressed');
      onChange(true);
    };
    const up = (e: Event) => {
      e.preventDefault();
      btn.classList.remove('pressed');
      onChange(false);
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  }

  public setMuteLabel(muted: boolean): void {
    this.btnMute.textContent = muted ? 'MUTED' : 'SFX ON';
  }

  public setScreen(screen: GameScreen): void {
    this.lastScreen = screen;
    this.screenTitle.classList.toggle('visible', screen === 'title');
    this.screenPause.classList.toggle('visible', screen === 'paused');
    this.screenGameOver.classList.toggle('visible', screen === 'gameover');
    this.screenGarage.classList.remove('visible');

    const inGame = screen === 'playing' || screen === 'paused';
    this.hudTop.classList.toggle('visible', inGame);
    this.hudBottom.classList.toggle('visible', screen === 'playing');
  }

  public openGarage(returnTo: GameScreen): void {
    this.garageReturnTo = returnTo;
    this.screenTitle.classList.remove('visible');
    this.screenGameOver.classList.remove('visible');
    this.screenGarage.classList.add('visible');
  }

  public closeGarage(): void {
    this.screenGarage.classList.remove('visible');
  }

  public renderGarage(bankCoins: number, owned: UpgradeId[]): void {
    this.titleBank.textContent = String(bankCoins);
    this.garageBank.textContent = String(bankCoins);
    this.garageGrid.innerHTML = '';

    for (const u of UPGRADES) {
      const isOwned = owned.includes(u.id);
      const canAfford = bankCoins >= u.cost;
      const card = document.createElement('div');
      card.className = `upgrade-card${isOwned ? ' owned' : ''}`;

      const name = document.createElement('h3');
      name.className = 'upgrade-name';
      name.textContent = u.name;

      const desc = document.createElement('p');
      desc.className = 'upgrade-desc';
      desc.textContent = u.desc;

      const footer = document.createElement('div');
      footer.className = 'upgrade-footer';

      const price = document.createElement('span');
      price.className = 'price-tag';
      price.textContent = isOwned ? 'INSTALLED' : `${u.cost} ★`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `comic-btn small${isOwned ? '' : ' primary'}`;
      btn.textContent = isOwned ? 'ON ROOF' : 'BUY';
      btn.disabled = isOwned || !canAfford;
      btn.addEventListener('click', () => {
        this.callbacks.onAnyInteraction();
        this.callbacks.onBuyUpgrade(u.id);
      });

      footer.append(price, btn);
      card.append(name, desc, footer);
      this.garageGrid.appendChild(card);
    }
  }

  public updateHUD(state: GameStateSnapshot, slopeKind: 'uphill' | 'downhill' | 'flat'): void {
    if (this.lastScreen !== state.screen) {
      this.setScreen(state.screen);
    }

    // Hearts
    if (this.hudHearts.childElementCount !== state.maxLives) {
      this.hudHearts.innerHTML = '';
      for (let i = 0; i < state.maxLives; i++) {
        const span = document.createElement('span');
        span.className = 'heart-icon';
        span.textContent = '❤️';
        this.hudHearts.appendChild(span);
      }
    }
    for (let i = 0; i < state.maxLives; i++) {
      const el = this.hudHearts.children[i] as HTMLElement;
      if (el) el.classList.toggle('lost', i >= state.lives);
    }

    this.hudShield.classList.toggle('active', state.shieldActive);
    this.hudCoins.textContent = String(state.coins);
    this.hudDist.textContent = `${state.distance}m`;
    this.hudSpeed.textContent = String(state.speedMph);

    this.hudSlope.textContent = state.slopeLabel;
    this.hudSlope.classList.toggle('uphill', slopeKind === 'uphill');
    this.hudSlope.classList.toggle('downhill', slopeKind === 'downhill');

    this.hudRain.classList.toggle('active', state.raining);

    this.titleBank.textContent = String(state.bankCoins);
    if (state.screen === 'gameover') {
      this.goDist.textContent = `${state.distance}m`;
      this.goCoins.textContent = String(state.coins);
      this.goBest.textContent = `${state.bestDistance}m`;
    }
  }

  public showPopup(text: string): void {
    this.popupEl.textContent = text;
    this.popupEl.classList.add('show');
    if (this.popupTimer !== null) {
      window.clearTimeout(this.popupTimer);
    }
    this.popupTimer = window.setTimeout(() => {
      this.popupEl.classList.remove('show');
      this.popupTimer = null;
    }, 1150);
  }
}
