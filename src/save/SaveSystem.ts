import type { PlayerSave, SaveGame } from "../core/types";
import { sanitizeAppearance } from "../data/appearance";

export const SAVE_VERSION = 3;
export const SAVE_KEY = "nightsire.save";
const LEGACY_SAVE_KEY = "nightsire.save.v1";

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function hasSave(): boolean {
  return loadSave() !== null;
}

export function loadSave(): SaveGame | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY) ?? localStorage.getItem(LEGACY_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveGame> & { version?: number };
    if (!parsed || typeof parsed !== "object") return null;
    const migrated = parsed.version === SAVE_VERSION ? parsed : migrate(parsed);
    if (!migrated?.player || !migrated.character) return null;
    if (
      !isFiniteNumber(migrated.player.x) ||
      !isFiniteNumber(migrated.player.y) ||
      !isFiniteNumber(migrated.player.z)
    ) {
      return null;
    }
    return {
      version: SAVE_VERSION,
      savedAt: typeof migrated.savedAt === "string" ? migrated.savedAt : new Date().toISOString(),
      character: sanitizeAppearance(migrated.character),
      player: {
        x: migrated.player.x,
        y: migrated.player.y,
        z: migrated.player.z,
        facing: isFiniteNumber(migrated.player.facing) ? migrated.player.facing : 0,
        health: isFiniteNumber(migrated.player.health) ? migrated.player.health : 100,
        blood: hungerValue(migrated.player),
        hunger: hungerValue(migrated.player),
      },
      camera: {
        yaw: isFiniteNumber(migrated.camera?.yaw) ? migrated.camera!.yaw : 0,
        pitch: isFiniteNumber(migrated.camera?.pitch) ? migrated.camera!.pitch : 0.28,
      },
      timeOfDay: isFiniteNumber(migrated.timeOfDay) ? migrated.timeOfDay : 0.04,
    };
  } catch {
    return null;
  }
}

export function writeSave(save: SaveGame): void {
  const payload: SaveGame = {
    ...save,
    version: SAVE_VERSION,
    savedAt: new Date().toISOString(),
    character: sanitizeAppearance(save.character),
    timeOfDay: isFiniteNumber(save.timeOfDay) ? save.timeOfDay : 0.04,
  };
  localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
}

export function clearSave(): void {
  localStorage.removeItem(SAVE_KEY);
  localStorage.removeItem(LEGACY_SAVE_KEY);
}

function hungerValue(player: Partial<PlayerSave> | undefined): number {
  if (isFiniteNumber(player?.hunger)) return player.hunger;
  if (isFiniteNumber(player?.blood)) return player.blood;
  return 100;
}

function migrate(parsed: Partial<SaveGame> & { version?: number }): Partial<SaveGame> | null {
  if (parsed.version === 2) {
    const blood = hungerValue(parsed.player);
    return {
      ...parsed,
      version: SAVE_VERSION,
      timeOfDay: isFiniteNumber(parsed.timeOfDay) ? parsed.timeOfDay : 0.02,
      player: parsed.player ? { ...parsed.player, blood, hunger: blood } : parsed.player,
    };
  }
  if (parsed.version === 1 || parsed.version === undefined) {
    return {
      ...parsed,
      version: SAVE_VERSION,
      timeOfDay: 0.02,
      player: parsed.player ? { ...parsed.player, blood: 100, hunger: 100 } : parsed.player,
    };
  }
  return null;
}
