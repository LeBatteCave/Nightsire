export type GoreLevel = "full" | "reduced";

const GORE_KEY = "nightsire.gore";
const NUDITY_KEY = "nightsire.nudity";
const AGE_KEY = "nightsire.agegate";

export function loadGore(): GoreLevel {
  return localStorage.getItem(GORE_KEY) === "reduced" ? "reduced" : "full";
}

export function saveGore(level: GoreLevel): void {
  localStorage.setItem(GORE_KEY, level);
}

export function loadNudity(): boolean {
  return localStorage.getItem(NUDITY_KEY) !== "off";
}

export function saveNudity(on: boolean): void {
  localStorage.setItem(NUDITY_KEY, on ? "on" : "off");
}

export function ageAcknowledged(): boolean {
  return localStorage.getItem(AGE_KEY) === "yes";
}

export function acknowledgeAge(): void {
  localStorage.setItem(AGE_KEY, "yes");
}
