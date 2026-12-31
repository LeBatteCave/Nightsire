export type PowerId =
  | "strength_hits"
  | "strength_throw"
  | "speed_run"
  | "speed_dash"
  | "night_vision"
  | "senses";

export interface PowerDef {
  id: PowerId;
  branch: string;
  name: string;
  detail: string;
  requires?: PowerId;
}

export const POWERS: PowerDef[] = [
  { id: "strength_hits", branch: "Strength", name: "Heavy claws", detail: "Claw hits land harder." },
  { id: "strength_throw", branch: "Strength", name: "Carry and throw", detail: "Pick up a downed beast or a stone and throw it. Costs blood.", requires: "strength_hits" },
  { id: "speed_run", branch: "Speed", name: "Long stride", detail: "Running is faster." },
  { id: "speed_dash", branch: "Speed", name: "Burst dash", detail: "A short dash. Costs blood.", requires: "speed_run" },
  { id: "night_vision", branch: "Night vision", name: "Night eyes", detail: "Toggle a brighter night view. Drains blood while on." },
  { id: "senses", branch: "Senses", name: "Hear the living", detail: "Highlight nearby creatures and hear heartbeats. Drains blood while on." },
];

export interface ProgressSave {
  xp: number;
  level: number;
  points: number;
  powers: PowerId[];
  influence: number;
  explored: string[];
}

export function emptyProgress(): ProgressSave {
  return { xp: 0, level: 1, points: 0, powers: [], influence: 0, explored: [] };
}

export function xpForLevel(level: number): number {
  return 36 + level * 18;
}

export class Progress {
  xp = 0;
  level = 1;
  points = 0;
  powers = new Set<PowerId>();
  influence = 0;
  explored = new Set<string>();
  notice = "";
  private noticeTimer = 0;

  reset(save?: ProgressSave): void {
    const next = save ?? emptyProgress();
    this.xp = next.xp;
    this.level = next.level;
    this.points = next.points;
    this.powers = new Set(next.powers);
    this.influence = next.influence;
    this.explored = new Set(next.explored);
    this.notice = "";
    this.noticeTimer = 0;
  }

  toSave(): ProgressSave {
    return {
      xp: this.xp,
      level: this.level,
      points: this.points,
      powers: [...this.powers],
      influence: this.influence,
      explored: [...this.explored],
    };
  }

  has(id: PowerId): boolean {
    return this.powers.has(id);
  }

  addXp(amount: number): void {
    if (amount <= 0) return;
    this.xp += amount;
    while (this.xp >= xpForLevel(this.level)) {
      this.xp -= xpForLevel(this.level);
      this.level += 1;
      this.points += 1;
      this.show(`Level ${this.level}. A power point is ready.`);
    }
  }

  addInfluence(amount: number): void {
    if (amount <= 0) return;
    this.influence += amount;
  }

  visit(key: string): void {
    if (this.explored.has(key)) return;
    this.explored.add(key);
    this.addXp(4);
  }

  unlock(id: PowerId): string {
    const def = POWERS.find((power) => power.id === id);
    if (!def) return "Unknown power.";
    if (this.powers.has(id)) return "Already learned.";
    if (def.requires && !this.powers.has(def.requires)) return "Learn the earlier power first.";
    if (this.points < 1) return "No power points left.";
    this.points -= 1;
    this.powers.add(id);
    this.show(`Learned ${def.name}.`);
    return "";
  }

  tick(dt: number): void {
    this.noticeTimer = Math.max(0, this.noticeTimer - dt);
    if (this.noticeTimer <= 0) this.notice = "";
  }

  show(text: string): void {
    this.notice = text;
    this.noticeTimer = 3.2;
  }
}
