export const WEAK_BLOOD = 30;
export const STARVING_BLOOD = 0;

export interface HungerTick {
  running: boolean;
  moving: boolean;
  crouching: boolean;
  attacking: boolean;
  dodging: boolean;
}

export function bloodDrain(dt: number, tick: HungerTick): number {
  let rate = 0.22;
  if (tick.moving) rate += tick.crouching ? 0.06 : 0.12;
  if (tick.running) rate += 0.55;
  if (tick.attacking) rate += 1.2;
  if (tick.dodging) rate += 0.8;
  return rate * dt;
}

export function moveScale(blood: number): number {
  if (blood <= STARVING_BLOOD) return 0.48;
  if (blood < WEAK_BLOOD) return 0.7;
  return 1;
}

export function hungerLabel(blood: number): string {
  if (blood <= STARVING_BLOOD) return "Starving";
  if (blood < WEAK_BLOOD) return "Weak";
  if (blood < 55) return "Hungry";
  return "Fed";
}

export function starveDamage(dt: number, blood: number): number {
  if (blood > STARVING_BLOOD) return 0;
  return 5.5 * dt;
}
