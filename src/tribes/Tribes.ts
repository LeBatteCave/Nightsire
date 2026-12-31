import * as THREE from "three";
import { isWater, terrainHeight, terrainSlope, WATER_LEVEL } from "../world/Height";
import type { World } from "../world/World";
import { createCreatureModel } from "../creatures/CreatureModels";
import type { PlayerPresence } from "../creatures/Wildlife";

export type TribeRole = "elder" | "gatherer" | "hunter";

export interface TribeSave {
  id: string;
  fear: number;
  reverence: number;
  population: number;
  stage: number;
  age: number;
}

export interface TribeResult {
  playerDamage: number;
  feedPrompt: string | null;
  feeding: boolean;
  fedBlood: number;
  fedMember: boolean;
  hit: boolean;
  panel: string | null;
  offeringBlood: number;
  turnOffer: boolean;
}

interface Member {
  role: TribeRole;
  x: number;
  z: number;
  facing: number;
  health: number;
  state: "routine" | "flee" | "hide" | "fight" | "worship" | "down" | "fed" | "held";
  model: THREE.Group;
  spear: THREE.Mesh;
}

interface Tribe {
  id: string;
  name: string;
  x: number;
  z: number;
  fear: number;
  reverence: number;
  population: number;
  stage: number;
  age: number;
  members: Member[];
  camp: THREE.Group;
  offering: THREE.Mesh | null;
  offeringReady: boolean;
}

const CAMPS = [
  { id: "river", name: "River camp", x: 35, z: -33 },
  { id: "west", name: "West camp", x: -72, z: 36 },
  { id: "east", name: "East camp", x: 84, z: -48 },
];

export function defaultTribes(): TribeSave[] {
  return CAMPS.map((camp) => ({
    id: camp.id,
    fear: 18,
    reverence: 8,
    population: 6,
    stage: 0,
    age: 0,
  }));
}

export class Tribes {
  readonly group = new THREE.Group();
  private tribes: Tribe[] = [];
  private feedTarget: Member | null = null;
  private feedTribe: Tribe | null = null;
  private feedTimer = 0;
  private held: { member: Member; tribe: Tribe } | null = null;

  constructor(private readonly world: World) {
    this.group.name = "tribes";
    this.reset();
  }

  reset(saved?: TribeSave[]): void {
    this.clear();
    const records = saved && saved.length > 0 ? saved : defaultTribes();
    for (const camp of CAMPS) {
      const record = records.find((item) => item.id === camp.id) ?? defaultTribes().find((item) => item.id === camp.id)!;
      this.spawnTribe(camp, record);
    }
  }

  toSave(): TribeSave[] {
    return this.tribes.map((tribe) => ({
      id: tribe.id,
      fear: tribe.fear,
      reverence: tribe.reverence,
      population: tribe.population,
      stage: tribe.stage,
      age: tribe.age,
    }));
  }

