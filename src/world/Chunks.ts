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
import { CRYSTAL } from "../origin/CrystalSite";
import { fbm } from "./noise";
import { worldTextures } from "./Textures";
import { getModel } from "../assets/Models";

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
  const splat = new Float32Array(positions.count * 4);
  const originX = cx * CHUNK_SIZE;
  const originZ = cz * CHUNK_SIZE;

  for (let i = 0; i < positions.count; i += 1) {
    const x = originX + positions.getX(i);
    const z = originZ + positions.getZ(i);
    const y = terrainHeight(x, z);
    positions.setY(i, y);
    const slope = terrainSlope(x, z);
    const wet = moisture(x, z);
    let mud = y < WATER_LEVEL + 0.55 ? 1 : wet > 0.62 ? 0.72 : 0.08;
    let rock = THREE.MathUtils.clamp((slope - 0.42) / 0.55, 0, 1);
    let grass = THREE.MathUtils.clamp((wet - 0.28) * 1.6, 0.12, 1) * (1 - rock);
    let dirt = Math.max(0.08, 1 - grass - rock - mud * 0.35);
    const sum = grass + dirt + rock + mud;
    splat[i * 4] = grass / sum;
    splat[i * 4 + 1] = dirt / sum;
    splat[i * 4 + 2] = rock / sum;
    splat[i * 4 + 3] = mud / sum;
  }

  geometry.setAttribute("splat", new THREE.BufferAttribute(splat, 4));
  geometry.computeVertexNormals();
  const textures = worldTextures();
  const material = new THREE.MeshStandardMaterial({
    map: textures.grass,
    normalMap: textures.grassNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.9,
    metalness: 0.02,
    flatShading: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.dirtMap = { value: textures.dirt };
    shader.uniforms.rockMap = { value: textures.rock };
    shader.uniforms.mudMap = { value: textures.mud };
    shader.uniforms.dirtNormal = { value: textures.dirtNormal };
    shader.uniforms.rockNormal = { value: textures.rockNormal };
    shader.uniforms.mudNormal = { value: textures.mudNormal };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 splat;\nvarying vec4 vSplat;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSplat = splat;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         uniform sampler2D dirtMap;
         uniform sampler2D rockMap;
         uniform sampler2D mudMap;
         uniform sampler2D dirtNormal;
         uniform sampler2D rockNormal;
         uniform sampler2D mudNormal;
         varying vec4 vSplat;`,
      )
      .replace(
        "#include <map_fragment>",
        `#ifdef USE_MAP
           vec4 grassC = texture2D(map, vMapUv);
           vec4 dirtC = texture2D(dirtMap, vMapUv * 0.82);
           vec4 rockC = texture2D(rockMap, vMapUv * 0.64);
           vec4 mudC = texture2D(mudMap, vMapUv * 0.74);
           diffuseColor *= grassC * vSplat.x + dirtC * vSplat.y + rockC * vSplat.z + mudC * vSplat.w;
         #endif`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#ifdef USE_NORMALMAP_TANGENTSPACE
           vec3 grassN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
           vec3 dirtN = texture2D(dirtNormal, vNormalMapUv * 0.82).xyz * 2.0 - 1.0;
           vec3 rockN = texture2D(rockNormal, vNormalMapUv * 0.64).xyz * 2.0 - 1.0;
           vec3 mudN = texture2D(mudNormal, vNormalMapUv * 0.74).xyz * 2.0 - 1.0;
           vec3 mapN = normalize(grassN * vSplat.x + dirtN * vSplat.y + rockN * vSplat.z + mudN * vSplat.w);
           mapN.xy *= normalScale;
           normal = normalize(tbn * mapN);
         #endif`,
      );
  };
  const mesh = new THREE.Mesh(geometry, material);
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
         float sway = sin(uTime * 1.7 + transformed.x * 0.18 + transformed.z * 0.14) * ${amount.toFixed(3)};
         float gust = sin(uTime * 0.55 + transformed.z * 0.05) * ${ (amount * 0.45).toFixed(3) };
         transformed.x += sway + gust;
         transformed.z += sway * 0.55;`,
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
  addSway(foliageMat, 0.14);
  swayMaterials.push(foliageMat);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3a281c, roughness: 0.95, flatShading: true });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x3a3532, roughness: 0.92, flatShading: true });
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x314636, roughness: 0.9, flatShading: true });

  const nature = getModel("tree");
  const treeCount = lod === 0 ? 48 : 16;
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
    if (Math.hypot(x - CRYSTAL.x, z - CRYSTAL.z) < 18) continue;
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
  if (nature) {
    trunks.visible = false;
    crowns.visible = false;
    const pine = getModel("tree2");
    for (let i = 0; i < chunk.trees.length; i += 1) {
      const spot = chunk.trees[i]!;
      const treeSource = i % 3 === 0 && pine ? pine : nature;
      const fit = 5.4 / treeSource.height;
      const tree = treeSource.scene.clone(true);
      tree.position.set(spot.x, terrainHeight(spot.x, spot.z), spot.z);
      tree.scale.setScalar(fit * (0.85 + (i % 5) * 0.08));
      tree.rotation.y = i * 0.7;
      chunk.group.add(tree);
    }
  }

  const rockCount = lod === 0 ? 14 : 4;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rocks.castShadow = lod === 0;
  let rocksPlaced = 0;
  for (let i = 0; i < rockCount; i += 1) {
    const seed = chunk.cx * 19211 + chunk.cz * 7717 + i * 29;
    const x = originX + (seeded(seed) - 0.5) * (CHUNK_SIZE - 3);
    const z = originZ + (seeded(seed + 2) - 0.5) * (CHUNK_SIZE - 3);
    if (isWater(x, z) || Math.hypot(x - CRYSTAL.x, z - CRYSTAL.z) < 18) continue;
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
  const rockModel = getModel("rock");
  if (rockModel) {
    rocks.visible = false;
    for (let i = 0; i < rocksPlaced; i += 1) {
      const matrix = new THREE.Matrix4();
      rocks.getMatrixAt(i, matrix);
      const source = i % 2 === 0 ? rockModel : getModel("rock2") ?? rockModel;
      const rock = source.scene.clone(true);
      rock.position.setFromMatrixPosition(matrix);
      rock.scale.setScalar(1.1 / source.height);
      rock.rotation.y = i;
      chunk.group.add(rock);
    }
  }

  if (lod === 0 && grassCount > 0) {
    const grassGeo = new THREE.ConeGeometry(0.08, 0.55, 3);
    grassGeo.translate(0, 0.27, 0);
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x4d6a38, roughness: 0.9 });
    addSway(grassMat, 0.18);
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
      if (isWater(x, z) || terrainSlope(x, z) > 0.65 || Math.hypot(x - CRYSTAL.x, z - CRYSTAL.z) < 16) continue;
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
    addSway(bushMat, 0.1);
    swayMaterials.push(bushMat);
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, 18);
    let bushesPlaced = 0;
    for (let i = 0; i < 18; i += 1) {
      const seed = chunk.cx * 3331 + chunk.cz * 9151 + i * 13;
      const x = originX + (seeded(seed) - 0.5) * (CHUNK_SIZE - 2);
      const z = originZ + (seeded(seed + 1) - 0.5) * (CHUNK_SIZE - 2);
      if (isWater(x, z) || fbm(x * 0.04, z * 0.04) < 0.45 || Math.hypot(x - CRYSTAL.x, z - CRYSTAL.z) < 16) continue;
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
    const bushModel = getModel("bush");
    if (bushModel) {
      bushes.visible = false;
      const fit = 0.9 / bushModel.height;
      for (let i = 0; i < bushesPlaced; i += 1) {
        const matrix = new THREE.Matrix4();
        bushes.getMatrixAt(i, matrix);
        const bush = bushModel.scene.clone(true);
        bush.position.setFromMatrixPosition(matrix);
        bush.scale.setScalar(fit);
        chunk.group.add(bush);
      }
    }

    const clutterGeo = new THREE.DodecahedronGeometry(0.12, 0);
    const clutterMat = new THREE.MeshStandardMaterial({ color: 0x4a4036, roughness: 0.95 });
    const clutter = new THREE.InstancedMesh(clutterGeo, clutterMat, 16);
    let clutterPlaced = 0;
    for (let i = 0; i < 16; i += 1) {
      const seed = chunk.cx * 6113 + chunk.cz * 2741 + i * 23;
      const x = originX + (seeded(seed) - 0.5) * (CHUNK_SIZE - 2);
      const z = originZ + (seeded(seed + 5) - 0.5) * (CHUNK_SIZE - 2);
      if (isWater(x, z) || Math.hypot(x - CRYSTAL.x, z - CRYSTAL.z) < 14) continue;
      dummy.position.set(x, terrainHeight(x, z) + 0.05, z);
      dummy.scale.setScalar(0.6 + seeded(seed + 2) * 0.9);
      dummy.rotation.set(seeded(seed + 3), seeded(seed + 4) * 4, 0);
      dummy.updateMatrix();
      clutter.setMatrixAt(clutterPlaced, dummy.matrix);
      clutterPlaced += 1;
    }
    clutter.count = clutterPlaced;
    clutter.instanceMatrix.needsUpdate = true;
    clutter.computeBoundingSphere();
    chunk.group.add(clutter);
  }
}

export class ChunkWorld {
  readonly group = new THREE.Group();
  private readonly chunks = new Map<string, Chunk>();
  private readonly water: THREE.Mesh;
  private readonly foam: THREE.Mesh;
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
        color: 0x163844,
        roughness: 0.08,
        metalness: 0.48,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
        normalMap: worldTextures().water,
        normalScale: new THREE.Vector2(0.45, 0.45),
      }),
    );
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.y = WATER_LEVEL;
    this.water.renderOrder = 2;
    this.group.add(this.water);
    this.foam = new THREE.Mesh(
      new THREE.PlaneGeometry(CHUNK_SIZE * (LOAD_RADIUS * 2 + 2), CHUNK_SIZE * (LOAD_RADIUS * 2 + 2)),
      new THREE.MeshBasicMaterial({
        color: 0xd5e4ea,
        transparent: true,
        opacity: 0.035,
        depthWrite: false,
      }),
    );
    this.foam.rotation.x = -Math.PI / 2;
    this.foam.position.y = WATER_LEVEL + 0.03;
    this.foam.renderOrder = 3;
    this.group.add(this.foam);

    for (const cave of CAVES) {
      this.group.add(createCaveMesh(cave));
    }
  }

  setWaterReflect(on: boolean): void {
    const material = this.water.material;
    if (!(material instanceof THREE.MeshStandardMaterial) && !(material instanceof THREE.MeshPhysicalMaterial)) return;
    if (on) {
      const next = new THREE.MeshPhysicalMaterial({
        color: 0x0e2c34,
        roughness: 0.18,
        metalness: 0.35,
        transmission: 0,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
        normalMap: worldTextures().water,
        normalScale: new THREE.Vector2(0.55, 0.55),
      });
      material.dispose();
      this.water.material = next;
    } else if (material instanceof THREE.MeshPhysicalMaterial) {
      const next = new THREE.MeshStandardMaterial({
        color: 0x163844,
        roughness: 0.08,
        metalness: 0.48,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
        normalMap: worldTextures().water,
        normalScale: new THREE.Vector2(0.45, 0.45),
      });
      material.dispose();
      this.water.material = next;
    }
  }

  setGrassCount(count: number): void {
    this.grassCount = count;
    this.lastCX = 9999;
  }

  tick(dt: number): void {
    this.windTime += dt;
    const water = this.water.material;
    if ((water instanceof THREE.MeshStandardMaterial || water instanceof THREE.MeshPhysicalMaterial) && water.normalMap) {
      water.normalMap.offset.x += dt * 0.08;
      water.normalMap.offset.y += dt * 0.045;
    }
    this.foam.position.y = WATER_LEVEL + 0.03 + Math.sin(this.windTime * 1.4) * 0.015;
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
    this.foam.position.x = cx * CHUNK_SIZE;
    this.foam.position.z = cz * CHUNK_SIZE;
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
