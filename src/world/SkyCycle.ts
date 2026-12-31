import * as THREE from "three";

export const DAY_LENGTH = 240;

export interface SkyState {
  timeOfDay: number;
  sunElevation: number;
  sunDirection: THREE.Vector3;
  label: string;
  isNight: boolean;
}

function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export class SkyCycle {
  readonly group = new THREE.Group();
  timeOfDay = 0.04;
  private readonly sun: THREE.Mesh;
  private readonly moon: THREE.Mesh;
  private readonly stars: THREE.Points;
  private readonly clouds = new THREE.Group();
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly sunDir = new THREE.Vector3();

  constructor(
    private readonly scene: THREE.Scene,
    sunLight: THREE.DirectionalLight,
    hemi: THREE.HemisphereLight,
  ) {
    this.sunLight = sunLight;
    this.hemi = hemi;
    this.group.name = "sky-cycle";

    this.sun = new THREE.Mesh(
      new THREE.SphereGeometry(6, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd27a }),
    );
    this.moon = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xd8d2c4 }),
    );
    this.group.add(this.sun, this.moon);

    const starCount = 800;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const theta = seeded(i + 1) * Math.PI * 2;
      const phi = seeded(i + 40) * 0.95;
      const r = 180;
      positions[i * 3] = Math.cos(theta) * Math.sin(phi + 0.15) * r;
      positions[i * 3 + 1] = Math.cos(phi) * r * 0.72 + 10;
      positions[i * 3 + 2] = Math.sin(theta) * Math.sin(phi + 0.15) * r;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.stars = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color: 0xc9d0dc, size: 0.55, sizeAttenuation: true, transparent: true }),
    );
    this.group.add(this.stars);

    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xd5dbe6,
      transparent: true,
      opacity: 0.28,
      roughness: 1,
      depthWrite: false,
    });
    for (let i = 0; i < 8; i += 1) {
      const cloud = new THREE.Mesh(new THREE.SphereGeometry(8 + seeded(i + 3) * 6, 8, 6), cloudMat);
      cloud.scale.set(1.8, 0.35, 1.1);
      cloud.position.set((seeded(i + 8) - 0.5) * 160, 38 + seeded(i + 11) * 10, (seeded(i + 15) - 0.5) * 160);
      this.clouds.add(cloud);
    }
    this.group.add(this.clouds);
    scene.add(this.group);
  }

  setTime(timeOfDay: number): void {
    this.timeOfDay = ((timeOfDay % 1) + 1) % 1;
  }

  update(dt: number, focus: THREE.Vector3, advance: boolean): SkyState {
    if (advance) this.timeOfDay = (this.timeOfDay + dt / DAY_LENGTH) % 1;

    const elevation = Math.sin((this.timeOfDay - 0.25) * Math.PI * 2);
    const azimuth = (this.timeOfDay - 0.25) * Math.PI * 2;
    this.sunDir.set(Math.cos(azimuth), elevation, 0.28).normalize();

    this.group.position.copy(focus);
    this.clouds.rotation.y += 0.0008;
    this.sun.position.copy(this.sunDir).multiplyScalar(150);
    this.moon.position.copy(this.sunDir).multiplyScalar(-150);
    this.sun.visible = elevation > -0.08;
    this.moon.visible = elevation < 0.2;

    const day = THREE.MathUtils.clamp(elevation, 0, 1);
    const night = 1 - THREE.MathUtils.smoothstep(elevation, -0.15, 0.18);
    const dawn = Math.max(0, 1 - Math.abs(this.timeOfDay - 0.25) * 10) + Math.max(0, 1 - Math.abs(this.timeOfDay - 0.75) * 10);

    const sky = new THREE.Color().setRGB(
      0.05 + day * 0.38 + dawn * 0.28,
      0.06 + day * 0.48 + dawn * 0.1,
      0.12 + day * 0.62,
    );
    this.scene.background = sky;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(sky);
      this.scene.fog.density = 0.0045 + night * 0.003;
    }

    this.sunLight.position.copy(focus).add(this.sunDir.clone().multiplyScalar(60));
    this.sunLight.target.position.copy(focus);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.intensity = elevation > 0 ? 0.55 + day * 1.25 : 1.15;
    this.sunLight.color.set(elevation > 0.15 ? 0xfff1d2 : 0xffc08a);
    if (elevation <= 0) this.sunLight.color.set(0xc9d4ea);

    this.hemi.intensity = 1.15 + day * 0.4;
    this.hemi.color.set(day > 0.2 ? 0xb9d4f0 : 0x8ea0c4);
    (this.stars.material as THREE.PointsMaterial).opacity = night;

    return {
      timeOfDay: this.timeOfDay,
      sunElevation: elevation,
      sunDirection: this.sunDir.clone(),
      label: this.labelFor(elevation),
      isNight: elevation <= 0.02,
    };
  }

  private labelFor(elevation: number): string {
    if (elevation <= 0.02) return "Night";
    if (this.timeOfDay < 0.32) return "Dawn";
    if (this.timeOfDay < 0.68) return "Day";
    return "Dusk";
  }
}
