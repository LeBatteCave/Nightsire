import * as THREE from "three";
import { terrainSlope } from "../world/Height";
import type { World } from "../world/World";
import { createCreatureModel } from "../creatures/CreatureModels";
import type { PlayerPresence, PreyView, Wildlife } from "../creatures/Wildlife";

export type CompanionCommand = "follow" | "wait" | "hunt" | "guard" | "attack";

export interface CompanionSave {
  id: string;
  name: string;
  x: number;
  z: number;
  facing: number;
  health: number;
  maxHealth: number;
  blood: number;
  xp: number;
  level: number;
  command: CompanionCommand;
  waitX: number;
  waitZ: number;
}

export interface BloodlineSave {
  companions: CompanionSave[];
}

export interface BloodlineResult {
  deaths: string[];
  notice: string | null;
}

interface Companion {
  id: string;
  name: string;
  x: number;
  z: number;
  facing: number;
  health: number;
  maxHealth: number;
  blood: number;
  xp: number;
  level: number;
  command: CompanionCommand;
  waitX: number;
  waitZ: number;
  attackCd: number;
  model: THREE.Group;
}

const NAMES = ["Ka", "Ru", "Ash", "Mira", "Tor", "Sen", "Vek", "Luma", "Naru", "Osha", "Pek", "Ira", "Dun", "Sela"];
const COMMANDS: CompanionCommand[] = ["follow", "wait", "hunt", "guard", "attack"];

export const BLOODLINE_LEVEL = 2;
export const BLOODLINE_INFLUENCE = 10;

export function bloodlineUnlocked(level: number, influence: number): boolean {
  return level >= BLOODLINE_LEVEL && influence >= BLOODLINE_INFLUENCE;
}

export function maxCompanions(level: number, influence: number): number {
  if (!bloodlineUnlocked(level, influence)) return 0;
  return Math.min(4, 1 + Math.floor((level - 2) / 2));
}

export function emptyBloodline(): BloodlineSave {
  return { companions: [] };
}

export class Bloodline {
  readonly group = new THREE.Group();
  private companions: Companion[] = [];
  private nextId = 1;
  private shadows = true;
  command: CompanionCommand = "follow";

  constructor(private readonly world: World) {
    this.group.name = "bloodline";
  }

  reset(saved?: BloodlineSave): void {
    this.clear();
    this.command = "follow";
    for (const record of saved?.companions ?? []) this.spawn(record);
  }

  toSave(): BloodlineSave {
    return {
      companions: this.companions.map((companion) => ({
        id: companion.id,
        name: companion.name,
        x: companion.x,
        z: companion.z,
        facing: companion.facing,
        health: companion.health,
        maxHealth: companion.maxHealth,
        blood: companion.blood,
        xp: companion.xp,
        level: companion.level,
        command: companion.command,
        waitX: companion.waitX,
        waitZ: companion.waitZ,
      })),
    };
  }

  summary(): { name: string; health: number; blood: number; level: number; command: string; x: number; z: number }[] {
    return this.companions.map((companion) => ({
      name: companion.name,
      health: Math.round(companion.health),
      blood: Math.round(companion.blood),
      level: companion.level,
      command: companion.command,
      x: companion.x,
      z: companion.z,
    }));
  }

