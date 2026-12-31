/**
 * One place to tune the day and night cycle.
 * Defaults: 60 real minutes per cycle, 20 minutes of daylight including dawn and dusk, 40 minutes of night.
 * For a short test cycle, set localStorage "nightsire.daynight" to JSON such as
 * {"cycleSeconds":60,"daylightSeconds":20,"nightSeconds":40}.
 */
export const DAY_NIGHT = {
  cycleSeconds: 60 * 60,
  daylightSeconds: 20 * 60,
  nightSeconds: 40 * 60,
};

const STORE_KEY = "nightsire.daynight";

export interface DayNightTiming {
  cycleSeconds: number;
  daylightSeconds: number;
  nightSeconds: number;
}

export function dayNightTiming(): DayNightTiming {
  const stored = readStored();
  const cycleSeconds = positive(stored?.cycleSeconds, DAY_NIGHT.cycleSeconds);
  const daylightSeconds = positive(stored?.daylightSeconds, DAY_NIGHT.daylightSeconds);
  const nightSeconds = positive(stored?.nightSeconds, DAY_NIGHT.nightSeconds);
  const sum = daylightSeconds + nightSeconds;
  if (Math.abs(sum - cycleSeconds) > 0.01) {
    return {
      cycleSeconds: sum,
      daylightSeconds,
      nightSeconds,
    };
  }
  return { cycleSeconds, daylightSeconds, nightSeconds };
}

export function cycleSeconds(): number {
  return dayNightTiming().cycleSeconds;
}

/** timeOfDay is 0 at midnight. Daylight is centered on noon. */
export function sunElevationAt(timeOfDay: number): number {
  const timing = dayNightTiming();
  const dayFrac = timing.daylightSeconds / timing.cycleSeconds;
  const dayStart = 0.5 - dayFrac / 2;
  const dayEnd = 0.5 + dayFrac / 2;
  const t = ((timeOfDay % 1) + 1) % 1;
  if (t < dayStart || t > dayEnd) {
    const nightFrac = timing.nightSeconds / timing.cycleSeconds;
    const intoNight = t > dayEnd ? t - dayEnd : t + (1 - dayEnd);
    const phase = intoNight / nightFrac;
    return -Math.sin(phase * Math.PI);
  }
  const phase = (t - dayStart) / dayFrac;
  return Math.sin(phase * Math.PI);
}

export function skyLabel(timeOfDay: number, elevation: number): string {
  if (elevation <= 0.02) return "Night";
  const timing = dayNightTiming();
  const dayFrac = timing.daylightSeconds / timing.cycleSeconds;
  const dayStart = 0.5 - dayFrac / 2;
  const intoDay = (((timeOfDay % 1) + 1) % 1) - dayStart;
  if (intoDay < dayFrac * 0.18) return "Dawn";
  if (intoDay > dayFrac * 0.82) return "Dusk";
  return "Day";
}

function readStored(): Partial<DayNightTiming> | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DayNightTiming>;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function positive(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}
