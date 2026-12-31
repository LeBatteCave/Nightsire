import * as THREE from "three";
import { cloneModel, findClip, type ModelId } from "../assets/Models";

export type CreatureKind = "deer" | "boar" | "wolf" | "bear" | "proto";

function mat(color: number, roughness = 0.86): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02 });
}

function part(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function limb(material: THREE.Material, x: number, y: number, z: number, length: number, radius: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const mesh = part(new THREE.CapsuleGeometry(radius, length, 3, 6), material, 0, -length * 0.5, 0);
  group.add(mesh);
  return group;
}

const MODEL_FOR: Record<CreatureKind, ModelId> = {
  deer: "stag",
  boar: "pig",
  wolf: "wolf",
  bear: "bear",
  proto: "female",
};

const HEIGHT: Record<CreatureKind, number> = {
  deer: 1.7,
  boar: 0.9,
  wolf: 0.95,
  bear: 1.35,
  proto: 1.55,
};

export function createCreatureModel(kind: CreatureKind): THREE.Group {
  const cloned = cloneModel(MODEL_FOR[kind]);
  if (cloned) {
    const root = new THREE.Group();
    root.name = kind;
    const fit = HEIGHT[kind] / cloned.height;
    cloned.root.scale.setScalar(fit);
    root.add(cloned.root);
    const mixer = new THREE.AnimationMixer(cloned.root);
    root.userData.mixer = mixer;
    root.userData.clips = cloned.animations;
    root.userData.kind = kind;
    playCreatureClip(root, false, false);
    return root;
  }
  const root = new THREE.Group();
  root.name = kind;
  if (kind === "deer") buildDeer(root);
  else if (kind === "boar") buildBoar(root);
  else if (kind === "wolf") buildWolf(root);
  else if (kind === "bear") buildBear(root);
  else buildProto(root);
  return root;
}

function buildDeer(root: THREE.Group): void {
  const hide = mat(0x7a5530, 0.78);
  const dark = mat(0x4a301c, 0.82);
  const belly = mat(0xa78458, 0.8);
  const body = part(new THREE.CapsuleGeometry(0.2, 0.62, 4, 8), hide, 0, 0.78, 0);
  body.rotation.x = Math.PI / 2;
  root.add(body);
  root.add(part(new THREE.SphereGeometry(0.16, 8, 6), belly, 0, 0.68, 0.02));
  const neck = part(new THREE.CapsuleGeometry(0.07, 0.22, 3, 6), hide, 0, 1.02, 0.42);
  neck.rotation.x = 0.7;
  root.add(neck);
  root.add(part(new THREE.SphereGeometry(0.12, 8, 6), hide, 0, 1.16, 0.58));
  root.add(part(new THREE.SphereGeometry(0.035, 6, 4), dark, -0.05, 1.18, 0.68));
  root.add(part(new THREE.SphereGeometry(0.035, 6, 4), dark, 0.05, 1.18, 0.68));
  const legs: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    legs.push(limb(dark, side * 0.12, 0.62, 0.28, 0.5, 0.035));
    legs.push(limb(dark, side * 0.12, 0.62, -0.28, 0.5, 0.035));
    const antler = part(new THREE.CylinderGeometry(0.012, 0.02, 0.32, 5), dark, side * 0.07, 1.4, 0.54);
    antler.rotation.z = side * 0.45;
    root.add(antler);
    root.add(part(new THREE.SphereGeometry(0.05, 6, 4), hide, side * 0.1, 1.22, 0.52));
  }
  for (const leg of legs) root.add(leg);
  root.userData.legs = legs;
}

