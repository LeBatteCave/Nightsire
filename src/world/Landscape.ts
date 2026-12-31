import * as THREE from "three";
import { fbm } from "./noise";
import { terrainHeight, WORLD_RADIUS } from "./Terrain";

export interface Collider {
  x: number;
  z: number;
  radius: number;
}

export interface Landscape {
  group: THREE.Group;
  colliders: Collider[];
}

function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function placeOnGround(object: THREE.Object3D, x: number, z: number, yOffset = 0): void {
  object.position.set(x, terrainHeight(x, z) + yOffset, z);
}

function makeTree(seed: number): THREE.Group {
  const tree = new THREE.Group();
  const height = 2.4 + seeded(seed) * 2.2;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.2, height, 5),
    new THREE.MeshStandardMaterial({ color: 0x3a281c, roughness: 0.95, flatShading: true }),
  );
  trunk.position.y = height / 2;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const foliageColor = seeded(seed + 3) > 0.5 ? 0x2a4030 : 0x314636;
  const foliageMat = new THREE.MeshStandardMaterial({
    color: foliageColor,
    roughness: 0.9,
    flatShading: true,
  });
  const layers = 2 + Math.floor(seeded(seed + 5) * 2);
  for (let i = 0; i < layers; i += 1) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(1.15 - i * 0.22, 1.5, 6),
      foliageMat,
    );
    cone.position.y = height * 0.55 + i * 0.7;
    cone.castShadow = true;
    tree.add(cone);
  }
  return tree;
}

function makeRock(seed: number): THREE.Mesh {
  const scale = 0.45 + seeded(seed) * 1.1;
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(scale, 0),
    new THREE.MeshStandardMaterial({
      color: seeded(seed + 2) > 0.5 ? 0x3a3532 : 0x2c2928,
      roughness: 0.92,
      flatShading: true,
    }),
  );
  rock.scale.set(1, 0.55 + seeded(seed + 4) * 0.5, 1);
  rock.rotation.set(seeded(seed + 6) * 1.2, seeded(seed + 7) * Math.PI, seeded(seed + 8));
  rock.castShadow = true;
  rock.receiveShadow = true;
  return rock;
}

function makeStandingStone(seed: number): THREE.Mesh {
  const stone = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 2.4 + seeded(seed) * 1.4, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x3d3834, roughness: 0.88, flatShading: true }),
  );
  stone.rotation.z = (seeded(seed + 1) - 0.5) * 0.18;
  stone.rotation.y = seeded(seed + 2) * Math.PI;
  stone.castShadow = true;
  stone.receiveShadow = true;
  return stone;
}

export function createLandscape(): Landscape {
  const group = new THREE.Group();
  group.name = "landscape";
  const colliders: Collider[] = [];

  for (let i = 0; i < 42; i += 1) {
    const angle = seeded(i * 3.1) * Math.PI * 2;
    const radius = 12 + seeded(i * 5.7) * (WORLD_RADIUS - 16);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (fbm(x * 0.05, z * 0.05) < 0.38) continue;
    const tree = makeTree(i + 11);
    placeOnGround(tree, x, z);
    group.add(tree);
    colliders.push({ x, z, radius: 0.55 });
  }

  for (let i = 0; i < 28; i += 1) {
    const angle = seeded(i * 9.3 + 40) * Math.PI * 2;
    const radius = 8 + seeded(i * 4.2 + 12) * (WORLD_RADIUS - 12);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const rock = makeRock(i + 80);
    placeOnGround(rock, x, z, 0.12);
    group.add(rock);
    colliders.push({ x, z, radius: 0.7 + rock.scale.x * 0.2 });
  }

  const stoneRing = [
    [6.5, 4.2],
    [8.1, -1.4],
    [4.8, -6.2],
    [-1.2, -7.4],
    [-6.4, -3.8],
    [-7.2, 2.1],
    [-3.4, 6.6],
    [2.2, 7.1],
  ] as const;
  stoneRing.forEach(([x, z], index) => {
    const stone = makeStandingStone(index + 3);
    placeOnGround(stone, x, z, 1.1);
    group.add(stone);
    colliders.push({ x, z, radius: 0.45 });
  });

  return { group, colliders };
}

export function createSky(): THREE.Group {
  const sky = new THREE.Group();
  sky.name = "sky";

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(3.2, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xd8d2c4 }),
  );
  moon.position.set(-28, 32, -40);
  sky.add(moon);

  const starCount = 700;
  const positions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i += 1) {
    const theta = seeded(i + 1) * Math.PI * 2;
    const phi = seeded(i + 90) * 0.9;
    const r = 90;
    positions[i * 3] = Math.cos(theta) * Math.sin(phi + 0.2) * r;
    positions[i * 3 + 1] = Math.cos(phi) * r * 0.7 + 8;
    positions[i * 3 + 2] = Math.sin(theta) * Math.sin(phi + 0.2) * r;
  }
  const stars = new THREE.BufferGeometry();
  stars.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  sky.add(
    new THREE.Points(
      stars,
      new THREE.PointsMaterial({ color: 0xc9d0dc, size: 0.35, sizeAttenuation: true }),
    ),
  );
  return sky;
}

export function resolveCollisions(
  x: number,
  z: number,
  radius: number,
  colliders: Collider[],
): { x: number; z: number } {
  let nx = x;
  let nz = z;
  for (const collider of colliders) {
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
  const limit = WORLD_RADIUS - 1.5;
  const dist = Math.hypot(nx, nz);
  if (dist > limit) {
    nx = (nx / dist) * limit;
    nz = (nz / dist) * limit;
  }
  return { x: nx, z: nz };
}
