import { fbm, smoothstep } from "./noise";

export const WORLD_HALF = 320;
export const CHUNK_SIZE = 64;
export const WATER_LEVEL = 0.85;
/** New games start beside the crashed ship. The ship itself is at the map center. */
export const SPAWN = { x: 7.6, z: 1.1 };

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

  const spawnDist = Math.hypot(x, z);
  const flatten = 1 - smoothstep(8, 22, spawnDist);
  height = height * (1 - flatten * 0.72) + 2.4 * flatten * 0.72;
  if (flatten > 0) height = Math.max(height, WATER_LEVEL + 0.8 + flatten * 0.6);

  const edge = Math.max(Math.abs(x), Math.abs(z));
  height += smoothstep(WORLD_HALF - 36, WORLD_HALF, edge) * 22;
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
