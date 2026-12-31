import * as THREE from "three";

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

export function createCreatureModel(kind: CreatureKind): THREE.Group {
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
  const hide = mat(0x8a6238);
  const dark = mat(0x5c3d24);
  root.add(part(new THREE.BoxGeometry(0.38, 0.42, 0.95), hide, 0, 0.78, 0));
  root.add(part(new THREE.BoxGeometry(0.22, 0.22, 0.28), hide, 0, 1.02, 0.52));
  root.add(part(new THREE.BoxGeometry(0.16, 0.28, 0.16), dark, 0, 1.22, 0.62));
  for (const side of [-1, 1]) {
    root.add(part(new THREE.CylinderGeometry(0.035, 0.04, 0.62, 5), dark, side * 0.12, 0.31, 0.28));
    root.add(part(new THREE.CylinderGeometry(0.035, 0.04, 0.62, 5), dark, side * 0.12, 0.31, -0.28));
    const antler = part(new THREE.CylinderGeometry(0.015, 0.02, 0.28, 4), dark, side * 0.08, 1.42, 0.58);
    antler.rotation.z = side * 0.4;
    root.add(antler);
  }
}

function buildBoar(root: THREE.Group): void {
  const hide = mat(0x4a3428);
  root.add(part(new THREE.BoxGeometry(0.5, 0.42, 0.9), hide, 0, 0.48, 0));
  root.add(part(new THREE.BoxGeometry(0.28, 0.24, 0.28), hide, 0, 0.5, 0.52));
  root.add(part(new THREE.ConeGeometry(0.04, 0.16, 5), mat(0xd8c8a8), -0.08, 0.42, 0.68));
  root.add(part(new THREE.ConeGeometry(0.04, 0.16, 5), mat(0xd8c8a8), 0.08, 0.42, 0.68));
  for (const side of [-1, 1]) {
    root.add(part(new THREE.CylinderGeometry(0.05, 0.055, 0.32, 5), hide, side * 0.16, 0.16, 0.24));
    root.add(part(new THREE.CylinderGeometry(0.05, 0.055, 0.32, 5), hide, side * 0.16, 0.16, -0.24));
  }
}

function buildWolf(root: THREE.Group): void {
  const hide = mat(0x6a6660);
  const dark = mat(0x3a3834);
  root.add(part(new THREE.BoxGeometry(0.34, 0.34, 0.9), hide, 0, 0.52, 0));
  root.add(part(new THREE.BoxGeometry(0.22, 0.2, 0.28), hide, 0, 0.62, 0.52));
  root.add(part(new THREE.ConeGeometry(0.08, 0.22, 5), dark, 0, 0.58, 0.72));
  root.add(part(new THREE.BoxGeometry(0.08, 0.08, 0.28), dark, 0, 0.58, -0.55));
  for (const side of [-1, 1]) {
    root.add(part(new THREE.CylinderGeometry(0.04, 0.045, 0.4, 5), dark, side * 0.1, 0.2, 0.26));
    root.add(part(new THREE.CylinderGeometry(0.04, 0.045, 0.4, 5), dark, side * 0.1, 0.2, -0.26));
  }
}

function buildBear(root: THREE.Group): void {
  const hide = mat(0x3d2a1c);
  root.add(part(new THREE.BoxGeometry(0.7, 0.62, 1.15), hide, 0, 0.7, 0));
  root.add(part(new THREE.BoxGeometry(0.38, 0.32, 0.34), hide, 0, 0.92, 0.62));
  for (const side of [-1, 1]) {
    root.add(part(new THREE.CylinderGeometry(0.09, 0.1, 0.48, 5), hide, side * 0.22, 0.24, 0.32));
    root.add(part(new THREE.CylinderGeometry(0.09, 0.1, 0.48, 5), hide, side * 0.22, 0.24, -0.32));
  }
}

function buildProto(root: THREE.Group): void {
  const skin = mat(0x8d6a52, 0.7);
  const hair = mat(0x2a2118);
  root.add(part(new THREE.CapsuleGeometry(0.16, 0.28, 3, 6), skin, 0, 0.98, 0));
  root.add(part(new THREE.SphereGeometry(0.16, 10, 8), skin, 0, 1.32, 0.02));
  root.add(part(new THREE.SphereGeometry(0.17, 8, 6), hair, 0, 1.38, -0.02));
  root.add(part(new THREE.BoxGeometry(0.1, 0.42, 0.1), skin, -0.24, 0.92, 0));
  root.add(part(new THREE.BoxGeometry(0.1, 0.42, 0.1), skin, 0.24, 0.92, 0));
  root.add(part(new THREE.BoxGeometry(0.12, 0.55, 0.12), skin, -0.1, 0.32, 0));
  root.add(part(new THREE.BoxGeometry(0.12, 0.55, 0.12), skin, 0.1, 0.32, 0));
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