  count(): number {
    return this.companions.length;
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  setShadows(enabled: boolean): void {
    this.shadows = enabled;
    this.group.traverse((child) => {
      if (child instanceof THREE.Mesh) child.castShadow = enabled;
    });
  }

  rename(id: string, name: string): void {
    const companion = this.companions.find((item) => item.id === id);
    if (!companion) return;
    const next = name.trim().slice(0, 16);
    if (next) companion.name = next;
  }

  ids(): { id: string; name: string }[] {
    return this.companions.map((companion) => ({ id: companion.id, name: companion.name }));
  }

  setCommand(command: CompanionCommand, player?: PlayerPresence): void {
    if (!COMMANDS.includes(command)) return;
    this.command = command;
    for (const companion of this.companions) {
      companion.command = command;
      if (command === "wait") {
        companion.waitX = companion.x;
        companion.waitZ = companion.z;
      }
    }
    void player;
  }

  turn(x: number, z: number): CompanionSave | null {
    const used = new Set(this.companions.map((companion) => companion.name));
    const name = NAMES.find((item) => !used.has(item)) ?? `Kin ${this.companions.length + 1}`;
    const record: CompanionSave = {
      id: `kin-${this.nextId}`,
      name,
      x,
      z,
      facing: 0,
      health: 46,
      maxHealth: 46,
      blood: 62,
      xp: 0,
      level: 1,
      command: this.command,
      waitX: x,
      waitZ: z,
    };
    this.nextId += 1;
    this.spawn(record);
    return record;
  }

  hurtIndex(index: number, damage: number): void {
    const companion = this.companions[index];
    if (!companion || damage <= 0) return;
    companion.health = Math.max(0, companion.health - damage);
  }

  update(dt: number, player: PlayerPresence, wildlife: Wildlife): BloodlineResult {
    const deaths: string[] = [];
    let notice: string | null = null;
    const prey = wildlife.prey();

    for (const companion of this.companions) {
      companion.attackCd = Math.max(0, companion.attackCd - dt);
      const drain = companion.command === "hunt" || companion.command === "attack" ? 1.05 : 0.55;
      companion.blood = Math.max(0, companion.blood - drain * dt);
      if (companion.blood <= 0) companion.health = Math.max(0, companion.health - 3.2 * dt);

      const hungry = companion.blood < 38 && companion.command !== "wait";
      const hunting = companion.command === "hunt" || hungry;
      const guarding = companion.command === "guard";
      const attacking = companion.command === "attack";

      let target = hunting ? nearestPrey(prey, companion.x, companion.z, 26, false) : null;
      if (!target && (guarding || attacking)) {
        target = nearestPrey(prey, attacking ? player.x : companion.x, attacking ? player.z : companion.z, attacking ? 16 : 9, true);
      }
      if (!target && hunting) target = nearestDowned(prey, companion.x, companion.z, 18);

      let tx = player.x;
      let tz = player.z;
      let speed = 3.6;
      if (companion.command === "wait" && !hungry) {
        tx = companion.waitX;
        tz = companion.waitZ;
        speed = 2.2;
      } else if (companion.command === "follow" && !target) {
        const slot = this.companions.indexOf(companion);
        tx = player.x - Math.sin(player.facing) * 1.8 + Math.cos(player.facing) * (slot - 0.5) * 1.1;
        tz = player.z - Math.cos(player.facing) * 1.8 - Math.sin(player.facing) * (slot - 0.5) * 1.1;
      } else if (companion.command === "guard" && !target) {
        tx = player.x + Math.sin(player.facing + 1.2) * 2.4;
        tz = player.z + Math.cos(player.facing + 1.2) * 2.4;
      } else if (target) {
        tx = target.x;
        tz = target.z;
        speed = 4.4;
      }

      this.steer(companion, tx, tz, speed, dt);

      if (target) {
        const dist = Math.hypot(target.x - companion.x, target.z - companion.z);
        if (target.state === "down" && dist < 1.8) {
          const gained = wildlife.feedDowned(target.id);
          if (gained > 0) {
            companion.blood = Math.min(100, companion.blood + gained);
            this.gainXp(companion, 12);
            notice = `${companion.name} fed.`;
          }
        } else if (dist < 1.7 && companion.attackCd <= 0 && target.state !== "down") {
          const hit = wildlife.strike(target.id, 10 + companion.level * 2);
          companion.attackCd = 0.85;
          if (hit.downed) this.gainXp(companion, 8);
        }
      }

      this.place(companion);
    }

    for (let i = this.companions.length - 1; i >= 0; i -= 1) {
      const companion = this.companions[i]!;
      if (companion.health > 0) continue;
      deaths.push(companion.name);
      this.group.remove(companion.model);
      this.companions.splice(i, 1);
    }

    return { deaths, notice };
  }

  private gainXp(companion: Companion, amount: number): void {
    companion.xp += amount;
    const need = 40 + companion.level * 12;
    if (companion.xp < need) return;
    companion.xp -= need;
    companion.level += 1;
    companion.maxHealth += 6;
    companion.health = Math.min(companion.maxHealth, companion.health + 8);
  }

  private spawn(record: CompanionSave): void {
    const model = createCreatureModel("proto");
    tintFledgling(model);
    this.group.add(model);
    const companion: Companion = {
      id: record.id || `kin-${this.nextId}`,
      name: record.name || "Ka",
      x: record.x,
      z: record.z,
      facing: record.facing,
      health: record.health,
      maxHealth: record.maxHealth,
      blood: record.blood,
      xp: record.xp,
      level: record.level,
      command: COMMANDS.includes(record.command) ? record.command : "follow",
      waitX: record.waitX,
      waitZ: record.waitZ,
      attackCd: 0,
      model,
    };
    const numeric = Number(String(companion.id).replace(/\D/g, ""));
    if (Number.isFinite(numeric)) this.nextId = Math.max(this.nextId, numeric + 1);
    this.companions.push(companion);
    this.place(companion);
    this.setShadows(this.shadows);
  }

  private steer(companion: Companion, tx: number, tz: number, speed: number, dt: number): void {
    const dx = tx - companion.x;
    const dz = tz - companion.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.35) return;
    const nx = companion.x + (dx / len) * speed * dt;
    const nz = companion.z + (dz / len) * speed * dt;
    // The player can walk low ground and river shallows. Companions use the same footing.
    if (terrainSlope(nx, nz) >= 0.95) return;
    const moved = this.world.resolveMove(nx, nz, 0.34);
    const resolved = this.world.blockOutsiders(moved.x, moved.z, 0.34);
    companion.x = resolved.x;
    companion.z = resolved.z;
    companion.facing = Math.atan2(dx, dz);
  }

