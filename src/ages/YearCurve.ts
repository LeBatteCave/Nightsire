/**
 * World year after the tutorial. Level 1 of the main game is 10,000 BC.
 * Each later level moves the year forward. Jumps are large early and shrink
 * toward about one year per level near 2026.
 *
 * Tune the curve here. `levelsToPresent` is the level that reaches 2026.
 * Higher `ease` keeps early jumps larger.
 */
export const YEAR_CURVE = {
  startYear: -10000,
  presentYear: 2026,
  levelsToPresent: 276,
  ease: 1.85,
};

let yearTable: number[] | null = null;

function buildYearTable(): number[] {
  const start = YEAR_CURVE.startYear;
  const present = YEAR_CURVE.presentYear;
  const last = Math.max(2, Math.floor(YEAR_CURVE.levelsToPresent));
  const span = present - start;
  const jumpsWanted = last - 1;
  const weights: number[] = [];
  for (let i = 0; i < jumpsWanted; i += 1) {
    const t = jumpsWanted === 1 ? 1 : i / (jumpsWanted - 1);
    weights.push(Math.pow(1 - t, YEAR_CURVE.ease));
  }
  const sumW = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  const jumps = weights.map((weight) => Math.max(1, Math.round((weight / sumW) * span)));
  let total = jumps.reduce((sum, jump) => sum + jump, 0);
  while (total > span) {
    let best = 0;
    for (let i = 1; i < jumps.length; i += 1) {
      if (jumps[i]! > jumps[best]!) best = i;
    }
    if ((jumps[best] ?? 1) <= 1) break;
    jumps[best] = (jumps[best] ?? 1) - 1;
    total -= 1;
  }
  while (total < span) {
    jumps[0] = (jumps[0] ?? 0) + 1;
    total += 1;
  }
  const years = [start];
  let year = start;
  for (const jump of jumps) {
    year = Math.min(present, year + jump);
    years.push(year);
  }
  years[years.length - 1] = present;
  return years;
}

function table(): number[] {
  if (!yearTable) yearTable = buildYearTable();
  return yearTable;
}

export function yearForLevel(level: number): number {
  const years = table();
  const index = Math.max(1, Math.floor(level)) - 1;
  if (index >= years.length) return YEAR_CURVE.presentYear;
  return years[index] ?? YEAR_CURVE.startYear;
}

export function formatYear(year: number): string {
  if (year < 0) return `${Math.abs(Math.round(year)).toLocaleString("en-US")} BC`;
  if (year === 0) return "1 BC";
  return String(Math.round(year));
}

/** Existing eras follow the world year. */
export function eraIdForYear(year: number): string {
  if (year < -73000) return "dawn";
  if (year < -40000) return "stone";
  if (year < -10000) return "fire";
  return "villages";
}

export function yearForEra(eraId: string): number {
  if (eraId === "stone") return -50000;
  if (eraId === "fire") return -20000;
  if (eraId === "villages") return -10000;
  return -80000;
}
