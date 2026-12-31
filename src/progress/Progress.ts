/** Powers are added here one at a time. The list is empty until a power is designed. */
export interface PowerDef {
  id: string;
  name: string;
  detail: string;
  requires?: string;
}

export const POWERS: PowerDef[] = [];

export interface ProgressSave {
  xp: number;
  level: number;
  points: number;
  powers: string[];
  explored: string[];
}

export function emptyProgress(): ProgressSave {
  return { xp: 0, level: 1, points: 0, powers: [], explored: [] };
}

export function xpForLevel(level: number): number {
  return 36 + level * 18;
}

export class Progress {
  xp = 0;
  level = 1;
  points = 0;
  powers = new Set<string>();
  explored = new Set<string>();
  notice = "";
  private noticeTimer = 0;

  reset(save?: ProgressSave): void {
    const next = save ?? emptyProgress();
    this.xp = next.xp;
    this.level = next.level;
    this.points = next.points;
    this.powers = new Set(next.powers.filter((id) => POWERS.some((power) => power.id === id)));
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
      explored: [...this.explored],
    };
  }

  has(id: string): boolean {
    return this.powers.has(id);
  }

  addXp(amount: number): void {
    if (amount <= 0) return;
    this.xp += amount;
    while (this.xp >= xpForLevel(this.level)) {
      this.xp -= xpForLevel(this.level);
      this.level += 1;
      this.points += 1;
      this.show(`Level ${this.level}.`);
    }
  }

  visit(key: string): void {
    if (this.explored.has(key)) return;
    this.explored.add(key);
    this.addXp(4);
  }

  /** Spend a level point on a registered power. With an empty registry this does nothing useful. */
  unlock(id: string): string {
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
