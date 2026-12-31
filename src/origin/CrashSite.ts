import * as THREE from "three";
import { terrainHeight } from "../world/Height";

/** Center of the world map. The crashed ship sits here. */
export const CRASH = { x: 0, z: 0 };

/** About twice the old house-sized bubble. Only the first vampire may cross it. */
export const BUBBLE_RADIUS = 10.4;

/** New games start beside the ship, outside the bubble. */
export const SHIP_SPAWN = { x: 12.7, z: 1.8 };

export function insideBubble(x: number, z: number): boolean {
  return Math.hypot(x - CRASH.x, z - CRASH.z) < BUBBLE_RADIUS;
}

export function pushOutOfBubble(x: number, z: number, radius: number): { x: number; z: number } {
  const dx = x - CRASH.x;
  const dz = z - CRASH.z;
  const dist = Math.hypot(dx, dz);
  const min = BUBBLE_RADIUS + radius;
  if (dist >= min) return { x, z };
  if (dist < 0.0001) return { x: CRASH.x + min, z: CRASH.z };
  const scale = min / dist;
  return { x: CRASH.x + dx * scale, z: CRASH.z + dz * scale };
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

export class CrashSite {
  readonly group = new THREE.Group();
  readonly ship = new THREE.Group();
  readonly mist = new THREE.Group();
  private readonly hatch: THREE.Mesh;
  private readonly bubble: THREE.Mesh;
  private readonly mistBits: THREE.Mesh[] = [];

  constructor() {
    this.group.name = "crash-site";
    const ground = terrainHeight(CRASH.x, CRASH.z);
    this.group.position.set(CRASH.x, ground, CRASH.z);

    const crater = mesh(
      new THREE.CylinderGeometry(6.4, 7.6, 0.35, 18),
      mat(0x2a221c, { roughness: 0.95, metalness: 0.02 }),
      0,
      0.02,
      0,
    );
    crater.receiveShadow = true;
    this.group.add(crater);
    const rim = mesh(
      new THREE.TorusGeometry(6.8, 0.38, 6, 20),
      mat(0x3a2c24, { roughness: 0.94, metalness: 0.02 }),
      0,
      0.18,
      0,
    );
    rim.rotation.x = Math.PI / 2;
    this.group.add(rim);

    this.buildVillage();
    this.buildShip();
    this.hatch = this.ship.getObjectByName("hatch") as THREE.Mesh;
    this.buildMist();

    this.bubble = new THREE.Mesh(
      new THREE.SphereGeometry(BUBBLE_RADIUS, 24, 16),
      new THREE.MeshBasicMaterial({
        color: 0xd4787c,
        transparent: true,
        opacity: 0.1,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    this.bubble.position.y = 2.1;
    this.bubble.visible = false;
    this.group.add(this.bubble);
  }

  setHatchOpen(open: boolean): void {
    this.hatch.rotation.z = open ? -1.15 : 0;
  }

  setMistVisible(visible: boolean): void {
    this.mist.visible = visible;
  }

  /** Drift the mist. `pull` of 1 gathers it at the given local point. */
  updateMist(time: number, pull: number, targetX: number, targetZ: number): void {
    for (let i = 0; i < this.mistBits.length; i += 1) {
      const bit = this.mistBits[i]!;
      const angle = time * 0.7 + i * 0.9;
      const radius = 1.4 + (i % 4) * 0.55;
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

  private buildShip(): void {
    this.ship.position.set(0.2, 0.55, -0.3);
    this.ship.rotation.set(0.18, 0.7, -0.22);
    this.ship.scale.setScalar(1.55);
    const hull = mat(0x6a7078, { metalness: 0.45, roughness: 0.38 });
    const dark = mat(0x2c3036, { metalness: 0.35, roughness: 0.5 });
    const body = mesh(new THREE.SphereGeometry(1.15, 12, 8), hull, 0, 0.7, 0);
    body.scale.set(1.7, 0.72, 0.85);
    this.ship.add(body);
    const nose = mesh(new THREE.ConeGeometry(0.42, 1.1, 8), hull, 1.7, 0.62, 0);
    nose.rotation.z = -Math.PI / 2;
    this.ship.add(nose);
    this.ship.add(mesh(new THREE.BoxGeometry(0.7, 0.08, 1.6), dark, -0.2, 0.55, 0));
    const hatch = mesh(new THREE.BoxGeometry(0.08, 0.7, 0.55), dark, 0.15, 0.85, 0.72);
    hatch.name = "hatch";
    this.ship.add(hatch);
    const glow = new THREE.PointLight(0xff6a4a, 2.2, 14, 1.4);
    glow.position.set(0.2, 0.9, 0.4);
    this.ship.add(glow);
    this.group.add(this.ship);
  }

  private buildVillage(): void {
    const burnt = mat(0x2a211c, { roughness: 0.96, metalness: 0.02 });
    const ash = mat(0x3a3028, { roughness: 0.95, metalness: 0 });
    const spots: [number, number][] = [
      [-9.5, 4.2],
      [-7.2, -8.4],
      [8.6, -7.5],
      [10.2, 5.4],
      [-2.4, 11.2],
    ];
    for (const [x, z] of spots) {
      const hut = mesh(new THREE.ConeGeometry(1.7, 1.8, 6), burnt, x, 0.55, z);
      hut.rotation.z = 0.45;
      hut.scale.y = 0.62;
      this.group.add(hut);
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
      color: 0xc41828,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    for (let i = 0; i < 14; i += 1) {
      const bit = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 5), mistMat);
      this.mist.add(bit);
      this.mistBits.push(bit);
    }
    this.mist.visible = false;
    this.group.add(this.mist);
    this.buildEmbers();
  }

  private buildEmbers(): void {
    const ember = new THREE.MeshBasicMaterial({ color: 0xff6a32, transparent: true, opacity: 0.8 });
    for (let i = 0; i < 10; i += 1) {
      const bit = new THREE.Mesh(new THREE.SphereGeometry(0.05, 4, 3), ember);
      bit.position.set((i - 5) * 0.35, 0.4 + (i % 3) * 0.25, (i % 4) * 0.3 - 0.4);
      this.group.add(bit);
    }
    const smoke = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x2a2422, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    smoke.position.set(0.4, 2.2, 0.2);
    smoke.scale.set(1.2, 1.8, 1.1);
    this.group.add(smoke);
  }
}
