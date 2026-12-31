import type { PlayerSave, SaveGame } from "../core/types";
import { yearForEra } from "../ages/YearCurve";
import { sanitizeAppearance } from "../data/appearance";

export const SAVE_VERSION = 12;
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
    const upgraded = parsed.version !== SAVE_VERSION;
    if (
      !isFiniteNumber(migrated.player.x) ||
      !isFiniteNumber(migrated.player.y) ||
      !isFiniteNumber(migrated.player.z)
    ) {
      return null;
    }
    const save: SaveGame = {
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
      ages: sanitizeAges(migrated.ages),
      camp: sanitizeCamp(migrated.camp),
      tutorial: sanitizeTutorial(migrated.tutorial),
    };
    if (upgraded) writeSave(save);
    return save;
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
    ages: sanitizeAges(save.ages),
    camp: sanitizeCamp(save.camp),
    tutorial: sanitizeTutorial(save.tutorial),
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
  const explored = Array.isArray(progress?.explored) ? progress.explored.filter((key) => typeof key === "string") : [];
  return {
    xp: isFiniteNumber(progress?.xp) ? progress.xp : 0,
    level: isFiniteNumber(progress?.level) ? Math.max(1, progress.level) : 1,
    points: isFiniteNumber(progress?.points) ? Math.max(0, progress.points) : 0,
    powers: [],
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
      myth: tribe.myth === "god" || tribe.myth === "demon" || tribe.myth === "spirit" ? tribe.myth : "none",
    }));
}

function sanitizeAges(ages: SaveGame["ages"] | undefined): SaveGame["ages"] {
  return {
    eraId: typeof ages?.eraId === "string" ? ages.eraId : "dawn",
    daysPassed: isFiniteNumber(ages?.daysPassed) ? Math.max(0, ages.daysPassed) : 0,
    deeds: isFiniteNumber(ages?.deeds) ? Math.max(0, ages.deeds) : 0,
    seenEra: typeof ages?.seenEra === "string" ? ages.seenEra : "dawn",
    year: isFiniteNumber(ages?.year) ? ages.year : yearForEra(typeof ages?.eraId === "string" ? ages.eraId : "dawn"),
  };
}

function sanitizeTutorial(tutorial: SaveGame["tutorial"] | undefined): NonNullable<SaveGame["tutorial"]> {
  return {
    chapter: isFiniteNumber(tutorial?.chapter) ? Math.max(0, Math.floor(tutorial.chapter)) : 4,
    done: tutorial?.done !== false,
    moved: tutorial?.moved === true,
    crouched: tutorial?.crouched === true,
    fed: tutorial?.fed === true,
    looted: tutorial?.looted === true,
    menuOpened: tutorial?.menuOpened === true,
    sawTribe: tutorial?.sawTribe === true,
    hunted: tutorial?.hunted === true,
    painting: tutorial?.painting === true,
  };
}

function sanitizeCamp(camp: SaveGame["camp"] | undefined): NonNullable<SaveGame["camp"]> {
  return {
    inventory: camp?.inventory && typeof camp.inventory === "object" ? camp.inventory : {},
    looted: Array.isArray(camp?.looted) ? camp.looted.filter((id) => typeof id === "string") : [],
    picked: Array.isArray(camp?.picked) ? camp.picked.filter((id) => typeof id === "string") : [],
    built: Array.isArray(camp?.built)
      ? camp.built.filter((item) => item && typeof item.id === "string" && isFiniteNumber(item.x) && isFiniteNumber(item.z))
      : [],
    destroyed: Array.isArray(camp?.destroyed) ? camp.destroyed.filter((id) => typeof id === "string") : [],
    drops: Array.isArray(camp?.drops)
      ? camp.drops.filter((drop) => drop && typeof drop.id === "string" && typeof drop.item === "string" && isFiniteNumber(drop.x) && isFiniteNumber(drop.z))
      : [],
  };
}

function migrate(parsed: Partial<SaveGame> & { version?: number }): Partial<SaveGame> | null {
  const ages = { eraId: "dawn", daysPassed: 0, deeds: 0, seenEra: "dawn" };
  if (parsed.version === 11 || parsed.version === 10 || parsed.version === 9 || parsed.version === 8) {
    return {
      ...parsed,
      version: SAVE_VERSION,
    };
  }
  if (parsed.version === 7) {
    return {
      ...parsed,
      version: SAVE_VERSION,
    };
  }
  if (parsed.version === 6) {
    return {
      ...parsed,
      version: SAVE_VERSION,
      ages,
    };
  }
  if (parsed.version === 5) {
    return {
      ...parsed,
      version: SAVE_VERSION,
      ages,
    };
  }
  if (parsed.version === 4) {
    return {
      ...parsed,
      version: SAVE_VERSION,
      tribes: [],
      ages,
    };
  }
  if (parsed.version === 3) {
    return {
      ...parsed,
      version: SAVE_VERSION,
      progress: sanitizeProgress(parsed.progress),
      tribes: [],
      ages,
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
      ages,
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
      ages,
    };
  }
  return null;
}
