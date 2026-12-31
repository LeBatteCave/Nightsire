import * as THREE from "three";
import { terrainHeight, terrainSlope } from "../world/Height";
import type { World } from "../world/World";
import { createCreatureModel } from "../creatures/CreatureModels";
import type { PlayerPresence } from "../creatures/Wildlife";
import {
  CAMP_SITES,
  ERAS,
  mythFromAttitude,
  mythLabel,
  type EraDef,
  type Myth,
} from "../ages/Eras";

export type TribeRole = "elder" | "gatherer" | "hunter" | "watchman" | "shaman";

export interface TribeSave {
  id: string;
  fear: number;
  reverence: number;
  population: number;
  stage: number;
  age: number;
  myth: Myth;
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
  rite: string | null;
}

interface Member {
  role: TribeRole;
  x: number;
  z: number;
  facing: number;
  health: number;
  state: "routine" | "flee" | "hide" | "fight" | "worship" | "rite" | "down" | "fed" | "held";
  model: THREE.Group;
  spear: THREE.Mesh;
  torch: THREE.Mesh;
  cloth: THREE.Mesh;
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
  myth: Myth;
  riteTimer: number;
  members: Member[];
  camp: THREE.Group;
  offering: THREE.Mesh | null;
  offeringReady: boolean;
}

export function defaultTribes(): TribeSave[] {
  return CAMP_SITES.filter((camp) => camp.fromEra === 0).map((camp) => ({
    id: camp.id,
    fear: 18,
    reverence: 8,
    population: 6,
    stage: 0,
    age: 0,
    myth: "none" as Myth,
  }));
}

export class Tribes {
  readonly group = new THREE.Group();
  private tribes: Tribe[] = [];
  private feedTarget: Member | null = null;
  private feedTribe: Tribe | null = null;
  private feedTimer = 0;
  private held: { member: Member; tribe: Tribe } | null = null;
  private era: EraDef = ERAS[0]!;
  private eraIndex = 0;

  constructor(private readonly world: World) {
    this.group.name = "tribes";
    this.reset();
  }

