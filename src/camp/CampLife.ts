import * as THREE from "three";
import { tentCount } from "../ages/Eras";
import { insideBubble } from "../origin/CrystalSite";
import { terrainHeight, isWater } from "../world/Height";

export type ItemId =
  | "branch"
  | "tinder"
  | "cord"
  | "flake"
  | "flint"
  | "hide"
  | "bone"
  | "sinew"
  | "axe"
  | "needle"
  | "pot"
  | "pelt"
  | "stone"
  | "torch"
  | "firepit"
  | "leanto"
  | "hidetent"
  | "sleepfur"
  | "fence";

export const ITEM_NAMES: Record<ItemId, string> = {
  branch: "Branch",
  tinder: "Tinder",
  cord: "Plant-fiber cord",
  flake: "Sharp stone flake",
  flint: "Flint",
  hide: "Hide scrap",
  bone: "Bone",
  sinew: "Sinew",
  axe: "Stone hand axe",
  needle: "Bone needle",
  pot: "Clay pot",
  pelt: "Full fur pelt",
  stone: "Stone",
  torch: "Torch",
  firepit: "Fire pit",
  leanto: "Lean-to",
  hidetent: "Hide tent",
  sleepfur: "Sleeping fur",
  fence: "Stake fence",
};

export interface Recipe {
  id: ItemId;
  needs: Partial<Record<ItemId, number>>;
  tool?: ItemId;
}

export const RECIPES: Recipe[] = [
  { id: "torch", needs: { branch: 1, tinder: 1 } },
  { id: "firepit", needs: { stone: 3, flint: 1 } },
  { id: "leanto", needs: { branch: 4, cord: 1 } },
  { id: "hidetent", needs: { branch: 4, hide: 2, sinew: 1 }, tool: "needle" },
  { id: "sleepfur", needs: { pelt: 1 } },
  { id: "fence", needs: { branch: 5 }, tool: "axe" },
];

export interface CampSave {
  inventory: Partial<Record<ItemId, number>>;
  looted: string[];
  picked: string[];
  built: { id: ItemId; x: number; z: number }[];
  destroyed: string[];
  drops: { id: string; item: ItemId; x: number; z: number }[];
}

interface Tent {
  id: string;
  campId: string;
  index: number;
  x: number;
  z: number;
  loot: ItemId[];
  hits: number;
  destroyed: boolean;
}

interface Drop {
  id: string;
  item: ItemId;
  x: number;
  z: number;
  mesh: THREE.Mesh;
}

interface Stone {
  id: string;
  x: number;
  z: number;
  mesh: THREE.Mesh;
}

const COMMON: ItemId[] = ["branch", "tinder", "cord", "flake"];
const UNCOMMON: ItemId[] = ["flint", "hide", "bone", "sinew"];
const RARE: ItemId[] = ["axe", "needle", "pot", "pelt"];

function seeded(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0) / 4294967296;
}

function rollLoot(id: string): ItemId[] {
  const empty = seeded(id) < 0.22;
  if (empty) return [];
  const count = seeded(id + "n") < 0.55 ? 1 : 2;
  const loot: ItemId[] = [];
  for (let i = 0; i < count; i += 1) {
    const roll = seeded(id + i);
    const pool = roll > 0.92 ? RARE : roll > 0.68 ? UNCOMMON : COMMON;
    loot.push(pool[Math.floor(seeded(id + "p" + i) * pool.length)]!);
  }
  return loot;
}

export class CampLife {
  readonly group = new THREE.Group();
  inventory: Partial<Record<ItemId, number>> = {};
  private tents: Tent[] = [];
  private stones: Stone[] = [];
  private drops: Drop[] = [];
  private looted = new Set<string>();
  private picked = new Set<string>();
  private destroyed = new Set<string>();
  private built: { id: ItemId; x: number; z: number }[] = [];
  prompt = "";

  constructor() {
    this.group.name = "camp-life";
  }

  reset(camps: { id: string; x: number; z: number; population: number; shelterRadius?: number }[], saved?: CampSave): void {
    this.clear();
    this.inventory = { ...(saved?.inventory ?? {}) };
    this.looted = new Set(saved?.looted ?? []);
    this.picked = new Set(saved?.picked ?? []);
    this.destroyed = new Set(saved?.destroyed ?? []);
    this.built = [...(saved?.built ?? [])];
    for (const camp of camps) {
      const tents = tentCount(camp.population);
      const radius = camp.shelterRadius ?? 3.1;
      for (let i = 0; i < tents; i += 1) {
        const angle = (i / tents) * Math.PI * 2;
        const x = camp.x + Math.cos(angle) * radius;
        const z = camp.z + Math.sin(angle) * radius;
        const id = `${camp.id}:${i}`;
        this.tents.push({
          id,
          campId: camp.id,
          index: i,
          x,
          z,
          loot: this.looted.has(id) || this.destroyed.has(id) ? [] : rollLoot(id),
          hits: 0,
          destroyed: this.destroyed.has(id),
        });
      }
    }
    this.spawnStones();
    for (const drop of saved?.drops ?? []) this.placeDrop(drop.id, drop.item, drop.x, drop.z);
    for (const item of this.built) this.placeBuilt(item.id, item.x, item.z);
  }

