import * as THREE from "three";
import { CAVES, createCaveMesh } from "./Caves";
import {
  CHUNK_SIZE,
  isWater,
  moisture,
  terrainHeight,
  terrainSlope,
  WATER_LEVEL,
  WORLD_HALF,
} from "./Height";
import { fbm } from "./noise";

export interface Collider {
  x: number;
  z: number;
  radius: number;
}

interface Chunk {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  colliders: Collider[];
  trees: { x: number; z: number }[];
  lod: number;
}

const LOAD_RADIUS = 2;

function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function lodFor(distance: number): number {
  if (distance <= 1) return 0;
  if (distance <= 2) return 1;
  return 2;
}

function segmentsFor(lod: number): number {
  if (lod === 0) return 24;
  if (lod === 1) return 12;
  return 6;
}

function buildTerrain(cx: number, cz: number, lod: number): THREE.Mesh {
  const segments = segmentsFor(lod);
  const geometry = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.getAttribute("position");
  if (!(positions instanceof THREE.BufferAttribute)) {
    throw new Error("Chunk terrain is missing positions.");
  }
  const colors = new Float32Array(positions.count * 3);
  const originX = cx * CHUNK_SIZE;
  const originZ = cz * CHUNK_SIZE;
  const color = new THREE.Color();

  for (let i = 0; i < positions.count; i += 1) {
    const x = originX + positions.getX(i);
    const z = originZ + positions.getZ(i);
    const y = terrainHeight(x, z);
    positions.setY(i, y);
    const slope = terrainSlope(x, z);
    const wet = moisture(x, z);
    if (y < WATER_LEVEL + 0.15) color.setRGB(0.28, 0.26, 0.2);
    else if (slope > 0.85) color.setRGB(0.34, 0.3, 0.27);
    else if (wet > 0.55) color.setRGB(0.22, 0.3, 0.18);
    else color.setRGB(0.3, 0.24, 0.18);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.02,
      flatShading: true,
    }),
  );
  mesh.position.set(originX, 0, originZ);
  mesh.receiveShadow = true;
  return mesh;
}

function addProps(chunk: Chunk, lod: number): void {
  if (lod > 1) return;
  const originX = chunk.cx * CHUNK_SIZE;
  const originZ = chunk.cz * CHUNK_SIZE;
  const treeGeo = new THREE.ConeGeometry(1.35, 3.4, 5);
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 3.0, 5);
  const rockGeo = new THREE.DodecahedronGeometry(0.7, 0);
  const bushGeo = new THREE.SphereGeometry(0.45, 5, 4);
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x2a4030, roughness: 0.9, flatShading: true });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3a281c, roughness: 0.95, flatShading: true });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x3a3532, roughness: 0.92, flatShading: true });
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x314636, roughness: 0.9, flatShading: true });

  const treeCount = lod === 0 ? 22 : 10;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(treeGeo, foliageMat, treeCount);
  trunks.castShadow = lod === 0;
  crowns.castShadow = lod === 0;
  const dummy = new THREE.Object3D();
  let treesPlaced = 0;
  for (let i = 0; i < treeCount; i += 1) {
    const seed = chunk.cx * 92821 + chunk.cz * 68917 + i * 17;
    const x = originX + (seeded(seed) - 0.5) * (CHUNK_SIZE - 4);
    const z = originZ + (seeded(seed + 3) - 0.5) * (CHUNK_SIZE - 4);
    if (Math.hypot(x, z - 6) < 12) continue;
    if (isWater(x, z) || terrainSlope(x, z) > 0.7) continue;
    if (moisture(x, z) < 0.46) continue;
    if (CAVES.some((cave) => Math.hypot(cave.x - x, cave.z - z) < 16)) continue;
    const y = terrainHeight(x, z);
    const scale = 1.15 + seeded(seed + 5) * 0.9;
    dummy.position.set(x, y + 1.5 * scale, z);
    dummy.scale.setScalar(scale);
    dummy.rotation.set(0, seeded(seed + 8) * 6, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(treesPlaced, dummy.matrix);
    dummy.position.set(x, y + 3.5 * scale, z);
    dummy.updateMatrix();
    crowns.setMatrixAt(treesPlaced, dummy.matrix);
    treesPlaced += 1;
    chunk.colliders.push({ x, z, radius: 0.55 * scale });
    chunk.trees.push({ x, z });
  }
  trunks.count = treesPlaced;
  crowns.count = treesPlaced;
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  chunk.group.add(trunks, crowns);

  const rockCount = lod === 0 ? 8 : 3;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rocks.castShadow = lod === 0;
  let rocksPlaced = 0;
  for (let i = 0; i < rockCount; i += 1) {
    const seed = chunk.cx * 19211 + chunk.cz * 7717 + i * 29;
    const x = originX + (seeded(seed) - 0.5) * (CHUNK_SIZE - 3);
    const z = originZ + (seeded(seed + 2) - 0.5) * (CHUNK_SIZE - 3);
    if (isWater(x, z)) continue;
    const y = terrainHeight(x, z);
    const scale = 0.7 + seeded(seed + 4) * 1.2;
    dummy.position.set(x, y + 0.25, z);
    dummy.scale.set(scale, scale * 0.6, scale);
    dummy.rotation.set(seeded(seed + 6), seeded(seed + 7) * 3, 0);
    dummy.updateMatrix();
    rocks.setMatrixAt(rocksPlaced, dummy.matrix);
    rocksPlaced += 1;
    chunk.colliders.push({ x, z, radius: 0.55 * scale });
  }
  rocks.count = rocksPlaced;
  rocks.instanceMatrix.needsUpdate = true;
  rocks.computeBoundingSphere();
  chunk.group.add(rocks);

  if (lod === 0) {
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, 12);
    let bushesPlaced = 0;
    for (let i = 0; i < 12; i += 1) {
      const seed = chunk.cx * 3331 + chunk.cz * 9151 + i * 13;
      const x = originX + (seeded(seed) - 0.5) * (CHUNK_SIZE - 2);
      const z = originZ + (seeded(seed + 1) - 0.5) * (CHUNK_SIZE - 2);
      if (isWater(x, z) || fbm(x * 0.04, z * 0.04) < 0.45) continue;
      dummy.position.set(x, terrainHeight(x, z) + 0.3, z);
      dummy.scale.set(1, 0.7, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      bushes.setMatrixAt(bushesPlaced, dummy.matrix);
      bushesPlaced += 1;
    }
    bushes.count = bushesPlaced;
    bushes.instanceMatrix.needsUpdate = true;
    bushes.computeBoundingSphere();
    chunk.group.add(bushes);
  }
}