  reset(saved?: TribeSave[], era: EraDef = ERAS[0]!, eraIndex = 0): void {
    this.clear();
    this.era = era;
    this.eraIndex = eraIndex;
    const records = saved && saved.length > 0 ? saved : defaultTribes();
    for (const camp of CAMP_SITES) {
      if (camp.fromEra > eraIndex) continue;
      const record = records.find((item) => item.id === camp.id) ?? {
        id: camp.id,
        fear: 16,
        reverence: 8,
        population: 6,
        stage: 0,
        age: 0,
        myth: "none" as Myth,
      };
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
      myth: tribe.myth,
    }));
  }

  summary(): { id: string; fear: number; reverence: number; population: number; stage: number; members: number; myth: Myth; name: string }[] {
    return this.tribes.map((tribe) => ({
      id: tribe.id,
      name: tribe.name,
      fear: Math.round(tribe.fear),
      reverence: Math.round(tribe.reverence),
      population: tribe.population,
      stage: tribe.stage,
      members: tribe.members.filter((member) => member.state !== "fed" && member.state !== "held").length,
      myth: tribe.myth,
    }));
  }

  hostileEngaged(x: number, z: number, radius = 12): boolean {
    for (const tribe of this.tribes) {
      for (const member of tribe.members) {
        if (member.state !== "fight") continue;
        if (Math.hypot(member.x - x, member.z - z) < radius) return true;
      }
    }
    return false;
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  applyEra(era: EraDef, eraIndex: number, saved?: TribeSave[]): void {
    this.era = era;
    this.eraIndex = eraIndex;
    for (const tribe of this.tribes) {
      tribe.myth = mythFromAttitude(tribe.fear, tribe.reverence);
      tribe.population = Math.min(era.populationCap, Math.max(tribe.population, 6));
      this.rebuildCamp(tribe);
      this.restyleMembers(tribe);
      this.syncMembers(tribe);
    }
    for (const camp of CAMP_SITES) {
      if (camp.fromEra > eraIndex) continue;
      if (this.tribes.some((tribe) => tribe.id === camp.id)) continue;
      const record = saved?.find((item) => item.id === camp.id);
      this.spawnTribe(camp, record ?? {
        id: camp.id,
        fear: 16,
        reverence: 10,
        population: 6,
        stage: 1,
        age: 0,
        myth: "spirit",
      });
    }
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
    let rite: string | null = null;

    for (const tribe of this.tribes) {
      tribe.age += dt;
      tribe.riteTimer = Math.max(0, tribe.riteTimer - dt);
      this.evolve(tribe);
      tribe.reverence = clamp(tribe.reverence + influence * 0.002 * dt);
      const offerAt = tribe.myth === "god" ? 42 : 55;
      if (tribe.reverence >= offerAt && tribe.offering && !tribe.offeringReady) {
        tribe.offering.visible = true;
        tribe.offeringReady = true;
      }
      const grown = 6 + Math.floor(tribe.age / 50);
      if (tribe.reverence > tribe.fear && tribe.population < Math.min(this.era.populationCap, grown)) {
        tribe.population += 1;
        this.syncMembers(tribe);
      }
      const distCamp = Math.hypot(tribe.x - player.x, tribe.z - player.z);
      if (distCamp < 16) {
        const myth = mythLabel(tribe.myth);
        panel = `${tribe.name} · People ${tribe.population} · Fear ${Math.round(tribe.fear)} · Reverence ${Math.round(tribe.reverence)} · ${this.era.name}${myth ? ` · ${myth}` : ""}`;
      }
      if (tribe.offering && tribe.offeringReady && distCamp < 3.2) {
        tribe.offering.visible = false;
        tribe.offeringReady = false;
        offeringBlood += 12;
        tribe.reverence = clamp(tribe.reverence + 2);
      }
      const riteNow = this.maybeRite(tribe, player, distCamp);
      if (riteNow) {
        rite = riteNow.text;
        playerDamage += riteNow.damage;
      }
      for (const member of tribe.members) {
        if (member.state === "fed" || member.state === "held") continue;
        playerDamage += this.think(member, tribe, dt, player, night);
        this.place(member, night);
      }
      const target = this.feedCandidate(tribe, player);
      if (target && !feedPrompt) feedPrompt = "Press R to feed on the proto-human";
      if (feed && target) {
        this.feedTarget = target;
        this.feedTribe = tribe;
        this.feedTimer = 1.35;
        return emptyResult({ playerDamage, hit, panel, offeringBlood, feeding: true, feedPrompt: "Feeding…", rite });
      }
    }

    return { playerDamage, feedPrompt, feeding: false, fedBlood: 0, fedMember: false, hit, panel, offeringBlood, turnOffer: false, rite };
  }

  private maybeRite(tribe: Tribe, player: PlayerPresence, distCamp: number): { text: string; damage: number } | null {
    if (!this.era.shamans || tribe.riteTimer > 0 || distCamp > 14) return null;
    const shaman = tribe.members.find((member) => member.role === "shaman" && member.state !== "fed" && member.state !== "held");
    if (!shaman) return null;
    tribe.riteTimer = 14;
    shaman.state = "rite";
    const against = tribe.myth === "demon" || (tribe.myth !== "god" && tribe.fear > tribe.reverence);
    if (against) {
      tribe.fear = clamp(tribe.fear + 3);
      const close = Math.hypot(shaman.x - player.x, shaman.z - player.z) < 8;
      return { text: `${tribe.name} shaman wards the camp against you.`, damage: close && !player.dodging ? 4 : 0 };
    }
    tribe.reverence = clamp(tribe.reverence + 3);
    return { text: `${tribe.name} shaman sings for the night god.`, damage: 0 };
  }

  private think(member: Member, tribe: Tribe, dt: number, player: PlayerPresence, night: boolean): number {
    if (member.health <= 0) {
      member.state = "down";
      member.model.rotation.z = Math.PI / 2;
      return 0;
    }
    member.model.rotation.z = 0;
    const dist = Math.hypot(member.x - player.x, member.z - player.z);
    const sees = dist < (player.crouching ? 5 : this.era.watchmen ? 14 : 12);
    const worshipAt = tribe.myth === "god" ? 42 : 55;
    const fightAt = tribe.myth === "demon" ? 48 : 62;
    if (member.state === "rite" && tribe.riteTimer > 10) {
      member.model.rotation.x = 0.2;
    } else if (sees && dist < 18) {
      if (tribe.reverence >= worshipAt && tribe.fear < 65) member.state = "worship";
      else if (tribe.fear >= fightAt && dist < 7) member.state = "fight";
      else if (tribe.fear >= 40) member.state = member.role === "elder" || member.role === "shaman" ? "hide" : "flee";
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
    } else if (member.state !== "rite") {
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
    } else if (member.state === "rite") {
      tx = tribe.x;
      tz = tribe.z;
      speed = 1.1;
    } else if (member.state === "routine") {
      if (night && member.role === "watchman") {
        const angle = tribe.age * 0.35 + tribe.members.indexOf(member);
        tx = tribe.x + Math.cos(angle) * 5.2;
        tz = tribe.z + Math.sin(angle) * 5.2;
        speed = 1.8;
      } else if (night) {
        const slot = tribe.members.indexOf(member);
        tx = tribe.x + Math.cos(slot) * 1.6;
        tz = tribe.z + Math.sin(slot) * 1.6;
      } else if (member.role === "hunter" || member.role === "watchman") {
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
      if (terrainSlope(nx, nz) < 0.95) {
        const moved = this.world.resolveMove(nx, nz, 0.35);
        const resolved = this.world.blockOutsiders(moved.x, moved.z, 0.35);
        member.x = resolved.x;
        member.z = resolved.z;
        member.facing = Math.atan2(dx, dz);
      }
    }

    const armed = member.role === "hunter" || member.role === "watchman" || member.state === "fight" || tribe.stage >= 1 || this.era.tool !== "stone";
    member.spear.visible = armed;
    if (member.state === "fight" && dist < 1.8 && !player.dodging) {
      const bonus = this.era.tool === "fine" ? 10 : this.era.tool === "spear" || tribe.stage >= 1 ? 8 : 6;
      return member.role === "watchman" ? bonus + 1 : bonus;
    }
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
    if (next === tribe.stage) return;
    tribe.stage = next;
    if (tribe.reverence >= tribe.fear) tribe.population = Math.min(this.era.populationCap, tribe.population + 1);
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
      myth: record.myth ?? "none",
      riteTimer: 4,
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
    const shelters = 2 + tribe.stage + (this.era.shelters === "village" ? 2 : this.era.shelters === "huts" ? 1 : 0);
    for (let i = 0; i < shelters; i += 1) {
      const hut = this.era.shelters !== "tents";
      const shelter = hut
        ? new THREE.Mesh(
            new THREE.BoxGeometry(1.5, 1.15, 1.5),
            new THREE.MeshStandardMaterial({ color: this.era.shelters === "village" ? 0x7a5a3c : 0x6a4a32, roughness: 0.88 }),
          )
        : new THREE.Mesh(
            new THREE.ConeGeometry(1.05, 1.4 + tribe.stage * 0.15, 6),
            new THREE.MeshStandardMaterial({ color: 0x6a4a32, roughness: 0.9 }),
          );
      const angle = (i / shelters) * Math.PI * 2;
      const radius = this.era.shelters === "village" ? 4.1 : 3.1;
      shelter.position.set(Math.cos(angle) * radius, hut ? 0.58 : 0.75, Math.sin(angle) * radius);
      shelter.castShadow = true;
      tribe.camp.add(shelter);
    }
    if (tribe.stage >= 2 || this.eraIndex >= 1) {
      const totem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.16, 2.2, 6),
        new THREE.MeshStandardMaterial({ color: 0x4a3424 }),
      );
      totem.position.set(0, 1.1, -2.2);
      tribe.camp.add(totem);
    }
    if (this.era.palisade) {
      for (let i = 0; i < 14; i += 1) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.1, 1.5, 5),
          new THREE.MeshStandardMaterial({ color: 0x5a4030 }),
        );
        const angle = (i / 14) * Math.PI * 2;
        post.position.set(Math.cos(angle) * 6.2, 0.75, Math.sin(angle) * 6.2);
        tribe.camp.add(post);
      }
    }
    if (this.era.torches) {
      for (let i = 0; i < 3; i += 1) {
        const torch = new THREE.Mesh(
          new THREE.ConeGeometry(0.08, 0.28, 5),
          new THREE.MeshStandardMaterial({ color: 0xff8a3a, emissive: 0xff6a22, emissiveIntensity: 1.2 }),
        );
        const angle = (i / 3) * Math.PI * 2 + 0.4;
        torch.position.set(Math.cos(angle) * 2.2, 0.7, Math.sin(angle) * 2.2);
        tribe.camp.add(torch);
      }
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
      const index = tribe.members.length;
      const role = roleFor(index, this.era);
      this.addMember(tribe, role);
    }
  }

  private restyleMembers(tribe: Tribe): void {
    tribe.members.forEach((member, index) => {
      member.role = roleFor(index, this.era);
      this.dress(member);
    });
  }

  private addMember(tribe: Tribe, role: TribeRole): void {
    const model = createCreatureModel("proto");
    const spear = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.9, 5),
      new THREE.MeshStandardMaterial({ color: 0x6b5340 }),
    );
    spear.position.set(0.28, 0.9, 0.1);
    const torch = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.22, 5),
      new THREE.MeshStandardMaterial({ color: 0xff8a3a, emissive: 0xff6a22, emissiveIntensity: 1.1 }),
    );
    torch.position.set(-0.28, 1.05, 0.12);
    torch.visible = false;
    const cloth = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.28, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x6a5340, roughness: 0.9 }),
    );
    cloth.position.set(0, 0.82, 0);
    cloth.visible = false;
    model.add(spear, torch, cloth);
    this.group.add(model);
    const member: Member = {
      role,
      x: tribe.x + tribe.members.length * 0.4,
      z: tribe.z,
      facing: 0,
      health: role === "elder" || role === "shaman" ? 40 : 32,
      state: "routine",
      model,
      spear,
      torch,
      cloth,
    };
    this.dress(member);
    tribe.members.push(member);
  }

  private dress(member: Member): void {
    const length = this.era.tool === "fine" ? 1.55 : this.era.tool === "spear" ? 1.3 : 0.9;
    member.spear.scale.y = length / 0.9;
    const spearMat = member.spear.material;
    if (spearMat instanceof THREE.MeshStandardMaterial) {
      spearMat.color.set(this.era.tool === "stone" ? 0x6b5340 : 0xcfc6b0);
    }
    member.cloth.visible = this.era.clothing;
    if (member.role === "shaman") {
      member.cloth.visible = true;
      const clothMat = member.cloth.material;
      if (clothMat instanceof THREE.MeshStandardMaterial) clothMat.color.set(0x3d2a48);
    }
  }

  private place(member: Member, night = false): void {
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
    member.torch.visible = this.era.torches && night && (member.role === "watchman" || member.role === "hunter");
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

function roleFor(index: number, era: EraDef): TribeRole {
  if (index === 0) return era.shamans ? "shaman" : "elder";
  if (era.watchmen && index === 1) return "watchman";
  return index % 2 === 0 ? "hunter" : "gatherer";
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
    rite: null,
    ...partial,
  };
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function drySpot(x: number, z: number): { x: number; z: number } {
  if (terrainHeight(x, z) > 0.2 && terrainSlope(x, z) < 0.85) return { x, z };
  for (let ring = 1; ring <= 8; ring += 1) {
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      const nx = x + Math.cos(angle) * ring * 3;
      const nz = z + Math.sin(angle) * ring * 3;
      if (terrainHeight(nx, nz) > 0.2) return { x: nx, z: nz };
    }
  }
  return { x, z };
}
