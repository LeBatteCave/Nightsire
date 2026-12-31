import * as THREE from "three";
import { CrashSite, pushOutOfBubble } from "../origin/CrashSite";
import { caveFloor, resolveCaveCollision } from "./Caves";
import { ChunkWorld, type Collider } from "./Chunks";
import { isWater, terrainHeight, WORLD_HALF } from "./Height";

export class World {
  readonly chunks = new ChunkWorld();
  readonly crash = new CrashSite();

  update(x: number, z: number): void {
    this.chunks.update(x, z);
  }

  tick(dt: number): void {
    this.chunks.tick(dt);
    this.crash.update(dt);
  }

  setGrassCount(count: number): void {
    this.chunks.setGrassCount(count);
  }

  setWaterReflect(on: boolean): void {
    this.chunks.setWaterReflect(on);
  }

  groundHeight(x: number, z: number): number {
    return caveFloor(x, z) ?? terrainHeight(x, z);
  }

  collidersNear(x: number, z: number): Collider[] {
    return this.chunks.collidersNear(x, z);
  }

  treesNear(x: number, z: number): { x: number; z: number }[] {
    return this.chunks.treesNear(x, z);
  }

  inWater(x: number, z: number): boolean {
    return caveFloor(x, z) === null && isWater(x, z);
  }

  resolveMove(x: number, z: number, radius: number): { x: number; z: number } {
    let nx = x;
    let nz = z;
    const shipDist = Math.hypot(nx, nz);
    const shipMin = 2.5 + radius;
    if (shipDist > 0.0001 && shipDist < shipMin) {
      const push = (shipMin - shipDist) / shipDist;
      nx += nx * push;
      nz += nz * push;
    }
    for (const collider of this.collidersNear(nx, nz)) {
      const dx = nx - collider.x;
      const dz = nz - collider.z;
      const dist = Math.hypot(dx, dz);
      const min = radius + collider.radius;
      if (dist > 0.0001 && dist < min) {
        const push = (min - dist) / dist;
        nx += dx * push;
        nz += dz * push;
      }
    }
    const cave = resolveCaveCollision(nx, nz, radius);
    nx = cave.x;
    nz = cave.z;
    const limit = WORLD_HALF - 4;
    nx = THREE.MathUtils.clamp(nx, -limit, limit);
    nz = THREE.MathUtils.clamp(nz, -limit, limit);
    return { x: nx, z: nz };
  }

  /** Creatures and tribe members cannot enter the ship's bubble. */
  blockOutsiders(x: number, z: number, radius: number): { x: number; z: number } {
    return pushOutOfBubble(x, z, radius);
  }
}