  toSave(): CampSave {
    return {
      inventory: { ...this.inventory },
      looted: [...this.looted],
      picked: [...this.picked],
      built: this.built.map((item) => ({ ...item })),
      destroyed: [...this.destroyed],
      drops: this.drops.map((drop) => ({ id: drop.id, item: drop.item, x: drop.x, z: drop.z })),
    };
  }

  destroyedTents(): { campId: string; index: number }[] {
    return this.tents.filter((tent) => tent.destroyed).map((tent) => ({ campId: tent.campId, index: tent.index }));
  }

  tentSummary(): { id: string; x: number; z: number; hits: number; destroyed: boolean; loot: number }[] {
    return this.tents.map((tent) => ({ id: tent.id, x: tent.x, z: tent.z, hits: tent.hits, destroyed: tent.destroyed, loot: tent.loot.length }));
  }

  count(id: ItemId): number {
    return this.inventory[id] ?? 0;
  }

  add(id: ItemId, amount = 1): void {
    this.inventory[id] = this.count(id) + amount;
  }

  nearFire(x: number, z: number): boolean {
    return this.built.some((item) => item.id === "firepit" && Math.hypot(item.x - x, item.z - z) < 4.5);
  }

  hasTorch(): boolean {
    return this.count("torch") > 0;
  }

  interact(x: number, z: number): string {
    for (const stone of this.stones) {
      if (this.picked.has(stone.id)) continue;
      if (Math.hypot(stone.x - x, stone.z - z) < 1.8) {
        this.picked.add(stone.id);
        stone.mesh.visible = false;
        this.add("stone");
        return "Picked up a stone.";
      }
    }
    for (const drop of this.drops) {
      if (this.picked.has(drop.id)) continue;
      if (Math.hypot(drop.x - x, drop.z - z) < 1.8) {
        this.picked.add(drop.id);
        drop.mesh.visible = false;
        this.add(drop.item);
        return `Picked up ${ITEM_NAMES[drop.item].toLowerCase()}.`;
      }
    }
    for (const tent of this.tents) {
      if (tent.destroyed) continue;
      if (Math.hypot(tent.x - x, tent.z - z) > 2.2) continue;
      if (this.looted.has(tent.id) || tent.loot.length === 0) {
        this.looted.add(tent.id);
        return "The tent is empty.";
      }
      for (const item of tent.loot) this.add(item);
      const names = tent.loot.map((item) => ITEM_NAMES[item]).join(", ");
      tent.loot = [];
      this.looted.add(tent.id);
      return `Took ${names}.`;
    }
    return "";
  }

  /** Claw a nearby tent. Four hits break it and spill whatever it still holds. */
  strike(x: number, z: number): { hit: boolean; destroyed: boolean; campId: string; message: string } {
    let best: Tent | null = null;
    let bestDist = 2.6;
    for (const tent of this.tents) {
      if (tent.destroyed) continue;
      const dist = Math.hypot(tent.x - x, tent.z - z);
      if (dist < bestDist) {
        best = tent;
        bestDist = dist;
      }
    }
    if (!best) return { hit: false, destroyed: false, campId: "", message: "" };
    best.hits += 1;
    if (best.hits < 4) return { hit: true, destroyed: false, campId: best.campId, message: "The tent shakes." };
    best.destroyed = true;
    this.destroyed.add(best.id);
    const spilled = this.looted.has(best.id) ? [] : [...best.loot];
    best.loot = [];
    this.looted.add(best.id);
    spilled.forEach((item, index) => {
      const angle = index * 1.7 + 0.4;
      this.placeDrop(`${best!.id}:drop:${index}`, item, best!.x + Math.cos(angle) * 0.8, best!.z + Math.sin(angle) * 0.8);
    });
    const lootText = spilled.length ? ` ${spilled.map((item) => ITEM_NAMES[item]).join(", ")} fell out.` : " It was empty.";
    return { hit: true, destroyed: true, campId: best.campId, message: `The tent collapses.${lootText}` };
  }

