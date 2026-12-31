import * as THREE from "three";
import { isWater, terrainHeight, terrainSlope, WATER_LEVEL } from "../world/Height";
import type { World } from "../world/World";
import { createCreatureModel, type CreatureKind } from "./CreatureModels";

export interface PlayerPresence {
  x: number;
  y: number;
  z: number;
  facing: number;
  crouching: boolean;
  running: boolean;
  speed: number;
  dodging: boolean;
}

export interface WildlifeResult {
  playerDamage: number;
  feedPrompt: string | null;
  feeding: boolean;
  fedBlood: number;
  fedKind: CreatureKind | null;
  hit: boolean;
  downed: CreatureKind[];
  spared: number;
  cue: "attack" | "hit" | "feed" | null;
}

export interface PreyView {
  id: number;
  kind: CreatureKind;
  x: number;
  z: number;
  health: number;
  state: string;
  aggressive: boolean;
}

interface Creature {
  id: number;
  kind: CreatureKind;
  aggressive: boolean;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  facing: number;
  health: number;
  maxHealth: number;
  blood: number;
  state: "wander" | "flee" | "fight" | "down" | "fed";
  alert: number;
  attackCd: number;
  wanderAngle: number;
  wanderTimer: number;
  feedable: boolean;
  model: THREE.Group;
}

const STATS: Record<CreatureKind, { health: number; blood: number; speed: number; detect: number; damage: number; aggressive: boolean }> = {
  deer: { health: 28, blood: 34, speed: 6.4, detect: 16, damage: 0, aggressive: false },
  boar: { health: 42, blood: 40, speed: 5.2, detect: 13, damage: 6, aggressive: false },
  wolf: { health: 40, blood: 28, speed: 6.8, detect: 18, damage: 9, aggressive: true },
  bear: { health: 84, blood: 56, speed: 4.6, detect: 15, damage: 15, aggressive: true },
  proto: { health: 34, blood: 44, speed: 4.4, detect: 14, damage: 7, aggressive: false },
};

const SPAWNS: { kind: CreatureKind; x: number; z: number; fighter?: boolean }[] = [
  { kind: "deer", x: 24, z: 16 },
  { kind: "deer", x: -20, z: 22 },
  { kind: "deer", x: 42, z: 6 },
  { kind: "deer", x: -32, z: -18 },
  { kind: "deer", x: 10, z: 44 },
  { kind: "deer", x: 58, z: -22 },
  { kind: "boar", x: 30, z: 32 },
  { kind: "boar", x: -42, z: 34 },
  { kind: "boar", x: 62, z: 26 },
  { kind: "boar", x: -16, z: -50 },
  { kind: "wolf", x: -58, z: -18 },
  { kind: "wolf", x: 74, z: 8 },
  { kind: "wolf", x: 18, z: -64 },
  { kind: "bear", x: 96, z: 42 },
  { kind: "bear", x: -86, z: -28 },
];

export class Wildlife {
  readonly group = new THREE.Group();
  private readonly creatures: Creature[] = [];
  private feedTarget: Creature | null = null;
  private feedTimer = 0;
  private clawDamage = 22;
  private highlight = false;
  private carried: Creature | null = null;
  private thrown: { mesh: THREE.Object3D; vx: number; vz: number; life: number } | null = null;
  private readonly sparedIds = new Set<number>();
  private readonly downedSeen = new Set<number>();
  private nextId = 1;
  private shadows = true;