  summary(): { id: string; fear: number; reverence: number; population: number; stage: number; members: number }[] {
    return this.tribes.map((tribe) => ({
      id: tribe.id,
      fear: Math.round(tribe.fear),
      reverence: Math.round(tribe.reverence),
      population: tribe.population,
      stage: tribe.stage,
      members: tribe.members.filter((member) => member.state !== "fed" && member.state !== "held").length,
    }));
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  nearestLiving(x: number, z: number): { x: number; z: number } | null {
    let best: { x: number; z: number } | null = null;
    let bestDist = Infinity;
    for (const tribe of this.tribes) {
      for (const member of tribe.members) {
        if (member.state === "fed" || member.state === "held") continue;
        const dist = Math.hypot(member.x - x, member.z - z);
        if (dist < bestDist) {
          best = { x: member.x, z: member.z };
          bestDist = dist;
        }
      }
    }
    return best;
  }

  noteBeastKilled(x: number, z: number): void {
    for (const tribe of this.tribes) {
      if (Math.hypot(tribe.x - x, tribe.z - z) < 28) {
        tribe.reverence = clamp(tribe.reverence + 8);
        tribe.fear = clamp(tribe.fear - 3);
      }
    }
  }

  notePowerSeen(x: number, z: number, influence: number): void {
    for (const tribe of this.tribes) {
      if (Math.hypot(tribe.x - x, tribe.z - z) < 22) {
        tribe.reverence = clamp(tribe.reverence + 6 + influence * 0.05);
        tribe.fear = clamp(tribe.fear + 4);
      }
    }
  }

  holdingTurn(): boolean {
    return this.held !== null;
  }

  drainHeld(): number {
    if (!this.held) return 0;
    const { member, tribe } = this.held;
    member.state = "fed";
    member.model.visible = false;
    tribe.population = Math.max(1, tribe.population - 1);
    tribe.fear = clamp(tribe.fear + 16);
    tribe.reverence = clamp(tribe.reverence + 4);
    this.held = null;
    return 22;
  }

  takeHeld(): { tribeId: string; x: number; z: number } | null {
    if (!this.held) return null;
    const { member, tribe } = this.held;
    member.state = "fed";
    member.model.visible = false;
    tribe.population = Math.max(1, tribe.population - 1);
    tribe.fear = clamp(tribe.fear + 14);
    tribe.reverence = clamp(tribe.reverence + 12);
    const taken = { tribeId: tribe.id, x: member.x, z: member.z };
    this.held = null;
    return taken;
  }

  noteCompanionSeen(x: number, z: number): void {
    for (const tribe of this.tribes) {
      if (Math.hypot(tribe.x - x, tribe.z - z) < 18) {
        tribe.fear = clamp(tribe.fear + 0.4);
        tribe.reverence = clamp(tribe.reverence + 0.15);
      }
    }
  }

  update(
    dt: number,
    player: PlayerPresence,
    night: boolean,
    influence: number,
    attack: boolean,
    feed: boolean,
    canTurn = false,
  ): TribeResult {
    if (this.held) {
      this.place(this.held.member);
      return emptyResult({ turnOffer: true, feedPrompt: "Turn them, or drain them." });
    }
    if (this.feedTarget && this.feedTribe) {
      this.feedTimer -= dt;
      if (this.feedTimer <= 0) {
        if (canTurn) {
          this.feedTarget.state = "held";
          this.feedTarget.health = 1;
          this.feedTarget.model.rotation.z = Math.PI / 2;
          this.held = { member: this.feedTarget, tribe: this.feedTribe };
          this.feedTarget = null;
          this.feedTribe = null;
          return emptyResult({ feeding: false, fedBlood: 22, fedMember: true, turnOffer: true, feedPrompt: "Turn them, or drain them." });
        }
        this.feedTarget.state = "fed";
        this.feedTarget.model.visible = false;
        this.feedTribe.population = Math.max(1, this.feedTribe.population - 1);
        this.feedTribe.fear = clamp(this.feedTribe.fear + 16);
        this.feedTribe.reverence = clamp(this.feedTribe.reverence + 4);
        this.feedTarget = null;
        this.feedTribe = null;
        return emptyResult({ feeding: false, fedBlood: 44, fedMember: true, feedPrompt: null });
      }
      return emptyResult({ feeding: true, feedPrompt: "Feeding…" });
    }

    let playerDamage = 0;
    let hit = false;
    if (attack) hit = this.claw(player);

    let panel: string | null = null;
    let offeringBlood = 0;
    let feedPrompt: string | null = null;

    for (const tribe of this.tribes) {
      tribe.age += dt;
      this.evolve(tribe);
      tribe.reverence = clamp(tribe.reverence + influence * 0.002 * dt);
      if (tribe.reverence >= 55 && tribe.offering && !tribe.offeringReady) {
        tribe.offering.visible = true;
        tribe.offeringReady = true;
      }
      const grown = 6 + Math.floor(tribe.age / 50);
      if (tribe.reverence > tribe.fear && tribe.population < Math.min(9, grown)) {
        tribe.population += 1;
        this.syncMembers(tribe);
      }
      const distCamp = Math.hypot(tribe.x - player.x, tribe.z - player.z);
      if (distCamp < 16) {
        panel = `${tribe.name} · People ${tribe.population} · Fear ${Math.round(tribe.fear)} · Reverence ${Math.round(tribe.reverence)} · ${stageName(tribe.stage)}`;
      }
      if (tribe.offering && tribe.offeringReady && distCamp < 3.2) {
        tribe.offering.visible = false;
        tribe.offeringReady = false;
        offeringBlood += 12;
        tribe.reverence = clamp(tribe.reverence + 2);
      }
      for (const member of tribe.members) {
        if (member.state === "fed" || member.state === "held") continue;
        playerDamage += this.think(member, tribe, dt, player, night);
        this.place(member);
      }
      const target = this.feedCandidate(tribe, player);
      if (target && !feedPrompt) feedPrompt = "Press R to feed on the proto-human";
      if (feed && target) {
        this.feedTarget = target;
        this.feedTribe = tribe;
        this.feedTimer = 1.35;
        return emptyResult({ playerDamage, hit, panel, offeringBlood, feeding: true, feedPrompt: "Feeding…" });
      }
    }

    return { playerDamage, feedPrompt, feeding: false, fedBlood: 0, fedMember: false, hit, panel, offeringBlood, turnOffer: false };
  }

  private think(member: Member, tribe: Tribe, dt: number, player: PlayerPresence, night: boolean): number {
    if (member.health <= 0) {
      member.state = "down";
      member.model.rotation.z = Math.PI / 2;
      return 0;
    }
    member.model.rotation.z = 0;
    const dist = Math.hypot(member.x - player.x, member.z - player.z);
    const sees = dist < (player.crouching ? 5 : 12);
    if (sees && dist < 18) {
      if (tribe.reverence >= 55 && tribe.fear < 65) member.state = "worship";
      else if (tribe.fear >= 62 && dist < 7) member.state = "fight";
      else if (tribe.fear >= 40) member.state = member.role === "elder" ? "hide" : "flee";
    } else if (member.state !== "down") {
      member.state = "routine";
    }

    let tx = tribe.x;
    let tz = tribe.z;
    let speed = 1.3;
    if (member.state === "worship") {
      tx = player.x;
      tz = player.z;
      speed = dist > 2.4 ? 1.6 : 0;
      member.model.rotation.x = 0.45;
    } else {
      member.model.rotation.x = 0;
    }
    if (member.state === "flee") {
      tx = member.x + (member.x - player.x);
      tz = member.z + (member.z - player.z);
      speed = 4.2;
    } else if (member.state === "hide") {
      tx = tribe.x - 2.2;
      tz = tribe.z + 1.6;
      speed = 2.4;
    } else if (member.state === "fight") {
      tx = player.x;
      tz = player.z;
      speed = dist > 1.6 ? 3.4 : 0;
    } else if (member.state === "routine") {
      if (night) {
        const slot = tribe.members.indexOf(member);
        tx = tribe.x + Math.cos(slot) * 1.6;
        tz = tribe.z + Math.sin(slot) * 1.6;
      } else if (member.role === "hunter") {
        tx = tribe.x + Math.sin(tribe.age * 0.15 + member.x) * 10;
        tz = tribe.z + Math.cos(tribe.age * 0.12) * 10;
        speed = 2.1;
      } else if (member.role === "gatherer") {
        tx = tribe.x + Math.sin(tribe.age * 0.2 + member.z) * 5;
        tz = tribe.z + Math.cos(tribe.age * 0.18) * 5;
      }
    }

    const dx = tx - member.x;
    const dz = tz - member.z;
    const len = Math.hypot(dx, dz);
    if (len > 0.15 && speed > 0) {
      const nx = member.x + (dx / len) * speed * dt;
      const nz = member.z + (dz / len) * speed * dt;
      if (!isWater(nx, nz) && terrainSlope(nx, nz) < 0.9) {
        const resolved = this.world.resolveMove(nx, nz, 0.35);
        member.x = resolved.x;
        member.z = resolved.z;
        member.facing = Math.atan2(dx, dz);
      }
    }

    member.spear.visible = member.role === "hunter" || member.state === "fight" || tribe.stage >= 1;
    if (member.state === "fight" && dist < 1.8 && !player.dodging) return tribe.stage >= 1 ? 8 : 6;
    return 0;
  }

  private claw(player: PlayerPresence): boolean {
    let hit = false;
    for (const tribe of this.tribes) {
      for (const member of tribe.members) {
        if (member.state === "fed" || member.state === "down" || member.state === "held") continue;
        const dist = Math.hypot(member.x - player.x, member.z - player.z);
        if (dist > 2.3) continue;
        member.health -= 22;
        tribe.fear = clamp(tribe.fear + 10);
        hit = true;
        if (member.health <= 0) {
          member.health = 0;
          member.state = "down";
          tribe.population = Math.max(1, tribe.population - 1);
        }
      }
    }
    return hit;
  }

  private feedCandidate(tribe: Tribe, player: PlayerPresence): Member | null {
    for (const member of tribe.members) {
      if (member.state === "fed" || member.state === "held") continue;
      const dist = Math.hypot(member.x - player.x, member.z - player.z);
      if (dist > 2.5) continue;
      if (member.state === "down") return member;
      if (player.crouching && member.state !== "fight") return member;
    }
    return null;
  }

  private evolve(tribe: Tribe): void {
    const next = tribe.age > 90 ? 2 : tribe.age > 40 ? 1 : 0;
    if (tribe.reverence > 50 && tribe.fear < 45 && tribe.population < 9 && tribe.age > 20) {
      tribe.population += 0; // growth is applied on stage change below
    }
    if (next === tribe.stage) return;
    tribe.stage = next;
    if (tribe.reverence >= tribe.fear) tribe.population = Math.min(9, tribe.population + 1);
    else tribe.population = Math.max(2, tribe.population - 1);
    this.rebuildCamp(tribe);
    this.syncMembers(tribe);
  }

  private spawnTribe(camp: { id: string; name: string; x: number; z: number }, record: TribeSave): void {
    const spot = drySpot(camp.x, camp.z);
    const tribe: Tribe = {
      id: camp.id,
      name: camp.name,
      x: spot.x,
      z: spot.z,
      fear: record.fear,
      reverence: record.reverence,
      population: record.population,
      stage: record.stage,
      age: record.age,
      members: [],
      camp: new THREE.Group(),
      offering: null,
      offeringReady: false,
    };
    this.rebuildCamp(tribe);
    this.syncMembers(tribe);
    this.tribes.push(tribe);
  }

  private rebuildCamp(tribe: Tribe): void {
    this.group.remove(tribe.camp);
    tribe.camp = new THREE.Group();
    const y = terrainHeight(tribe.x, tribe.z);
    tribe.camp.position.set(tribe.x, y, tribe.z);
    const fire = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.55, 6),
      new THREE.MeshStandardMaterial({ color: 0xff7a32, emissive: 0xff5a18, emissiveIntensity: 1.5 }),
    );
    fire.position.y = 0.3;
    tribe.camp.add(fire);
    const light = new THREE.PointLight(0xff8a3a, 1.2, 11, 1.6);
    light.position.y = 0.9;
    tribe.camp.add(light);
    const shelters = 2 + tribe.stage;
    for (let i = 0; i < shelters; i += 1) {
      const tent = new THREE.Mesh(
        new THREE.ConeGeometry(1.05, 1.4 + tribe.stage * 0.15, 6),
        new THREE.MeshStandardMaterial({ color: 0x6a4a32, roughness: 0.9 }),
      );
      const angle = (i / shelters) * Math.PI * 2;
      tent.position.set(Math.cos(angle) * 3.1, 0.75, Math.sin(angle) * 3.1);
      tent.castShadow = true;
      tribe.camp.add(tent);
    }
    if (tribe.stage >= 2) {
      const totem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.16, 2.2, 6),
        new THREE.MeshStandardMaterial({ color: 0x4a3424 }),
      );
      totem.position.set(0, 1.1, -2.2);
      tribe.camp.add(totem);
    }
    const offering = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0x8a1d2a, emissive: 0x4a1018, emissiveIntensity: 0.4 }),
    );
    offering.position.set(1.1, 0.2, 0.4);
    offering.visible = false;
    tribe.camp.add(offering);
    tribe.offering = offering;
    this.group.add(tribe.camp);
  }

  private syncMembers(tribe: Tribe): void {
    while (tribe.members.length < tribe.population) {
      const role: TribeRole = tribe.members.length === 0 ? "elder" : tribe.members.length % 2 === 0 ? "hunter" : "gatherer";
      const model = createCreatureModel("proto");
      const spear = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, tribe.stage >= 1 ? 1.3 : 0.9, 5),
        new THREE.MeshStandardMaterial({ color: tribe.stage >= 1 ? 0xcfc6b0 : 0x6b5340 }),
      );
      spear.position.set(0.28, 0.9, 0.1);
      model.add(spear);
      this.group.add(model);
      tribe.members.push({
        role,
        x: tribe.x + tribe.members.length * 0.4,
        z: tribe.z,
        facing: 0,
        health: role === "elder" ? 40 : 32,
        state: "routine",
        model,
        spear,
      });
    }
  }

  private place(member: Member): void {
    if (member.state === "fed") return;
    if (member.state === "held") {
      const y = this.world.groundHeight(member.x, member.z);
      member.model.position.set(member.x, y, member.z);
      member.model.rotation.z = Math.PI / 2;
      return;
    }
    const y = this.world.groundHeight(member.x, member.z);
    member.model.position.set(member.x, y, member.z);
    member.model.rotation.y = member.facing;
  }

  private clear(): void {
    for (const tribe of this.tribes) {
      this.group.remove(tribe.camp);
      for (const member of tribe.members) this.group.remove(member.model);
    }
    this.tribes = [];
    this.feedTarget = null;
    this.feedTribe = null;
    this.held = null;
  }
}

function emptyResult(partial: Partial<TribeResult>): TribeResult {
  return {
    playerDamage: 0,
    feedPrompt: null,
    feeding: false,
    fedBlood: 0,
    fedMember: false,
    hit: false,
    panel: null,
    offeringBlood: 0,
    turnOffer: false,
    ...partial,
  };
}

function stageName(stage: number): string {
  if (stage >= 2) return "Totem raised";
  if (stage === 1) return "Stone tools";
  return "First shelters";
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function drySpot(x: number, z: number): { x: number; z: number } {
  if (!isWater(x, z) && terrainHeight(x, z) > WATER_LEVEL + 0.35 && terrainSlope(x, z) < 0.85) return { x, z };
  for (let ring = 1; ring <= 8; ring += 1) {
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      const nx = x + Math.cos(angle) * ring * 3;
      const nz = z + Math.sin(angle) * ring * 3;
      if (!isWater(nx, nz) && terrainHeight(nx, nz) > WATER_LEVEL + 0.35) return { x: nx, z: nz };
    }
  }
  return { x, z };
}

