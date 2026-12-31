import * as THREE from "three";
import type { CharacterModel } from "../character/CharacterModel";
import { terrainHeight } from "../world/Height";
import { CRYSTAL, type CrystalSite } from "./CrystalSite";

export class OriginIntro {
  time = 0;
  done = false;
  yearShown = false;
  private sounded = false;

  constructor(
    private readonly site: CrystalSite,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly actor: CharacterModel,
  ) {
    this.site.setVillageCrushed(false);
    this.site.setMistVisible(false);
    this.site.setCrystalHeight(16);
    const ground = terrainHeight(CRYSTAL.x, CRYSTAL.z);
    this.actor.root.position.set(CRYSTAL.x - 12.6, ground, CRYSTAL.z + 8.4);
    this.actor.root.rotation.y = 0.6;
    this.actor.root.visible = true;
  }

  update(dt: number, onSound: () => void): void {
    if (this.done) return;
    this.time += dt;
    const t = this.time;
    const ground = terrainHeight(CRYSTAL.x, CRYSTAL.z);

    if (t < 2.6) {
      const fall = Math.min(1, t / 2.4);
      const height = 16 - fall * 14.15;
      this.site.setCrystalHeight(height);
      this.look(7.2, ground + 2.8, 8.4, 0, ground + Math.max(2.4, height * 0.35), 0);
    } else if (t < 4.6) {
      this.site.setCrystalHeight(1.85);
      this.site.setVillageCrushed(true);
      this.look(6.4, ground + 2.3, 7.2, 0, ground + 1.5, 0);
    } else if (t < 8.6) {
      this.site.setMistVisible(true);
      const sniff = t < 6.4 ? 0 : 0.2;
      const sniffX = t < 7.4 ? 4.6 : -5.2;
      const sniffZ = t < 7.4 ? -3.4 : 4.8;
      this.site.updateMist(t, sniff, sniffX, sniffZ);
      this.look(-6.2, ground + 2.2, 6.8, 0, ground + 1.3, 0);
    } else if (t < 11.6) {
      if (!this.sounded) {
        this.sounded = true;
        onSound();
      }
      const rush = Math.min(1, (t - 8.6) / 1.4);
      const localX = this.actor.root.position.x - CRYSTAL.x;
      const localZ = this.actor.root.position.z - CRYSTAL.z;
      this.site.updateMist(t, rush, localX, localZ);
      this.actor.update(dt, { speed: 0, grounded: true, crouching: false, running: false });
      this.look(
        this.actor.root.position.x + 2.2,
        ground + 1.8,
        this.actor.root.position.z + 2.4,
        this.actor.root.position.x,
        ground + 1.5,
        this.actor.root.position.z,
      );
    } else {
      this.site.setMistVisible(false);
      this.yearShown = true;
      this.look(6.8, ground + 2.4, 7.4, 0, ground + 1.6, 0);
      if (t > 13.8) this.finish();
    }
  }

  skip(): void {
    this.finish();
  }

  private finish(): void {
    this.site.setCrystalHeight(1.85);
    this.site.setVillageCrushed(true);
    this.site.setMistVisible(false);
    this.yearShown = true;
    this.done = true;
  }

  private look(x: number, y: number, z: number, tx: number, ty: number, tz: number): void {
    this.camera.position.set(x, y, z);
    this.camera.lookAt(tx, ty, tz);
  }
}
