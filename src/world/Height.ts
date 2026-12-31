import { fbm, smoothstep } from "./noise";

export const WORLD_HALF = 320;
export const CHUNK_SIZE = 64;
export const WATER_LEVEL = 0.85;
/** New games start beside the crashed ship, just outside the 10.4 m bubble. */
export const SPAWN = { x: 12.7, z: 1.8 };

export function riverCenter(x: number): number {
  return Math.sin(x * 0.011) * 52 + Math.sin(x * 0.029 + 1.7) * 16;
}

export function lakeMask(x: number, z: number): number {
  const a = Math.hypot(x - 78, z + 46);
  const b = Math.hypot(x + 96, z - 70);
  return Math.max(smoothstep(28, 12, a), smoothstep(24, 10, b));
}

export function terrainHeight(x: number, z: number): number {
  const hills = (fbm(x * 0.0085, z * 0.0085, 5) - 0.48) * 28;
  const valleys = (fbm(x * 0.018 + 12, z * 0.018 - 4, 4) - 0.5) * 8;
  const detail = (fbm(x * 0.055, z * 0.055, 3) - 0.5) * 1.6;

  const cliffBand = fbm(x * 0.006 - 3, z * 0.006 + 8, 3);
  const ridge = Math.pow(Math.abs(fbm(x * 0.012, z * 0.012, 4) - 0.5) * 2, 1.4);
  const cliffs = cliffBand > 0.58 ? ridge * 16 : ridge * 4;

  let height = hills + valleys + detail + cliffs;

  const riverDist = Math.abs(z - riverCenter(x));
  const river = 1 - smoothstep(4.5, 13, riverDist);
  if (river > 0) {
    height = height * (1 - river) + (WATER_LEVEL - 1.7) * river;
  }

  const lake = lakeMask(x, z);
  if (lake > 0) {
    height = height * (1 - lake) + (WATER_LEVEL - 2.1) * lake;
  }

  height = raiseCrashLand(x, z, height);

  const edge = Math.max(Math.abs(x), Math.abs(z));
  height += smoothstep(WORLD_HALF - 36, WORLD_HALF, edge) * 22;
  return height;
}

/** Dry crash pad and causeways. The old flatten left a water ring just past 22 m. */
function raiseCrashLand(x: number, z: number, height: number): number {
  const dist = Math.hypot(x, z);
  const pad = 1 - smoothstep(40, 54, dist);
  if (pad > 0) {
    const dry = 2.35;
    height = height * (1 - pad) + dry * pad;
    height = Math.max(height, WATER_LEVEL + 1.2);
  }

  const dryFloor = WATER_LEVEL + 1.35;
  let causeway = 0;
  const dirs: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [Math.SQRT1_2, Math.SQRT1_2],
    [Math.SQRT1_2, -Math.SQRT1_2],
    [-Math.SQRT1_2, Math.SQRT1_2],
    [-Math.SQRT1_2, -Math.SQRT1_2],
  ];
  for (const [dx, dz] of dirs) {
    const along = x * dx + z * dz;
    if (along < 34 || along > 280) continue;
    const side = Math.abs(x * dz - z * dx);
    const width = 1 - smoothstep(6, 10, side);
    const reach = 1 - smoothstep(262, 280, along);
    causeway = Math.max(causeway, width * reach);
  }
  if (causeway > 0) {
    height = Math.max(height, dryFloor * causeway + height * (1 - causeway));
    if (causeway > 0.55) height = Math.max(height, WATER_LEVEL + 1.05);
  }
  return height;
}

export function terrainSlope(x: number, z: number): number {
  const e = 0.8;
  const dx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const dz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

export function isWater(x: number, z: number): boolean {
  return terrainHeight(x, z) < WATER_LEVEL - 0.05;
}

export function moisture(x: number, z: number): number {
  return fbm(x * 0.01 + 40, z * 0.01 - 17, 4);
}
