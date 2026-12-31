import type { SaveGame } from "../core/types";
import { sanitizeAppearance } from "../data/appearance";

export const SAVE_VERSION = 1;
export const SAVE_KEY = "nightsire.save.v1";

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function hasSave(): boolean {
  return loadSave() !== null;
}

export function loadSave(): SaveGame | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveGame>;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.version !== SAVE_VERSION) return migrate(parsed);
    if (!parsed.player || !parsed.character) return null;
    if (
      !isFiniteNumber(parsed.player.x) ||
      !isFiniteNumber(parsed.player.y) ||
      !isFiniteNumber(parsed.player.z)
    ) {
      return null;
    }
    return {
      version: SAVE_VERSION,
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : new Date().toISOString(),
      character: sanitizeAppearance(parsed.character),
      player: {
        x: parsed.player.x,
        y: parsed.player.y,
        z: parsed.player.z,
        facing: isFiniteNumber(parsed.player.facing) ? parsed.player.facing : 0,
        health: isFiniteNumber(parsed.player.health) ? parsed.player.health : 100,
        blood: isFiniteNumber(parsed.player.blood) ? parsed.player.blood : 100,
      },
      camera: {
        yaw: isFiniteNumber(parsed.camera?.yaw) ? parsed.camera!.yaw : 0,
        pitch: isFiniteNumber(parsed.camera?.pitch) ? parsed.camera!.pitch : 0.28,
      },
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
  };
  localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
}

export function clearSave(): void {
  localStorage.removeItem(SAVE_KEY);
}

function migrate(parsed: Partial<SaveGame>): SaveGame | null {
  // Future versions land here. Unknown versions are ignored so a bad save
  // cannot crash the title screen.
  if (parsed.version === SAVE_VERSION) return null;
  return null;
}