  constructor(private readonly world: World) {
    this.group.name = "wildlife";
    for (const spawn of SPAWNS) this.spawn(spawn.kind, spawn.x, spawn.z, spawn.fighter === true);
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

  reset(): void {
    for (const creature of this.creatures) {
      this.group.remove(creature.model);
    }
    this.creatures.length = 0;
    this.feedTarget = null;
    this.feedTimer = 0;
    this.carried = null;
    this.thrown = null;
    this.sparedIds.clear();
    this.downedSeen.clear();
    for (const spawn of SPAWNS) this.spawn(spawn.kind, spawn.x, spawn.z, spawn.fighter === true);
    this.setShadows(this.shadows);
  }

  hostileEngaged(x: number, z: number, radius = 14): boolean {
    return this.creatures.some(
      (creature) => creature.state === "fight" && Math.hypot(creature.x - x, creature.z - z) < radius,
    );
  }

  debugPlace(kind: CreatureKind, x: number, z: number): { x: number; z: number } | null {
    const creature = this.creatures.find((item) => item.kind === kind);
    if (!creature) return null;
    const resolved = this.world.blockOutsiders(x, z, 0.4);
    creature.x = resolved.x;
    creature.z = resolved.z;
    return { x: creature.x, z: creature.z };
  }

  summary(): { kind: CreatureKind; x: number; z: number; health: number; state: string }[] {
    return this.creatures.map((creature) => ({
      kind: creature.kind,
      x: creature.x,
      z: creature.z,
      health: creature.health,
      state: creature.state,
    }));
  }

  update(
    dt: number,
    player: PlayerPresence,
    attack: boolean,
    feed: boolean,
  ): WildlifeResult {
    let playerDamage = 0;
    let cue: WildlifeResult["cue"] = null;
    let fedBlood = 0;
    let fedKind: CreatureKind | null = null;
    const downed: CreatureKind[] = [];
    let spared = 0;

    if (this.feedTarget) {
      this.feedTimer -= dt;
      this.feedTarget.model.rotation.z = Math.sin(this.feedTimer * 10) * 0.04;
      if (this.feedTimer <= 0) {
        fedBlood = this.feedTarget.blood;
        this.feedTarget.state = "fed";
        this.feedTarget.feedable = false;
        this.feedTarget.model.visible = false;
        fedKind = this.feedTarget.kind;
        this.feedTarget = null;
        cue = "feed";
      }
      return { playerDamage: 0, feedPrompt: "Feeding…", feeding: true, fedBlood, fedKind, hit: false, downed: [], spared: 0, cue };
    }

    this.updateThrow(dt, downed);
    if (this.carried) this.holdCarried(player);

    let hit = false;
    if (attack) {
      hit = this.claw(player);
      if (hit) cue = "hit";
    }

    for (const creature of this.creatures) {
      if (creature.state === "fed") continue;
      if (creature === this.carried) continue;
      this.think(creature, dt, player);
      if (creature.state === "down" && !this.downedSeen.has(creature.id)) {
        this.downedSeen.add(creature.id);
        downed.push(creature.kind);
      }
      if (
        creature.kind === "proto" &&
        creature.state === "down" &&
        !this.sparedIds.has(creature.id) &&
        Math.hypot(creature.x - player.x, creature.z - player.z) > 10
      ) {
        this.sparedIds.add(creature.id);
        spared += 1;
      }
      if (creature.state === "fight" && creature.attackCd <= 0) {
        const dist = Math.hypot(creature.x - player.x, creature.z - player.z);
        if (dist < 1.7 && !player.dodging) {
          playerDamage += STATS[creature.kind].damage;
          creature.attackCd = 1.05;
          cue = "attack";
        }
      }
      this.place(creature, dt);
    }

    const target = this.feedCandidate(player);
    if (feed && target) {
      this.feedTarget = target;
      this.feedTimer = 1.35;
      target.alert = 0;
      cue = "feed";
      return { playerDamage, feedPrompt: "Feeding…", feeding: true, fedBlood: 0, fedKind: null, hit: false, downed: [], spared: 0, cue };
    }

    return {
      playerDamage,
      feedPrompt: this.carried
        ? "Press G to throw"
        : target
          ? `Press R to feed on the ${label(target.kind)}`
          : null,
      feeding: false,
      fedBlood: 0,
      fedKind,
      hit,
      downed,
      spared,
      cue,
    };
  }

  private spawn(kind: CreatureKind, x: number, z: number, fighter: boolean): void {
    const stats = STATS[kind];
    const spot = drySpot(x, z);
    const model = createCreatureModel(kind);
    this.group.add(model);
    const creature: Creature = {
      id: this.nextId,
      kind,
      aggressive: stats.aggressive || fighter,
      homeX: spot.x,
      homeZ: spot.z,
      x: spot.x,
      z: spot.z,
      facing: 0,
      health: stats.health,
      maxHealth: stats.health,
      blood: stats.blood,
      state: "wander",
      alert: 0,
      attackCd: 0,
      wanderAngle: (this.nextId * 1.7) % (Math.PI * 2),
      wanderTimer: 1 + (this.nextId % 3),
      feedable: true,
      model,
    };
    this.nextId += 1;
    this.creatures.push(creature);
    this.place(creature, 0);
    this.paint(creature);
  }

  private think(creature: Creature, dt: number, player: PlayerPresence): void {
    creature.attackCd = Math.max(0, creature.attackCd - dt);
    if (creature.health <= 0) {
      creature.state = "down";
      creature.model.rotation.z = Math.PI / 2;
      return;
    }
    creature.model.rotation.z = 0;

    const dist = Math.hypot(creature.x - player.x, creature.z - player.z);
    const stats = STATS[creature.kind];
    let detect = stats.detect;
    if (player.running) detect *= 1.35;
    if (player.speed < 0.15) detect *= 0.8;
    // Crouch keeps prey from noticing until the vampire is close enough to feed.
    if (player.crouching) detect = creature.aggressive ? 3.6 : 2.0;
    const sneakingPast = player.crouching && !creature.aggressive && dist < 2.8;
    if (sneakingPast) creature.alert = 0;
    else if (dist < detect) creature.alert = 1.6;
    else creature.alert = Math.max(0, creature.alert - dt);

    if (creature.alert > 0 && dist < 28) {
      if (creature.aggressive || (creature.kind === "boar" && dist < 3.2)) creature.state = "fight";
      else creature.state = "flee";
    } else if (creature.state !== "wander") {
      creature.state = "wander";
    }

    const speed = creature.state === "flee" ? stats.speed : creature.state === "fight" ? stats.speed * 0.85 : stats.speed * 0.35;
    let dirX = 0;
    let dirZ = 0;
    if (creature.state === "flee") {
      dirX = creature.x - player.x;
      dirZ = creature.z - player.z;
    } else if (creature.state === "fight") {
      dirX = player.x - creature.x;
      dirZ = player.z - creature.z;
      if (dist < 1.35) {
        dirX = 0;
        dirZ = 0;
      }
    } else {
      creature.wanderTimer -= dt;
      if (creature.wanderTimer <= 0) {
        creature.wanderAngle += 0.8 + (creature.id % 5) * 0.3;
        creature.wanderTimer = 1.6 + (creature.id % 4) * 0.4;
      }
      const homeDist = Math.hypot(creature.x - creature.homeX, creature.z - creature.homeZ);
      if (homeDist > 16) {
        dirX = creature.homeX - creature.x;
        dirZ = creature.homeZ - creature.z;
      } else {
        dirX = Math.sin(creature.wanderAngle);
        dirZ = Math.cos(creature.wanderAngle);
      }
    }

    const len = Math.hypot(dirX, dirZ);
    if (len > 0.001) {
      dirX /= len;
      dirZ /= len;
      const nx = creature.x + dirX * speed * dt;
      const nz = creature.z + dirZ * speed * dt;
      if (!isWater(nx, nz) && terrainSlope(nx, nz) < 0.85) {
        const moved = this.world.resolveMove(nx, nz, 0.4);
        const resolved = this.world.blockOutsiders(moved.x, moved.z, 0.4);
        creature.x = resolved.x;
        creature.z = resolved.z;
        creature.facing = Math.atan2(dirX, dirZ);
      } else {
        creature.wanderAngle += 1.4;
      }
    }
  }

  private claw(player: PlayerPresence): boolean {
    let hit = false;
    const forwardX = Math.sin(player.facing);
    const forwardZ = Math.cos(player.facing);
    for (const creature of this.creatures) {
      if (creature.state === "fed" || creature.state === "down") continue;
      const dx = creature.x - player.x;
      const dz = creature.z - player.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.4 || dist < 0.001) continue;
      const facing = (dx / dist) * forwardX + (dz / dist) * forwardZ;
      if (dist > 1.35 && facing < 0.05) continue;
      creature.health -= this.clawDamage;
      creature.alert = 2;
      hit = true;
      if (creature.health <= 0) {
        creature.health = 0;
        creature.state = "down";
      }
    }
    return hit;
  }

