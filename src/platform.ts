import { SaveData, UpgradeId } from './types';

const SAVE_KEY = 'rooftop_rush_save_v1';
const VALID_UPGRADES = new Set<UpgradeId>(['lamp', 'table', 'cushion']);

export const DEFAULT_SAVE: SaveData = {
  schemaVersion: 1,
  bankCoins: 0,
  bestDistance: 0,
  ownedUpgrades: [],
  muted: false,
};

const memStore = new Map<string, unknown>();

function readFallback<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // Sandboxed iframe — use in-memory fallback
  }
  return (memStore.get(key) as T | undefined) ?? null;
}

function writeFallback<T>(key: string, val: T): void {
  memStore.set(key, val);
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Ignore SecurityError in sandboxed iframe
  }
}

export function sanitizeSave(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SAVE, ownedUpgrades: [] };
  }
  const obj = raw as Record<string, unknown>;
  const rawUpgrades = Array.isArray(obj.ownedUpgrades) ? obj.ownedUpgrades : [];
  const ownedUpgrades: UpgradeId[] = [];
  for (const item of rawUpgrades) {
    if (typeof item === 'string' && VALID_UPGRADES.has(item as UpgradeId)) {
      if (!ownedUpgrades.includes(item as UpgradeId)) {
        ownedUpgrades.push(item as UpgradeId);
      }
    }
  }
  return {
    schemaVersion: 1,
    bankCoins: typeof obj.bankCoins === 'number' && Number.isFinite(obj.bankCoins)
      ? Math.max(0, Math.floor(obj.bankCoins))
      : 0,
    bestDistance: typeof obj.bestDistance === 'number' && Number.isFinite(obj.bestDistance)
      ? Math.max(0, Math.floor(obj.bestDistance))
      : 0,
    ownedUpgrades,
    muted: Boolean(obj.muted),
  };
}

export async function loadSave(): Promise<SaveData> {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const res = await Promise.race([
        storage.get<SaveData>(SAVE_KEY, undefined),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
      ]);
      if (res) return sanitizeSave(res);
    } catch {
      // Fallback safely
    }
  }
  return sanitizeSave(readFallback<SaveData>(SAVE_KEY));
}

export function persistSave(data: SaveData): void {
  const clean = sanitizeSave(data);
  const storage = window.pillowfort?.storage;
  if (storage) {
    storage.set(SAVE_KEY, clean).catch(() => {
      writeFallback(SAVE_KEY, clean);
    });
  } else {
    writeFallback(SAVE_KEY, clean);
  }
}

export function registerAutoSave(getSave: () => SaveData): () => void {
  const storage = window.pillowfort?.storage;
  if (storage?.onAutoSave) {
    return storage.onAutoSave(
      () => ({ [SAVE_KEY]: sanitizeSave(getSave()) }),
      { intervalMs: 10000 },
    );
  }
  return () => {};
}
