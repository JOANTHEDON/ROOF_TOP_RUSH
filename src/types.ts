export type GameScreen = 'title' | 'playing' | 'paused' | 'gameover';

export type UpgradeId = 'lamp' | 'table' | 'cushion';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  cost: number;
  desc: string;
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'lamp',
    name: 'Brass Floor Lamp',
    cost: 30,
    desc: 'Warm vintage glow pulls nearby coins into your lane and brightens rainstorms.',
  },
  {
    id: 'table',
    name: 'Oak Side Table',
    cost: 60,
    desc: 'Sturdy oak craftsmanship grants +1 Max Heart (4 total) and a Start Shield.',
  },
  {
    id: 'cushion',
    name: 'Velvet Ottoman',
    cost: 90,
    desc: 'Weighted plush grip gives +45% slope traction in rain and higher ramp boosts.',
  },
];

export interface SaveData {
  schemaVersion: number;
  bankCoins: number;
  bestDistance: number;
  ownedUpgrades: UpgradeId[];
  muted: boolean;
}

export interface InputState {
  left: boolean;
  right: boolean;
  gas: boolean;
  brake: boolean;
}

export interface GameStateSnapshot {
  screen: GameScreen;
  score: number;
  coins: number;
  bankCoins: number;
  distance: number;
  bestDistance: number;
  lives: number;
  maxLives: number;
  shieldActive: boolean;
  speedMph: number;
  lane: number;
  raining: boolean;
  slopeLabel: string;
  airborne: boolean;
  player: { x: number; y: number; z: number };
  ownedUpgrades: UpgradeId[];
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startRun(): void;
  triggerRain(active: boolean): void;
  grantCoins(amount: number): void;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T = unknown>(key: string, defaultValue?: T): Promise<T | null>;
        set<T>(key: string, value: T): Promise<T>;
        delete(key: string): Promise<void>;
        onAutoSave(
          callback: (reason: string) => Record<string, unknown> | void,
          options?: { intervalMs?: number; key?: string },
        ): () => void;
      };
      gamepad?: {
        setControls(controls: unknown): void;
      };
    };
  }
}
