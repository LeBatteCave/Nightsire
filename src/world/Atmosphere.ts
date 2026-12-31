import * as THREE from "three";
import { terrainHeight, WATER_LEVEL } from "./Height";

export class Atmosphere {
  readonly group = new THREE.Group();
  private readonly mist: THREE.Mesh[] = [];
  private readonly dust: THREE.Points;
  private time = 0;

  constructor() {
    this.group.name = "atmosphere";
    const mistMat = new THREE.MeshBasicMaterial({
      color: 0xc5d0d4,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    });
    for (let i = 0; i < 6; i += 1) {
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), mistMat.clone());
      sheet.rotation.x = -Math.PI / 2;
      this.group.add(sheet);
      this.mist.push(sheet);
    }

    const count = 80;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 24;
      positions[i * 3 + 1] = Math.random() * 6;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 24;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.dust = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color: 0xe6d3a8, size: 0.06, transparent: true, opacity: 0.45, depthWrite: false }),
    );
    this.group.add(this.dust);
  }

  update(dt: number, x: number, z: number, night: boolean, day: boolean): void {
    this.time += dt;
    const nearWater = terrainHeight(x, z) < WATER_LEVEL + 1.4;
    this.mist.forEach((sheet, index) => {
      const angle = this.time * 0.05 + index;
      sheet.position.set(x + Math.cos(angle) * (6 + index * 3), terrainHeight(x, z) + 0.6 + index * 0.15, z + Math.sin(angle) * (6 + index * 3));
      const material = sheet.material;
      if (material instanceof THREE.MeshBasicMaterial) {
        material.opacity = (night ? 0.045 : 0.015) + (nearWater ? 0.03 : 0);
      }
    });
    this.dust.visible = day;
    this.dust.position.set(x, terrainHeight(x, z), z);
    this.dust.rotation.y += dt * 0.04;
  }
}