  setClawDamage(amount: number): void {
    this.clawDamage = amount;
  }

  setHighlight(on: boolean): void {
    this.highlight = on;
    for (const creature of this.creatures) this.paint(creature);
  }

  prey(): PreyView[] {
    return this.creatures
      .filter((creature) => creature.state !== "fed")
      .map((creature) => ({
        id: creature.id,
        kind: creature.kind,
        x: creature.x,
        z: creature.z,
        health: creature.health,
        state: creature.state,
        aggressive: creature.aggressive,
      }));
  }

  strike(id: number, damage: number): { hit: boolean; downed: boolean; kind: CreatureKind | null } {
    const creature = this.creatures.find((item) => item.id === id);
    if (!creature || creature.state === "fed" || creature.state === "down") {
      return { hit: false, downed: false, kind: null };
    }
    creature.health -= damage;
    creature.alert = 2;
    if (creature.health <= 0) {
      creature.health = 0;
      creature.state = "down";
      return { hit: true, downed: true, kind: creature.kind };
    }
    return { hit: true, downed: false, kind: creature.kind };
  }

  feedDowned(id: number): number {
    const creature = this.creatures.find((item) => item.id === id);
    if (!creature || creature.state !== "down") return 0;
    const blood = creature.blood;
    creature.state = "fed";
    creature.feedable = false;
    creature.model.visible = false;
    return blood;
  }

