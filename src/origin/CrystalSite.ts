import * as THREE from "three";
import { terrainHeight } from "../world/Height";

/** Center of the world map. The crimson crystal sits here. */
export const CRYSTAL = { x: 0, z: 0 };

/** One third larger than the old 10.4 m shelter. Only the first vampire may cross it. */
export const BUBBLE_RADIUS = 13.9;

/** New games start beside the crystal, outside the bubble. */
export const CRYSTAL_SPAWN = { x: 16.4, z: 2.2 };

export function insideBubble(x: number, z: number): boolean {
  return Math.hypot(x - CRYSTAL.x, z - CRYSTAL.z) < BUBBLE_RADIUS;
}

export function pushOutOfBubble(x: number, z: number, radius: number): { x: number; z: number } {
  const dx = x - CRYSTAL.x;
  const dz = z - CRYSTAL.z;
  const dist = Math.hypot(dx, dz);
  const min = BUBBLE_RADIUS + radius;
  if (dist >= min) return { x, z };
  if (dist < 0.0001) return { x: CRYSTAL.x + min, z: CRYSTAL.z };
  const scale = min / dist;
  return { x: CRYSTAL.x + dx * scale, z: CRYSTAL.z + dz * scale };
}

function mat(color: number, extras: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.18, ...extras });
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(x, y, z);
  item.castShadow = true;
  item.receiveShadow = true;
  return item;
}

export class CrystalSite {
  readonly group = new THREE.Group();
  readonly crystal = new THREE.Group();
  readonly mist = new THREE.Group();
  private readonly bubble: THREE.Mesh;
  private readonly mistBits: THREE.Mesh[] = [];
  private readonly huts: THREE.Mesh[] = [];
  private readonly villagers: THREE.Group[] = [];
  private glow: THREE.PointLight | null = null;
  private fill: THREE.PointLight | null = null;
  private pulse = 0;
  private crushed = true;

