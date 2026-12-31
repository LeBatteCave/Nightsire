import * as THREE from "three";
import type { CharacterModel } from "../character/CharacterModel";
import { terrainHeight } from "../world/Height";
import { CRASH, type CrashSite } from "./CrashSite";

export class OriginIntro {
  time = 0;
  done = false;
  yearShown = false;
  private sounded = false;

  constructor(
    private readonly crash: CrashSite,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly actor: CharacterModel,
  ) {
    this.crash.setHatchOpen(false);
    this.crash.setMistVisible(false);
    this.crash.ship.position.y = 16;
    const ground = terrainHeight(CRASH.x, CRASH.z);
    this.actor.root.position.set(CRASH.x - 12.6, ground, CRASH.z + 8.4);
    this.actor.root.rotation.y = 0.6;
    this.actor.root.visible = true;
  }

  update(dt: number, onSound: () => void): void {
    if (this.done) return;
    this.time += dt;
    const t = this.time;
    const ground = terrainHeight(CRASH.x, CRASH.z);

    if (t < 2.4) {
      const fall = Math.min(1, t / 2.2);
      this.crash.ship.position.y = 16 - fall * 15.45;
      this.look(8, ground + 6, 11, 0, ground + 4, 0);
    } else if (t < 4.2) {
      this.crash.ship.position.y = 0.55;
      this.crash.setHatchOpen(true);
      this.look(6, ground + 2.4, 7, 0, ground + 1.2, 0);
    } else if (t < 8.2) {
      this.crash.setMistVisible(true);
      const sniff = t < 6.2 ? 0 : 0.15;
      this.crash.updateMist(t, sniff, 3.2, 2.4);
      this.look(-4, ground + 2.2, 8, 1.5, ground + 1, 1);
    } else if (t < 11.2) {
      if (!this.sounded) {
        this.sounded = true;
        onSound();
      }
      const rush = Math.min(1, (t - 8.2) / 1.4);
      const localX = this.actor.root.position.x - CRASH.x;
      const localZ = this.actor.root.position.z - CRASH.z;
      this.crash.updateMist(t, rush, localX, localZ);
      this.actor.update(dt, { speed: 0, grounded: true, crouching: false, running: false });
      this.look(this.actor.root.position.x + 2.2, ground + 1.8, this.actor.root.position.z + 2.4, this.actor.root.position.x, ground + 1.5, this.actor.root.position.z);
    } else {
      this.crash.setMistVisible(false);
      this.yearShown = true;
      this.look(9, ground + 3.2, 8, 0, ground + 1.2, 0);
      if (t > 13.4) this.finish();
    }
  }

  skip(): void {
    this.finish();
  }

  private finish(): void {
    this.crash.ship.position.y = 0.55;
    this.crash.setHatchOpen(true);
    this.crash.setMistVisible(false);
    this.yearShown = true;
    this.done = true;
  }

  private look(x: number, y: number, z: number, tx: number, ty: number, tz: number): void {
    this.camera.position.set(x, y, z);
    this.camera.lookAt(tx, ty, tz);
  }
}