  companionDamage(companions: { x: number; z: number }[]): number[] {
    const damage = companions.map(() => 0);
    for (const creature of this.creatures) {
      if (creature.state !== "fight" || creature.attackCd > 0) continue;
      let best = -1;
      let bestDist = 1.8;
      companions.forEach((companion, index) => {
        const dist = Math.hypot(creature.x - companion.x, creature.z - companion.z);
        if (dist < bestDist) {
          best = index;
          bestDist = dist;
        }
      });
      if (best < 0) continue;
      damage[best] = (damage[best] ?? 0) + STATS[creature.kind].damage;
      creature.attackCd = 1.05;
    }
    return damage;
  }

  nearest(x: number, z: number): { kind: CreatureKind; dist: number } | null {
    let best: { kind: CreatureKind; dist: number } | null = null;
    for (const creature of this.creatures) {
      if (creature.state === "fed") continue;
      const dist = Math.hypot(creature.x - x, creature.z - z);
      if (!best || dist < best.dist) best = { kind: creature.kind, dist };
    }
    return best;
  }

  toggleCarry(player: PlayerPresence): boolean {
    if (this.carried) {
      this.throwCarried(player);
      return true;
    }
    let best: Creature | null = null;
    let bestDist = 2.4;
    for (const creature of this.creatures) {
      if (creature.state !== "down") continue;
      const dist = Math.hypot(creature.x - player.x, creature.z - player.z);
      if (dist < bestDist) {
        best = creature;
        bestDist = dist;
      }
    }
    if (!best) return false;
    this.carried = best;
    best.model.rotation.z = 0;
    return true;
  }

  private holdCarried(player: PlayerPresence): void {
    if (!this.carried) return;
    this.carried.x = player.x + Math.sin(player.facing) * 0.9;
    this.carried.z = player.z + Math.cos(player.facing) * 0.9;
    this.carried.model.position.set(this.carried.x, player.y + 1.1, this.carried.z);
  }

