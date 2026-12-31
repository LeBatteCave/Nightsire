import * as THREE from "three";
import { insideBubble } from "../origin/CrystalSite";
import { isSheltered } from "./Caves";
import { terrainHeight } from "./Height";

export type ShelterKind = "night" | "cave" | "crystal" | "shade" | "sun";

export function sunlightExposure(
  x: number,
  y: number,
  z: number,
  sunDirection: THREE.Vector3,
  sunElevation: number,
  trees: { x: number; z: number }[],
): ShelterKind {
  if (sunElevation <= 0.02) return "night";
  if (insideBubble(x, z)) return "crystal";
  if (isSheltered(x, z)) return "cave";

  for (const tree of trees) {
    if (Math.hypot(tree.x - x, tree.z - z) < 2.3) return "shade";
  }

  const originY = y + 1.5;
  for (let step = 1; step <= 18; step += 1) {
    const dist = step * 1.6;
    const sx = x + sunDirection.x * dist;
    const sy = originY + sunDirection.y * dist;
    const sz = z + sunDirection.z * dist;
    if (terrainHeight(sx, sz) > sy + 0.2) return "shade";
  }
  return "sun";
}
