export type Myth = "none" | "god" | "demon" | "spirit";
export type ShelterStyle = "tents" | "huts" | "village";
export type ToolStyle = "stone" | "spear" | "fine";

export interface CampSite {
  id: string;
  name: string;
  x: number;
  z: number;
  fromEra: number;
}

export interface EraDef {
  id: string;
  name: string;
  title: string;
  text: string;
  minDays: number;
  minInfluence: number;
  graceDays: number;
  populationCap: number;
  tool: ToolStyle;
  clothing: boolean;
  shelters: ShelterStyle;
  palisade: boolean;
  torches: boolean;
  watchmen: boolean;
  shamans: boolean;
}

export interface AgesSave {
  eraId: string;
  daysPassed: number;
  seenEra: string;
}

/** Add a later age by appending to this list. Camps use fromEra as the index here. */
export const ERAS: EraDef[] = [
  {
    id: "dawn",
    name: "Dawn era",
    title: "The Dawn Era",
    text: "Proto-humans huddle by small fires. They have no name for you yet.",
    minDays: 0,
    minInfluence: 0,
    graceDays: 0,
    populationCap: 9,
    tool: "stone",
    clothing: false,
    shelters: "tents",
    palisade: false,
    torches: false,
    watchmen: false,
    shamans: false,
  },
  {
    id: "stone",
    name: "Stone tools era",
    title: "The Stone Tools Era",
    text: "Hands learn stone. Spears grow longer, and hides become clothing.",
    minDays: 2,
    minInfluence: 6,
    graceDays: 1,
    populationCap: 10,
    tool: "spear",
    clothing: true,
    shelters: "tents",
    palisade: false,
    torches: false,
    watchmen: false,
    shamans: false,
  },
  {
    id: "fire",
    name: "Fire and tribes era",
    title: "The Fire and Tribes Era",
    text: "Camps keep torches through the night. Watchmen walk the edge, and the tribes grow bolder.",
    minDays: 4,
    minInfluence: 14,
    graceDays: 2,
    populationCap: 11,
    tool: "spear",
    clothing: true,
    shelters: "huts",
    palisade: false,
    torches: true,
    watchmen: true,
    shamans: false,
  },
  {
    id: "villages",
    name: "First villages era",
    title: "The First Villages Era",
    text: "Huts stand behind palisades. Shamans keep rites for the one they remember, god or demon.",
    minDays: 7,
    minInfluence: 24,
    graceDays: 3,
    populationCap: 12,
    tool: "fine",
    clothing: true,
    shelters: "village",
    palisade: true,
    torches: true,
    watchmen: true,
    shamans: true,
  },
];

export const CAMP_SITES: CampSite[] = [
  { id: "river", name: "River camp", x: 35, z: -33, fromEra: 0 },
  { id: "west", name: "West camp", x: -72, z: 36, fromEra: 0 },
  { id: "east", name: "East camp", x: 84, z: -48, fromEra: 0 },
  { id: "north", name: "North camp", x: -18, z: -88, fromEra: 2 },
  { id: "south", name: "South village", x: 36, z: 74, fromEra: 3 },
];

export function eraIndex(id: string): number {
  const index = ERAS.findIndex((era) => era.id === id);
  return index < 0 ? 0 : index;
}

export function eraById(id: string): EraDef {
  return ERAS[eraIndex(id)] ?? ERAS[0]!;
}

export function nextEra(daysPassed: number, influence: number, currentId: string): EraDef | null {
  const current = eraIndex(currentId);
  const candidate = ERAS[current + 1];
  if (!candidate) return null;
  const readyByDeed = daysPassed >= candidate.minDays && influence >= candidate.minInfluence;
  const readyByTime = daysPassed >= candidate.minDays + candidate.graceDays;
  return readyByDeed || readyByTime ? candidate : null;
}

export function mythFromAttitude(fear: number, reverence: number): Myth {
  if (reverence >= fear + 8) return "god";
  if (fear >= reverence + 8) return "demon";
  return "spirit";
}

export function mythLabel(myth: Myth): string {
  if (myth === "god") return "They call you the night god";
  if (myth === "demon") return "They call you the night demon";
  if (myth === "spirit") return "They call you an uneasy spirit";
  return "";
}

export class Ages {
  eraId = ERAS[0]!.id;
  daysPassed = 0;
  seenEra = ERAS[0]!.id;

  reset(save?: AgesSave): void {
    this.eraId = save?.eraId && ERAS.some((era) => era.id === save.eraId) ? save.eraId : ERAS[0]!.id;
    this.daysPassed = save && Number.isFinite(save.daysPassed) ? Math.max(0, save.daysPassed) : 0;
    this.seenEra = save?.seenEra && ERAS.some((era) => era.id === save.seenEra) ? save.seenEra : this.eraId;
  }

  toSave(): AgesSave {
    return { eraId: this.eraId, daysPassed: this.daysPassed, seenEra: this.seenEra };
  }

  current(): EraDef {
    return eraById(this.eraId);
  }

  index(): number {
    return eraIndex(this.eraId);
  }

  advanceDays(amount: number): void {
    if (amount > 0) this.daysPassed += amount;
  }

  /** Returns the new era when time and influence carry the world forward. */
  consider(influence: number): EraDef | null {
    const next = nextEra(this.daysPassed, influence, this.eraId);
    if (!next) return null;
    this.eraId = next.id;
    return next;
  }

  markSeen(): void {
    this.seenEra = this.eraId;
  }

  needsCard(): boolean {
    return this.seenEra !== this.eraId;
  }
}
