import type { PlayerSave, SaveGame } from "../core/types";
import { sanitizeAppearance } from "../data/appearance";

export const SAVE_VERSION = 5;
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
      progress: sanitizeProgress(migrated.progress),
      tribes: sanitizeTribes(migrated.tribes),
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
    progress: sanitizeProgress(save.progress),
    tribes: sanitizeTribes(save.tribes),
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

function sanitizeProgress(progress: SaveGame["progress"] | undefined): SaveGame["progress"] {
  const powers = Array.isArray(progress?.powers) ? progress.powers.filter((id) => typeof id === "string") : [];
  const explored = Array.isArray(progress?.explored) ? progress.explored.filter((key) => typeof key === "string") : [];
  return {
    xp: isFiniteNumber(progress?.xp) ? progress.xp : 0,
    level: isFiniteNumber(progress?.level) ? Math.max(1, progress.level) : 1,
    points: isFiniteNumber(progress?.points) ? Math.max(0, progress.points) : 0,
    powers,
    influence: isFiniteNumber(progress?.influence) ? Math.max(0, progress.influence) : 0,
    explored,
  };
}

function sanitizeTribes(tribes: SaveGame["tribes"] | undefined): SaveGame["tribes"] {
  if (!Array.isArray(tribes)) return [];
  return tribes
    .filter((tribe) => tribe && typeof tribe.id === "string")
    .map((tribe) => ({
      id: tribe.id,
      fear: isFiniteNumber(tribe.fear) ? tribe.fear : 18,
      reverence: isFiniteNumber(tribe.reverence) ? tribe.reverence : 8,
      population: isFiniteNumber(tribe.population) ? tribe.population : 6,
      stage: isFiniteNumber(tribe.stage) ? tribe.stage : 0,
      age: isFiniteNumber(tribe.age) ? tribe.age : 0,
    }));
}

function migrate(parsed: Partial<SaveGame> & { version?: number }): Partial<SaveGame> | null {
  if (parsed.version === 4) {
    return {
      ...parsed,
      version: SAVE_VERSION,
      tribes: [],
    };
  }
  if (parsed.version === 3) {
    return {
      ...parsed,
      version: SAVE_VERSION,
      progress: sanitizeProgress(parsed.progress),
      tribes: [],
    };
  }
  if (parsed.version === 2) {
    const blood = hungerValue(parsed.player);
    return {
      ...parsed,
      version: SAVE_VERSION,
      timeOfDay: isFiniteNumber(parsed.timeOfDay) ? parsed.timeOfDay : 0.02,
      player: parsed.player ? { ...parsed.player, blood, hunger: blood } : parsed.player,
      progress: sanitizeProgress(undefined),
      tribes: [],
    };
  }
  if (parsed.version === 1 || parsed.version === undefined) {
    return {
      ...parsed,
      version: SAVE_VERSION,
      timeOfDay: 0.02,
      player: parsed.player ? { ...parsed.player, blood: 100, hunger: 100 } : parsed.player,
      progress: sanitizeProgress(undefined),
      tribes: [],
    };
  }
  return null;
}
