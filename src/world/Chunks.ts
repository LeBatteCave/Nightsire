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
import { CRASH } from "../origin/CrashSite";
import { fbm } from "./noise";
import { worldTextures } from "./Textures";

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
  const textures = worldTextures();
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      map: textures.grass,
      normalMap: textures.grassNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      flatShading: false,
    }),
  );
  mesh.position.set(originX, 0, originZ);
  mesh.receiveShadow = true;
  return mesh;
}

function addSway(material: THREE.MeshStandardMaterial, amount: number): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         float sway = sin(uTime * 1.4 + transformed.x * 0.15 + transformed.z * 0.12) * ${amount.toFixed(3)};
         transformed.x += sway;
         transformed.z += sway * 0.6;`,
      );
    material.userData.shader = shader;
  };
}

function addProps(chunk: Chunk, lod: number, grassCount: number, swayMaterials: THREE.MeshStandardMaterial[]): void {
  if (lod > 1) return;
  const originX = chunk.cx * CHUNK_SIZE;
  const originZ = chunk.cz * CHUNK_SIZE;
  const treeGeo = new THREE.ConeGeometry(1.35, 3.4, 5);
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 3.0, 5);
  const rockGeo = new THREE.DodecahedronGeometry(0.7, 0);
  const bushGeo = new THREE.SphereGeometry(0.45, 5, 4);
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x2f4a34, roughness: 0.86, flatShading: false });
  addSway(foliageMat, 0.08);
  swayMaterials.push(foliageMat);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3a281c, roughness: 0.95, flatShading: true });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x3a3532, roughness: 0.92, flatShading: true });
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x314636, roughness: 0.9, flatShading: true });

  const treeCount = lod === 0 ? 36 : 14;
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
    if (Math.hypot(x - CRASH.x, z - CRASH.z) < 16) continue;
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
    if (isWater(x, z) || Math.hypot(x - CRASH.x, z - CRASH.z) < 16) continue;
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

  if (lod === 0 && grassCount > 0) {
    const grassGeo = new THREE.ConeGeometry(0.08, 0.55, 3);
    grassGeo.translate(0, 0.27, 0);
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x4d6a38, roughness: 0.9 });
    addSway(grassMat, 0.12);
    swayMaterials.push(grassMat);
    const grass = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    const originX = chunk.cx * CHUNK_SIZE;
    const originZ = chunk.cz * CHUNK_SIZE;
    const dummyGrass = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; i < grassCount; i += 1) {
      const seed = chunk.cx * 4243 + chunk.cz * 9173 + i * 19;
      const x = originX + (seeded(seed) - 0.5) * (CHUNK_SIZE - 2);
      const z = originZ + (seeded(seed + 4) - 0.5) * (CHUNK_SIZE - 2);
      if (isWater(x, z) || terrainSlope(x, z) > 0.65 || Math.hypot(x - CRASH.x, z - CRASH.z) < 14) continue;
      dummyGrass.position.set(x, terrainHeight(x, z), z);
      dummyGrass.rotation.y = seeded(seed + 2) * 6;
      dummyGrass.scale.setScalar(0.7 + seeded(seed + 6) * 0.8);
      dummyGrass.updateMatrix();
      grass.setMatrixAt(placed, dummyGrass.matrix);
      placed += 1;
    }
    grass.count = placed;
    grass.instanceMatrix.needsUpdate = true;
    grass.computeBoundingSphere();
    chunk.group.add(grass);
  }

  if (lod === 0) {
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, 12);
    let bushesPlaced = 0;
    for (let i = 0; i < 12; i += 1) {
      const seed = chunk.cx * 3331 + chunk.cz * 9151 + i * 13;
      const x = originX + (seeded(seed) - 0.5) * (CHUNK_SIZE - 2);
      const z = originZ + (seeded(seed + 1) - 0.5) * (CHUNK_SIZE - 2);
      if (isWater(x, z) || fbm(x * 0.04, z * 0.04) < 0.45 || Math.hypot(x - CRASH.x, z - CRASH.z) < 14) continue;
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
  private grassCount = 40;
  private windTime = 0;
  private readonly swayMaterials: THREE.MeshStandardMaterial[] = [];

  constructor() {
    this.group.name = "chunk-world";
    this.water = new THREE.Mesh(
      new THREE.PlaneGeometry(CHUNK_SIZE * (LOAD_RADIUS * 2 + 2), CHUNK_SIZE * (LOAD_RADIUS * 2 + 2)),
      new THREE.MeshStandardMaterial({
        color: 0x1a4254,
        roughness: 0.12,
        metalness: 0.35,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        normalMap: worldTextures().water,
        normalScale: new THREE.Vector2(0.45, 0.45),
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

  setGrassCount(count: number): void {
    this.grassCount = count;
    this.lastCX = 9999;
  }

  tick(dt: number): void {
    this.windTime += dt;
    const water = this.water.material;
    if (water instanceof THREE.MeshStandardMaterial && water.normalMap) {
      water.normalMap.offset.x += dt * 0.03;
      water.normalMap.offset.y += dt * 0.02;
    }
    for (const material of this.swayMaterials) {
      const shader = material.userData.shader as { uniforms: { uTime: { value: number } } } | undefined;
      if (shader) shader.uniforms.uTime.value = this.windTime;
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
    addProps(chunk, lod, this.grassCount, this.swayMaterials);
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
