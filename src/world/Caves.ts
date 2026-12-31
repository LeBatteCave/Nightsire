import * as THREE from "three";
import { terrainHeight, WATER_LEVEL } from "./Height";

export interface CaveDef {
  id: string;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  floorY: number;
}

function caveAt(id: string, x: number, z: number, dirX: number, dirZ: number): CaveDef {
  const length = Math.hypot(dirX, dirZ) || 1;
  return {
    id,
    x,
    z,
    dirX: dirX / length,
    dirZ: dirZ / length,
    floorY: Math.max(terrainHeight(x, z), WATER_LEVEL + 0.4),
  };
}

export const CAVES: CaveDef[] = [
  caveAt("spawn-shelter", 18, -4, -0.35, -1),
  caveAt("west-hollow", -62, 28, -1, 0.2),
  caveAt("river-den", 48, 70, 0.2, 1),
  caveAt("north-rift", -24, -88, 0.1, -1),
  caveAt("east-shelter", 110, -36, 1, -0.3),
  caveAt("south-cave", -88, -70, -0.4, -1),
];

function toLocal(cave: CaveDef, x: number, z: number): { lx: number; lz: number } {
  const dx = x - cave.x;
  const dz = z - cave.z;
  const rightX = cave.dirZ;
  const rightZ = -cave.dirX;
  return {
    lx: dx * rightX + dz * rightZ,
    lz: dx * cave.dirX + dz * cave.dirZ,
  };
}

export function cavePoint(cave: CaveDef, lx: number, lz: number): { x: number; z: number } {
  const rightX = cave.dirZ;
  const rightZ = -cave.dirX;
  return {
    x: cave.x + rightX * lx + cave.dirX * lz,
    z: cave.z + rightZ * lx + cave.dirZ * lz,
  };
}

export function isInsideCave(cave: CaveDef, x: number, z: number): boolean {
  const { lx, lz } = toLocal(cave, x, z);
  const inTunnel = Math.abs(lx) < 1.45 && lz > -1.2 && lz < 9.4;
  const inChamber = Math.hypot(lx, lz - 12.4) < 4.6;
  return inTunnel || inChamber;
}

export function isSheltered(x: number, z: number): boolean {
  for (const cave of CAVES) {
    const { lx, lz } = toLocal(cave, x, z);
    const deepTunnel = Math.abs(lx) < 1.45 && lz > 1.4 && lz < 9.4;
    const inChamber = Math.hypot(lx, lz - 12.4) < 4.6;
    if (deepTunnel || inChamber) return true;
  }
  return false;
}

export function caveFloor(x: number, z: number): number | null {
  for (const cave of CAVES) {
    if (isInsideCave(cave, x, z)) return cave.floorY;
  }
  return null;
}

export function resolveCaveCollision(x: number, z: number, radius: number): { x: number; z: number } {
  let nx = x;
  let nz = z;
  for (const cave of CAVES) {
    if (isInsideCave(cave, nx, nz)) continue;
    const local = toLocal(cave, nx, nz);
    const inTunnelWall =
      local.lz > -0.2 &&
      local.lz < 9.6 &&
      Math.abs(local.lx) > 1.45 - radius &&
      Math.abs(local.lx) < 2.7;
    const chamberDist = Math.hypot(local.lx, local.lz - 12.4);
    const inChamberWall = chamberDist > 4.6 - radius && chamberDist < 6.6;
    if (!inTunnelWall && !inChamberWall) continue;

    if (inTunnelWall) {
      const side = local.lx >= 0 ? 1 : -1;
      const fixed = cavePoint(cave, side * (1.45 - radius - 0.04), local.lz);
      nx = fixed.x;
      nz = fixed.z;
    } else {
      const center = cavePoint(cave, 0, 12.4);
      const dx = nx - center.x;
      const dz = nz - center.z;
      const dist = Math.hypot(dx, dz) || 1;
      const target = 6.7;
      nx = center.x + (dx / dist) * target;
      nz = center.z + (dz / dist) * target;
    }
  }
  return { x: nx, z: nz };
}

function rockMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0x4a433c,
    roughness: 0.94,
    flatShading: true,
  });
}

export function createCaveMesh(cave: CaveDef): THREE.Group {
  const group = new THREE.Group();
  const rock = rockMaterial();
  const dark = new THREE.MeshStandardMaterial({
    color: 0x1a1614,
    roughness: 1,
    flatShading: true,
  });
  const yaw = Math.atan2(cave.dirX, cave.dirZ);

  const place = (mesh: THREE.Mesh, lx: number, y: number, lz: number): void => {
    const point = cavePoint(cave, lx, lz);
    mesh.position.set(point.x, cave.floorY + y, point.z);
    mesh.rotation.y = yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  const mound = new THREE.Mesh(new THREE.SphereGeometry(6.8, 8, 6), rock);
  mound.scale.set(1.05, 0.7, 1.15);
  place(mound, 0, 2.3, 12.4);

  place(new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.4, 10.2), rock), -2.2, 1.6, 4.3);
  place(new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.4, 10.2), rock), 2.2, 1.6, 4.3);
  place(new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.2, 10.4), rock), 0, 3.3, 4.3);

  const floor = new THREE.Mesh(new THREE.CircleGeometry(4.5, 10), dark);
  floor.rotation.x = -Math.PI / 2;
  const chamber = cavePoint(cave, 0, 12.4);
  floor.position.set(chamber.x, cave.floorY + 0.04, chamber.z);
  floor.receiveShadow = true;
  group.add(floor);

  const mouth = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.48, 7, 12, Math.PI), rock);
  mouth.rotation.y = yaw + Math.PI;
  const entrance = cavePoint(cave, 0, -0.15);
  mouth.position.set(entrance.x, cave.floorY + 1.5, entrance.z);
  group.add(mouth);
  for (const side of [-1, 1]) {
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), rock);
    const lip = cavePoint(cave, side * 1.7, -0.4);
    boulder.position.set(lip.x, cave.floorY + 0.45, lip.z);
    boulder.scale.set(1.1, 0.8, 1.3);
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    group.add(boulder);
  }
  const recess = new THREE.Mesh(new THREE.CircleGeometry(1.35, 10), dark);
  recess.position.set(entrance.x, cave.floorY + 1.35, entrance.z);
  recess.rotation.y = yaw;
  group.add(recess);

  const light = new THREE.PointLight(0x8a7060, 0.16, 8, 2);
  light.position.set(chamber.x, cave.floorY + 2.4, chamber.z);
  group.add(light);

  return group;
}
