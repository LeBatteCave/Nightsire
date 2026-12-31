import * as THREE from "three";
import type { GoreLevel } from "../settings/Content";

interface Drop {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface Pool {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

export class Gore {
  readonly group = new THREE.Group();
  level: GoreLevel = "full";
  private drops: Drop[] = [];
  private pools: Pool[] = [];
  private readonly dropMat = new THREE.MeshBasicMaterial({ color: 0x6e0d16 });
  private readonly poolMat = new THREE.MeshBasicMaterial({
    color: 0x4a0a10,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });

  burst(x: number, y: number, z: number, groundY: number): void {
    const count = this.level === "full" ? 22 : 6;
    for (let i = 0; i < count; i += 1) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.035, 5, 4), this.dropMat);
      mesh.position.set(x, y + 1.1, z);
      this.group.add(mesh);
      this.drops.push({
        mesh,
        vx: (Math.random() - 0.5) * 2.4,
        vy: 1.2 + Math.random() * 1.6,
        vz: (Math.random() - 0.5) * 2.4,
        life: 0.7,
      });
    }
    const pool = new THREE.Mesh(new THREE.CircleGeometry(this.level === "full" ? 0.85 : 0.4, 10), this.poolMat.clone());
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, groundY + 0.03, z);
    this.group.add(pool);
    const life = this.level === "full" ? 22 : 8;
    this.pools.push({ mesh: pool, life, maxLife: life });
  }

  update(dt: number): void {
    for (let i = this.drops.length - 1; i >= 0; i -= 1) {
      const drop = this.drops[i]!;
      drop.life -= dt;
      drop.vy -= 9 * dt;
      drop.mesh.position.x += drop.vx * dt;
      drop.mesh.position.y += drop.vy * dt;
      drop.mesh.position.z += drop.vz * dt;
      if (drop.life <= 0) {
        this.group.remove(drop.mesh);
        drop.mesh.geometry.dispose();
        this.drops.splice(i, 1);
      }
    }
    for (let i = this.pools.length - 1; i >= 0; i -= 1) {
      const pool = this.pools[i]!;
      pool.life -= dt;
      const material = pool.mesh.material;
      if (material instanceof THREE.MeshBasicMaterial) material.opacity = Math.max(0, 0.72 * (pool.life / pool.maxLife));
      if (pool.life <= 0) {
        this.group.remove(pool.mesh);
        pool.mesh.geometry.dispose();
        if (material instanceof THREE.Material) material.dispose();
        this.pools.splice(i, 1);
      }
    }
  }
}