  private place(companion: Companion): void {
    const y = this.world.groundHeight(companion.x, companion.z);
    companion.model.position.set(companion.x, y, companion.z);
    companion.model.rotation.y = companion.facing;
  }

  private clear(): void {
    for (const companion of this.companions) this.group.remove(companion.model);
    this.companions = [];
  }
}

function nearestPrey(prey: PreyView[], x: number, z: number, radius: number, aggressiveOnly: boolean): PreyView | null {
  let best: PreyView | null = null;
  let bestDist = radius;
  for (const item of prey) {
    if (item.state === "fed" || item.state === "down") continue;
    if (aggressiveOnly && !item.aggressive) continue;
    if (!aggressiveOnly && item.kind !== "deer" && item.kind !== "boar") continue;
    const dist = Math.hypot(item.x - x, item.z - z);
    if (dist < bestDist) {
      best = item;
      bestDist = dist;
    }
  }
  return best;
}

function nearestDowned(prey: PreyView[], x: number, z: number, radius: number): PreyView | null {
  let best: PreyView | null = null;
  let bestDist = radius;
  for (const item of prey) {
    if (item.state !== "down") continue;
    const dist = Math.hypot(item.x - x, item.z - z);
    if (dist < bestDist) {
      best = item;
      bestDist = dist;
    }
  }
  return best;
}

function tintFledgling(model: THREE.Group): void {
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const material = child.material;
    if (!(material instanceof THREE.MeshStandardMaterial)) return;
    material.color.offsetHSL(0, -0.08, 0.08);
    material.emissive.set(0x3a1018);
    material.emissiveIntensity = 0.18;
  });
}