  private throwCarried(player: PlayerPresence): void {
    if (!this.carried) return;
    const body = this.carried;
    this.carried = null;
    this.thrown = {
      mesh: body.model,
      vx: Math.sin(player.facing) * 14,
      vz: Math.cos(player.facing) * 14,
      life: 0.55,
    };
    body.x = player.x;
    body.z = player.z;
    (body as Creature & { thrown?: boolean }).thrown = true;
    this.thrownMesh = body;
  }

  private thrownMesh: Creature | null = null;

  private updateThrow(dt: number, downed: CreatureKind[]): void {
    if (!this.thrown || !this.thrownMesh) return;
    this.thrown.life -= dt;
    this.thrownMesh.x += this.thrown.vx * dt;
    this.thrownMesh.z += this.thrown.vz * dt;
    const y = this.world.groundHeight(this.thrownMesh.x, this.thrownMesh.z);
    this.thrownMesh.model.position.set(this.thrownMesh.x, y + Math.max(0, this.thrown.life) * 1.4, this.thrownMesh.z);
    for (const creature of this.creatures) {
      if (creature === this.thrownMesh || creature.state === "fed" || creature.state === "down") continue;
      if (Math.hypot(creature.x - this.thrownMesh.x, creature.z - this.thrownMesh.z) < 1.5) {
        creature.health -= 18;
        creature.alert = 2;
        if (creature.health <= 0) {
          creature.health = 0;
          creature.state = "down";
          if (!this.downedSeen.has(creature.id)) {
            this.downedSeen.add(creature.id);
            downed.push(creature.kind);
          }
        }
      }
    }
    if (this.thrown.life <= 0) {
      this.thrownMesh.model.rotation.z = Math.PI / 2;
      this.thrown = null;
      this.thrownMesh = null;
    }
  }

  private paint(creature: Creature): void {
    creature.model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const material = child.material;
      if (!(material instanceof THREE.MeshStandardMaterial)) return;
      material.emissive.set(this.highlight && creature.state !== "fed" ? 0x6a2030 : 0x000000);
      material.emissiveIntensity = this.highlight ? 0.55 : 0;
    });
  }

  private feedCandidate(player: PlayerPresence): Creature | null {
    let best: Creature | null = null;
    let bestDist = 2.6;
    for (const creature of this.creatures) {
      if (!creature.feedable || creature.state === "fed") continue;
      const dist = Math.hypot(creature.x - player.x, creature.z - player.z);
      if (dist > bestDist) continue;
      const downed = creature.state === "down";
      const stalked =
        player.crouching &&
        creature.state !== "fight" &&
        creature.state !== "down" &&
        (creature.kind === "deer" || creature.kind === "boar" || creature.kind === "proto");
      if (!downed && !stalked) continue;
      best = creature;
      bestDist = dist;
    }
    return best;
  }

  private place(creature: Creature, dt: number): void {
    const y = this.world.groundHeight(creature.x, creature.z);
    creature.model.position.set(creature.x, y, creature.z);
    creature.model.rotation.y = creature.facing;
    if (creature.state !== "down" && creature.state !== "fed") {
      const bob = creature.state === "wander" ? 0.02 : 0.04;
      creature.model.position.y = y + Math.abs(Math.sin(performance.now() * 0.008 + creature.id)) * bob;
    }
    void dt;
  }
}

function drySpot(x: number, z: number): { x: number; z: number } {
  if (isLand(x, z)) return { x, z };
  for (let ring = 1; ring <= 8; ring += 1) {
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      const nx = x + Math.cos(angle) * ring * 3;
      const nz = z + Math.sin(angle) * ring * 3;
      if (isLand(nx, nz)) return { x: nx, z: nz };
    }
  }
  return { x, z };
}

function isLand(x: number, z: number): boolean {
  return !isWater(x, z) && terrainHeight(x, z) > WATER_LEVEL + 0.35 && terrainSlope(x, z) < 0.8;
}

function label(kind: CreatureKind): string {
  if (kind === "proto") return "proto-human";
  if (kind === "bear") return "cave bear";
  return kind;
}