export class ChunkWorld {
  readonly group = new THREE.Group();
  private readonly chunks = new Map<string, Chunk>();
  private readonly water: THREE.Mesh;
  private lastCX = 9999;
  private lastCZ = 9999;

  constructor() {
    this.group.name = "chunk-world";
    this.water = new THREE.Mesh(
      new THREE.PlaneGeometry(CHUNK_SIZE * (LOAD_RADIUS * 2 + 2), CHUNK_SIZE * (LOAD_RADIUS * 2 + 2)),
      new THREE.MeshStandardMaterial({
        color: 0x1c3a48,
        roughness: 0.18,
        metalness: 0.15,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.y = WATER_LEVEL;
    this.water.renderOrder = 2;
    this.group.add(this.water);

    for (const cave of CAVES) {
      this.group.add(createCaveMesh(cave));
    }
  }

  update(x: number, z: number): void {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    this.water.position.x = cx * CHUNK_SIZE;
    this.water.position.z = cz * CHUNK_SIZE;
    if (cx === this.lastCX && cz === this.lastCZ) return;
    this.lastCX = cx;
    this.lastCZ = cz;

    const needed = new Set<string>();
    for (let dz = -LOAD_RADIUS; dz <= LOAD_RADIUS; dz += 1) {
      for (let dx = -LOAD_RADIUS; dx <= LOAD_RADIUS; dx += 1) {
        const ncx = cx + dx;
        const ncz = cz + dz;
        const centerX = ncx * CHUNK_SIZE;
        const centerZ = ncz * CHUNK_SIZE;
        if (Math.abs(centerX) > WORLD_HALF + CHUNK_SIZE || Math.abs(centerZ) > WORLD_HALF + CHUNK_SIZE) {
          continue;
        }
        const key = chunkKey(ncx, ncz);
        needed.add(key);
        const lod = lodFor(Math.max(Math.abs(dx), Math.abs(dz)));
        const existing = this.chunks.get(key);
        if (existing && existing.lod === lod) continue;
        if (existing) this.unload(existing);
        this.chunks.set(key, this.load(ncx, ncz, lod));
      }
    }

    for (const [key, chunk] of this.chunks) {
      if (!needed.has(key)) this.unload(chunk);
    }
  }

  collidersNear(x: number, z: number): Collider[] {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const list: Collider[] = [];
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const chunk = this.chunks.get(chunkKey(cx + dx, cz + dz));
        if (chunk) list.push(...chunk.colliders);
      }
    }
    return list;
  }

  treesNear(x: number, z: number): { x: number; z: number }[] {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const list: { x: number; z: number }[] = [];
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const chunk = this.chunks.get(chunkKey(cx + dx, cz + dz));
        if (chunk) list.push(...chunk.trees);
      }
    }
    return list;
  }

  private load(cx: number, cz: number, lod: number): Chunk {
    const group = new THREE.Group();
    const chunk: Chunk = { key: chunkKey(cx, cz), cx, cz, group, colliders: [], trees: [], lod };
    group.add(buildTerrain(cx, cz, lod));
    addProps(chunk, lod);
    this.group.add(group);
    return chunk;
  }

  private unload(chunk: Chunk): void {
    this.group.remove(chunk.group);
    chunk.group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    });
    this.chunks.delete(chunk.key);
  }
}