  hint(x: number, z: number): string {
    for (const stone of this.stones) {
      if (!this.picked.has(stone.id) && Math.hypot(stone.x - x, stone.z - z) < 1.8) return "Press G to pick up the stone";
    }
    for (const drop of this.drops) {
      if (!this.picked.has(drop.id) && Math.hypot(drop.x - x, drop.z - z) < 1.8) {
        return `Press G to pick up the ${ITEM_NAMES[drop.item].toLowerCase()}`;
      }
    }
    for (const tent of this.tents) {
      if (!tent.destroyed && Math.hypot(tent.x - x, tent.z - z) < 2.2) return "Press G to search the tent. F claws it.";
    }
    return "";
  }

  recipe(id: string): Recipe | undefined {
    return RECIPES.find((recipe) => recipe.id === id);
  }

  canCraft(recipe: Recipe): boolean {
    if (recipe.tool && this.count(recipe.tool) < 1) return false;
    return Object.entries(recipe.needs).every(([id, need]) => this.count(id as ItemId) >= (need ?? 0));
  }

  craft(recipe: Recipe, x: number, z: number): string {
    if (!this.canCraft(recipe)) return "Missing materials.";
    const placesStructure = recipe.id !== "torch";
    if (placesStructure && recipe.id !== "sleepfur" && !insideBubble(x, z)) {
      return "You can only build inside the crystal bubble.";
    }
    for (const [id, need] of Object.entries(recipe.needs)) {
      this.inventory[id as ItemId] = this.count(id as ItemId) - (need ?? 0);
    }
    if (recipe.id === "torch") {
      this.add(recipe.id);
      return `Made a ${ITEM_NAMES[recipe.id].toLowerCase()}.`;
    }
    this.built.push({ id: recipe.id, x, z });
    this.placeBuilt(recipe.id, x, z);
    return `Built a ${ITEM_NAMES[recipe.id].toLowerCase()}.`;
  }

  private spawnStones(): void {
    const material = new THREE.MeshStandardMaterial({ color: 0x6a6560, roughness: 0.92 });
    for (let i = 0; i < 48; i += 1) {
      const x = ((i * 47) % 180) - 90;
      const z = ((i * 73) % 180) - 90;
      if (isWater(x, z) || Math.hypot(x, z) < 16) continue;
      const id = `stone:${i}`;
      const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), material);
      mesh.position.set(x, terrainHeight(x, z) + 0.1, z);
      mesh.castShadow = true;
      mesh.visible = !this.picked.has(id);
      this.group.add(mesh);
      this.stones.push({ id, x, z, mesh });
    }
  }

  private placeBuilt(id: ItemId, x: number, z: number): void {
    const y = terrainHeight(x, z);
    if (id === "firepit") {
      const pit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.65, 0.18, 8),
        new THREE.MeshStandardMaterial({ color: 0x3a3028, roughness: 0.95 }),
      );
      pit.position.set(x, y + 0.1, z);
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.5, 6),
        new THREE.MeshStandardMaterial({ color: 0xff7a32, emissive: 0xff5a18, emissiveIntensity: 1.6 }),
      );
      flame.position.set(x, y + 0.4, z);
      const light = new THREE.PointLight(0xff8a3a, 1.6, 12, 1.5);
      light.position.set(x, y + 1.1, z);
      this.group.add(pit, flame, light);
      return;
    }
    if (id === "leanto" || id === "hidetent") {
      const shelter = new THREE.Mesh(
        new THREE.ConeGeometry(id === "hidetent" ? 1.3 : 1.05, 1.5, 6),
        new THREE.MeshStandardMaterial({ color: id === "hidetent" ? 0x5a4030 : 0x6a5340, roughness: 0.9 }),
      );
      shelter.position.set(x, y + 0.75, z);
      shelter.castShadow = true;
      this.group.add(shelter);
      return;
    }
    if (id === "sleepfur") {
      const fur = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.08, 0.9),
        new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.95 }),
      );
      fur.position.set(x, y + 0.06, z);
      fur.receiveShadow = true;
      this.group.add(fur);
      return;
    }
    if (id === "fence") {
      for (let i = 0; i < 6; i += 1) {
        const stake = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.07, 1.3, 5),
          new THREE.MeshStandardMaterial({ color: 0x4a3424 }),
        );
        stake.position.set(x + (i - 2.5) * 0.45, y + 0.65, z);
        this.group.add(stake);
      }
    }
  }

  private placeDrop(id: string, item: ItemId, x: number, z: number): void {
    if (this.picked.has(id)) return;
    const mesh = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({ color: 0xc4a06a, roughness: 0.72, emissive: 0x3a2814, emissiveIntensity: 0.35 }),
    );
    mesh.position.set(x, terrainHeight(x, z) + 0.22, z);
    mesh.castShadow = true;
    this.group.add(mesh);
    this.drops.push({ id, item, x, z, mesh });
  }

  private clear(): void {
    for (const child of [...this.group.children]) this.group.remove(child);
    this.tents = [];
    this.stones = [];
    this.drops = [];
  }
}
