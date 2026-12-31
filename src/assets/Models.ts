import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";

export interface LoadedModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  height: number;
}

const FILES = {
  male: "/models/male.glb",
  female: "/models/female.glb",
  deer: "/models/deer.glb",
  stag: "/models/stag.glb",
  wolf: "/models/wolf.glb",
  pig: "/models/pig.glb",
  bear: "/models/bear.glb",
  tree: "/models/tree.glb",
  tree2: "/models/tree2.glb",
  bush: "/models/bush.glb",
  rock: "/models/rock.glb",
  rock2: "/models/rock2.glb",
} as const;

export type ModelId = keyof typeof FILES;

const loaded = new Map<ModelId, LoadedModel>();

function measure(scene: THREE.Object3D): number {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  return Math.max(0.2, box.max.y - box.min.y);
}

export async function loadModels(): Promise<void> {
  const loader = new GLTFLoader();
  await Promise.all(
    (Object.keys(FILES) as ModelId[]).map(async (id) => {
      try {
        const gltf = await loader.loadAsync(FILES[id]);
        const scene = gltf.scene;
        scene.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            child.userData.sharedAsset = true;
          }
        });
        loaded.set(id, { scene, animations: gltf.animations, height: measure(scene) });
      } catch {
        // Keep the procedural fallback for this model.
      }
    }),
  );
}

export function getModel(id: ModelId): LoadedModel | null {
  return loaded.get(id) ?? null;
}

export function cloneModel(id: ModelId): { root: THREE.Group; animations: THREE.AnimationClip[]; height: number } | null {
  const source = loaded.get(id);
  if (!source) return null;
  const root = cloneSkinned(source.scene) as THREE.Group;
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      child.userData.sharedAsset = true;
      const material = child.material;
      if (Array.isArray(material)) child.material = material.map((item) => item.clone());
      else child.material = material.clone();
    }
  });
  return { root, animations: source.animations, height: source.height };
}

export function findClip(animations: THREE.AnimationClip[], names: string[]): THREE.AnimationClip | null {
  for (const name of names) {
    const clip = animations.find((item) => item.name === name || item.name.endsWith(name) || item.name.includes(name));
    if (clip) return clip;
  }
  return animations[0] ?? null;
}