  constructor() {
    this.group.name = "crystal-site";
    const ground = terrainHeight(CRYSTAL.x, CRYSTAL.z);
    this.group.position.set(CRYSTAL.x, ground, CRYSTAL.z);

    const crater = mesh(
      new THREE.CylinderGeometry(5.2, 6.8, 0.42, 18),
      mat(0x2a1818, { roughness: 0.95, metalness: 0.02 }),
      0,
      0.02,
      0,
    );
    crater.receiveShadow = true;
    this.group.add(crater);
    const rim = mesh(
      new THREE.TorusGeometry(6.1, 0.34, 6, 20),
      mat(0x3a2422, { roughness: 0.94, metalness: 0.02 }),
      0,
      0.16,
      0,
    );
    rim.rotation.x = Math.PI / 2;
    this.group.add(rim);

    this.buildVillage();
    this.buildCrystal();
    this.buildMist();

    this.bubble = new THREE.Mesh(
      new THREE.SphereGeometry(BUBBLE_RADIUS, 24, 16),
      new THREE.MeshBasicMaterial({
        color: 0x6a1820,
        transparent: true,
        opacity: 0.1,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    this.bubble.position.y = 2.4;
    this.bubble.visible = false;
    this.group.add(this.bubble);
    this.setVillageCrushed(true);
  }

  setCrystalHeight(y: number): void {
    this.crystal.position.y = y;
  }

  setVillageCrushed(crushed: boolean): void {
    this.crushed = crushed;
    for (const hut of this.huts) {
      hut.rotation.z = crushed ? 0.85 : 0;
      hut.scale.y = crushed ? 0.42 : 1;
      hut.position.y = crushed ? 0.42 : 0.9;
      const fire = hut.userData.fire as THREE.PointLight | undefined;
      if (fire) fire.intensity = crushed ? 0.22 : 1.15;
      const material = hut.material;
      if (material instanceof THREE.MeshStandardMaterial) {
        material.emissiveIntensity = crushed ? 0.28 : 0.12;
      }
    }
    for (const villager of this.villagers) {
      villager.rotation.z = crushed ? Math.PI / 2 : 0;
      villager.position.y = crushed ? 0.18 : 0;
      villager.visible = true;
    }
  }

  setMistVisible(visible: boolean): void {
    this.mist.visible = visible;
  }

  /** Drift the mist. `pull` of 1 gathers it at the given local point. */
  updateMist(time: number, pull: number, targetX: number, targetZ: number): void {
    for (let i = 0; i < this.mistBits.length; i += 1) {
      const bit = this.mistBits[i]!;
      const angle = time * 0.7 + i * 0.9;
      const radius = 2.2 + (i % 5) * 0.85;
      const wanderX = Math.cos(angle) * radius;
      const wanderZ = Math.sin(angle * 0.8) * radius;
      bit.position.x = THREE.MathUtils.lerp(wanderX, targetX, pull);
      bit.position.z = THREE.MathUtils.lerp(wanderZ, targetZ, pull);
      bit.position.y = 0.7 + Math.sin(time * 2 + i) * 0.25 + pull * 0.7;
      const scale = 0.55 + (1 - pull) * 0.35;
      bit.scale.setScalar(scale);
    }
  }

  setBubbleVisible(inside: boolean): void {
    this.bubble.visible = inside;
  }

  update(dt: number): void {
    this.pulse += dt;
    if (this.glow) this.glow.intensity = 1.55 + Math.sin(this.pulse * 1.6) * 0.18;
    if (this.fill) this.fill.intensity = 0.72 + Math.sin(this.pulse * 1.2) * 0.08;
    if (!this.crushed) {
      for (let i = 0; i < this.villagers.length; i += 1) {
        const villager = this.villagers[i]!;
        villager.position.y = Math.abs(Math.sin(this.pulse * 2 + i)) * 0.04;
      }
    }
  }

  private buildCrystal(): void {
    this.crystal.position.set(0.15, 1.85, -0.1);
    this.crystal.rotation.set(0.48, 0.55, -0.32);
    const body = new THREE.MeshStandardMaterial({
      color: 0x3a0a10,
      emissive: 0x4a0c14,
      emissiveIntensity: 0.38,
      roughness: 0.34,
      metalness: 0.1,
    });
    const core = new THREE.MeshStandardMaterial({
      color: 0x541018,
      emissive: 0x6a1420,
      emissiveIntensity: 0.48,
      roughness: 0.28,
      metalness: 0.06,
      transparent: true,
      opacity: 0.7,
    });
    const shaft = mesh(new THREE.CylinderGeometry(0.78, 1.12, 3.9, 6), body, 0, 0.35, 0);
    const tip = mesh(new THREE.ConeGeometry(0.78, 1.4, 6), body, 0, 2.95, 0);
    const root = mesh(new THREE.ConeGeometry(1.18, 1.1, 6), body, 0, -2.1, 0);
    root.rotation.x = Math.PI;
    const inner = mesh(new THREE.CylinderGeometry(0.32, 0.48, 3.05, 5), core, 0, 0.3, 0);
    this.crystal.add(shaft, tip, root, inner);
    const glow = new THREE.PointLight(0x7a1822, 1.55, 22, 1.45);
    glow.position.set(0, 1.1, 0);
    this.crystal.add(glow);
    this.glow = glow;
    const fill = new THREE.PointLight(0x5a1018, 0.72, 28, 1.7);
    fill.position.set(0, 2.4, 0);
    this.group.add(fill);
    this.fill = fill;
    this.group.add(this.crystal);
  }

  private buildVillage(): void {
    const hide = mat(0x8a6248, { roughness: 0.9, metalness: 0.02, emissive: 0x3a1014, emissiveIntensity: 0.18 });
    const burnt = mat(0x4a3028, { roughness: 0.94, metalness: 0.02, emissive: 0x2a0c10, emissiveIntensity: 0.12 });
    const ash = mat(0x5a4034, { roughness: 0.93, metalness: 0, emissive: 0x2a1012, emissiveIntensity: 0.1 });
    const spots: [number, number][] = [
      [-9.5, 4.2],
      [-7.2, -8.4],
      [8.6, -7.5],
      [10.2, 5.4],
      [-2.4, 11.2],
    ];
    for (const [x, z] of spots) {
      const hut = mesh(new THREE.ConeGeometry(1.7, 1.8, 6), hide, x, 0.9, z);
      this.huts.push(hut);
      this.group.add(hut);
      const fire = new THREE.PointLight(0xd4783a, 1.15, 9, 1.6);
      fire.position.set(x, 0.7, z);
      hut.userData.fire = fire;
      this.group.add(fire);
    }
    const people: [number, number][] = [
      [-6.4, 2.2],
      [-4.8, -5.6],
      [5.6, -4.4],
      [7.2, 3.1],
      [-1.6, 7.4],
      [3.4, 6.2],
    ];
    for (const [x, z] of people) {
      const villager = new THREE.Group();
      const body = mesh(new THREE.CapsuleGeometry(0.22, 0.7, 3, 6), burnt, 0, 0.7, 0);
      const head = mesh(new THREE.SphereGeometry(0.16, 8, 6), ash, 0, 1.28, 0);
      villager.add(body, head);
      villager.position.set(x, 0, z);
      this.villagers.push(villager);
      this.group.add(villager);
    }
    for (let i = 0; i < 10; i += 1) {
      const angle = i * 0.9;
      const radius = 7.4 + (i % 3);
      const debris = mesh(
        new THREE.DodecahedronGeometry(0.28 + (i % 3) * 0.08, 0),
        ash,
        Math.cos(angle) * radius,
        0.18,
        Math.sin(angle) * radius,
      );
      debris.rotation.set(i, i * 0.4, 0.2);
      this.group.add(debris);
    }
  }

  private buildMist(): void {
    const mistMat = new THREE.MeshBasicMaterial({
      color: 0x6a1018,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    for (let i = 0; i < 16; i += 1) {
      const bit = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 5), mistMat);
      this.mist.add(bit);
      this.mistBits.push(bit);
    }
    this.mist.visible = false;
    this.group.add(this.mist);
  }
}
