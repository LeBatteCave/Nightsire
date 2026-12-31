import * as THREE from "three";
import { cycleSeconds, dayNightTiming, skyLabel, sunElevationAt } from "./DayNight";

export { cycleSeconds as DAY_LENGTH };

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
    for (let i = 0; i < 14; i += 1) {
      const cloud = new THREE.Mesh(new THREE.SphereGeometry(10 + seeded(i + 3) * 8, 10, 7), cloudMat);
      cloud.scale.set(2.2, 0.42, 1.3);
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
    if (advance) this.timeOfDay = (this.timeOfDay + dt / cycleSeconds()) % 1;

    const elevation = sunElevationAt(this.timeOfDay);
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
    const timing = dayNightTiming();
    const dayFrac = timing.daylightSeconds / timing.cycleSeconds;
    const dayStart = 0.5 - dayFrac / 2;
    const dayEnd = 0.5 + dayFrac / 2;
    const dawn = Math.max(0, 1 - Math.abs(this.timeOfDay - dayStart) * 14) + Math.max(0, 1 - Math.abs(this.timeOfDay - dayEnd) * 14);

    const sky = new THREE.Color().setRGB(
      0.02 + day * 0.28 + dawn * 0.22,
      0.025 + day * 0.32 + dawn * 0.08,
      0.04 + day * 0.4,
    );
    this.scene.background = sky;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(sky);
      this.scene.fog.density = 0.007 + night * 0.008;
    }

    this.sunLight.position.copy(focus).add(this.sunDir.clone().multiplyScalar(60));
    this.sunLight.target.position.copy(focus);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.intensity = elevation > 0 ? 0.35 + day * 1.05 : 0.58;
    this.sunLight.color.set(elevation > 0.15 ? 0xffe2b8 : 0xffb078);
    if (elevation <= 0) this.sunLight.color.set(0x9aafd0);

    this.hemi.intensity = 0.62 + day * 0.48;
    this.hemi.color.set(day > 0.2 ? 0x8aa0b8 : 0x4a5568);
    (this.stars.material as THREE.PointsMaterial).opacity = night;

    return {
      timeOfDay: this.timeOfDay,
      sunElevation: elevation,
      sunDirection: this.sunDir.clone(),
      label: skyLabel(this.timeOfDay, elevation),
      isNight: elevation <= 0.02,
    };
  }
}