function buildBoar(root: THREE.Group): void {
  const hide = mat(0x3e2c22, 0.9);
  const body = part(new THREE.CapsuleGeometry(0.24, 0.55, 4, 8), hide, 0, 0.5, 0);
  body.rotation.x = Math.PI / 2;
  root.add(body);
  root.add(part(new THREE.SphereGeometry(0.16, 8, 6), hide, 0, 0.5, 0.42));
  root.add(part(new THREE.ConeGeometry(0.035, 0.16, 5), mat(0xd8c8a8, 0.45), -0.07, 0.42, 0.6));
  root.add(part(new THREE.ConeGeometry(0.035, 0.16, 5), mat(0xd8c8a8, 0.45), 0.07, 0.42, 0.6));
  const legs: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    legs.push(limb(hide, side * 0.16, 0.34, 0.22, 0.24, 0.045));
    legs.push(limb(hide, side * 0.16, 0.34, -0.22, 0.24, 0.045));
  }
  for (const leg of legs) root.add(leg);
  root.userData.legs = legs;
}

function buildWolf(root: THREE.Group): void {
  const hide = mat(0x5c5852, 0.88);
  const dark = mat(0x2e2c28, 0.9);
  const body = part(new THREE.CapsuleGeometry(0.16, 0.58, 4, 8), hide, 0, 0.52, 0);
  body.rotation.x = Math.PI / 2;
  root.add(body);
  root.add(part(new THREE.SphereGeometry(0.13, 8, 6), hide, 0, 0.6, 0.4));
  const snout = part(new THREE.ConeGeometry(0.06, 0.22, 6), dark, 0, 0.56, 0.58);
  snout.rotation.x = Math.PI / 2;
  root.add(snout);
  root.add(part(new THREE.ConeGeometry(0.04, 0.12, 5), dark, -0.07, 0.74, 0.36));
  root.add(part(new THREE.ConeGeometry(0.04, 0.12, 5), dark, 0.07, 0.74, 0.36));
  const tail = part(new THREE.CapsuleGeometry(0.035, 0.28, 3, 5), dark, 0, 0.5, -0.48);
  tail.rotation.x = 1.1;
  root.add(tail);
  const legs: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    legs.push(limb(dark, side * 0.1, 0.4, 0.24, 0.3, 0.035));
    legs.push(limb(dark, side * 0.1, 0.4, -0.24, 0.3, 0.035));
  }
  for (const leg of legs) root.add(leg);
  root.userData.legs = legs;
}

function buildBear(root: THREE.Group): void {
  const hide = mat(0x3a281c, 0.92);
  const body = part(new THREE.CapsuleGeometry(0.32, 0.7, 4, 8), hide, 0, 0.72, 0);
  body.rotation.x = Math.PI / 2;
  root.add(body);
  root.add(part(new THREE.SphereGeometry(0.22, 8, 6), hide, 0, 0.9, 0.52));
  root.add(part(new THREE.SphereGeometry(0.08, 6, 5), hide, -0.14, 1.08, 0.48));
  root.add(part(new THREE.SphereGeometry(0.08, 6, 5), hide, 0.14, 1.08, 0.48));
  const legs: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    legs.push(limb(hide, side * 0.22, 0.5, 0.3, 0.36, 0.08));
    legs.push(limb(hide, side * 0.22, 0.5, -0.3, 0.36, 0.08));
  }
  for (const leg of legs) root.add(leg);
  root.userData.legs = legs;
}

function buildProto(root: THREE.Group): void {
  const skin = mat(0x8a654c, 0.62);
  const hair = mat(0x241c16, 0.78);
  root.add(part(new THREE.CapsuleGeometry(0.15, 0.32, 4, 8), skin, 0, 1.02, 0));
  root.add(part(new THREE.SphereGeometry(0.15, 12, 8), skin, 0, 1.36, 0.02));
  root.add(part(new THREE.SphereGeometry(0.16, 8, 6), hair, 0, 1.42, -0.02));
  root.add(part(new THREE.SphereGeometry(0.03, 6, 4), mat(0x2a1c16, 0.4), -0.05, 1.38, 0.14));
  root.add(part(new THREE.SphereGeometry(0.03, 6, 4), mat(0x2a1c16, 0.4), 0.05, 1.38, 0.14));
  const arms: THREE.Group[] = [];
  const legs: THREE.Group[] = [];
  arms.push(limb(skin, -0.22, 1.16, 0, 0.38, 0.045));
  arms.push(limb(skin, 0.22, 1.16, 0, 0.38, 0.045));
  legs.push(limb(skin, -0.09, 0.78, 0, 0.62, 0.055));
  legs.push(limb(skin, 0.09, 0.78, 0, 0.62, 0.055));
  for (const item of [...arms, ...legs]) root.add(item);
  root.userData.legs = legs;
  root.userData.arms = arms;
}

