import * as THREE from "three";
import { fbm, smoothstep } from "./noise";

export const WORLD_RADIUS = 54;

export function terrainHeight(x: number, z: number): number {
  const rolling = (fbm(x * 0.035, z * 0.035, 5) - 0.46) * 7.4;
  const detail = (fbm(x * 0.11 + 20, z * 0.11 - 8, 3) - 0.5) * 1.8;
  const ridge = Math.abs(fbm(x * 0.02 - 4, z * 0.02 + 9, 3) - 0.5) * 3.2;
  const dist = Math.hypot(x, z);
  const flatten = smoothstep(7, 18, dist);
  const rim = smoothstep(46, 56, dist) * 6;
  return (rolling + detail + ridge) * flatten + rim;
}

export function terrainNormal(x: number, z: number): THREE.Vector3 {
  const e = 0.35;
  const hL = terrainHeight(x - e, z);
  const hR = terrainHeight(x + e, z);
  const hD = terrainHeight(x, z - e);
  const hU = terrainHeight(x, z + e);
  return new THREE.Vector3(hL - hR, 2 * e, hD - hU).normalize();
}

export function createTerrainMesh(): THREE.Mesh {
  const size = 120;
  const segments = 96;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.getAttribute("position");
  if (!(positions instanceof THREE.BufferAttribute)) {
    throw new Error("Terrain geometry is missing positions.");
  }
  const colors = new Float32Array(positions.count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const y = terrainHeight(x, z);
    positions.setY(i, y);

    const n = terrainNormal(x, z);
    const slope = 1 - n.y;
    const moss = fbm(x * 0.08, z * 0.08, 3);
    if (slope > 0.28) {
      color.setRGB(0.28, 0.24, 0.22);
    } else if (moss > 0.55) {
      color.setRGB(0.2, 0.26, 0.18);
    } else {
      color.setRGB(0.26, 0.2, 0.16);
    }
    const shade = 0.9 + y * 0.03;
    colors[i * 3] = color.r * shade;
    colors[i * 3 + 1] = color.g * shade;
    colors[i * 3 + 2] = color.b * shade;
  }

  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.02,
    flatShading: true,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.name = "terrain";
  return mesh;
}