function playCreatureClip(root: THREE.Group, moving: boolean, down: boolean): void {
  const mixer = root.userData.mixer as THREE.AnimationMixer | undefined;
  const clips = root.userData.clips as THREE.AnimationClip[] | undefined;
  if (!mixer || !clips) return;
  const kind = root.userData.kind as CreatureKind;
  const names = down
    ? ["Death", "LieDown", "Sleep"]
    : moving
      ? kind === "proto"
        ? ["Female_Walk", "Walk"]
        : ["Walk", "Gallop", "Run"]
      : kind === "proto"
        ? ["Female_Idle", "Idle"]
        : ["Idle"];
  const clip = findClip(clips, names);
  if (!clip) return;
  if (root.userData.clip === clip.name) return;
  const action = mixer.clipAction(clip);
  action.reset();
  action.play();
  if (typeof root.userData.clip === "string") {
    const prev = clips.find((item) => item.name === root.userData.clip);
    if (prev) mixer.clipAction(prev).stop();
  }
  root.userData.clip = clip.name;
}

export function animateCreature(root: THREE.Group, time: number, moving: boolean, down: boolean, dt = 0.016): void {
  const mixer = root.userData.mixer as THREE.AnimationMixer | undefined;
  if (mixer) {
    playCreatureClip(root, moving, down);
    mixer.update(dt);
    root.rotation.z = down ? Math.PI / 2 : 0;
    return;
  }
  const legs = root.userData.legs as THREE.Group[] | undefined;
  const arms = root.userData.arms as THREE.Group[] | undefined;
  if (down) {
    root.rotation.z = Math.PI / 2;
    return;
  }
  root.rotation.z = 0;
  if (!legs) return;
  const swing = moving ? Math.sin(time * 8) * 0.45 : Math.sin(time * 1.6) * 0.04;
  legs.forEach((leg, index) => {
    leg.rotation.x = (index % 2 === 0 ? swing : -swing);
  });
  arms?.forEach((arm, index) => {
    arm.rotation.x = (index % 2 === 0 ? -swing : swing) * 0.7;
  });
}

export function createCamp(): THREE.Group {
  const camp = new THREE.Group();
  camp.name = "proto-camp";
  const stone = mat(0x5a534c);
  const hide = mat(0x6a4a32);
  const ember = new THREE.MeshStandardMaterial({
    color: 0xff7a32,
    emissive: 0xff5a18,
    emissiveIntensity: 1.4,
    roughness: 0.6,
  });
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2;
    camp.add(part(new THREE.DodecahedronGeometry(0.22, 0), stone, Math.cos(angle) * 0.7, 0.12, Math.sin(angle) * 0.7));
  }
  const fire = part(new THREE.ConeGeometry(0.22, 0.45, 6), ember, 0, 0.28, 0);
  fire.castShadow = false;
  camp.add(fire);
  const light = new THREE.PointLight(0xff8a3a, 1.4, 10, 1.6);
  light.position.set(0, 0.8, 0);
  camp.add(light);
  for (const [x, z] of [
    [-2.4, 1.6],
    [2.2, 1.8],
    [0.2, -2.6],
  ] as const) {
    const tent = part(new THREE.ConeGeometry(1.15, 1.5, 6), hide, x, 0.75, z);
    camp.add(tent);
  }
  return camp;
}
