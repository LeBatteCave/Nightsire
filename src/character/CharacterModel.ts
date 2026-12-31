import * as THREE from "three";
import type { AnimState, CharacterAppearance, FaceShape } from "../core/types";
import { cloneModel, findClip } from "../assets/Models";
import {
  colorById,
  EYE_COLORS,
  HAIR_COLORS,
  restingEyeColor,
  SKIN_TONES,
} from "../data/appearance";

interface BodyScale {
  width: number;
  limb: number;
  height: number;
}

const BUILDS: Record<CharacterAppearance["bodyBuild"], BodyScale> = {
  slender: { width: 0.86, limb: 0.86, height: 1.04 },
  balanced: { width: 1, limb: 1, height: 1 },
  powerful: { width: 1.18, limb: 1.16, height: 0.98 },
  gaunt: { width: 0.8, limb: 0.78, height: 1.06 },
};

function std(color: number, extras: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.58,
    metalness: 0.02,
    flatShading: false,
    ...extras,
  });
}

function mesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(x, y, z);
  item.castShadow = true;
  item.receiveShadow = true;
  return item;
}

export class CharacterModel {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private leftArm = new THREE.Group();
  private rightArm = new THREE.Group();
  private leftLeg = new THREE.Group();
  private rightLeg = new THREE.Group();
  private time = 0;
  private strideBlend = 0;
  private crouchBlend = 0;
  private hitBlend = 0;
  private reveal = 0;
  private revealWanted = 0;
  private fangs: { mesh: THREE.Mesh; tuckedY: number; shownY: number }[] = [];
  private eyeMats: THREE.MeshStandardMaterial[] = [];
  private halos: THREE.Mesh[] = [];
  private humanEye = new THREE.Color(0x4a2a22);
  private glowEye = new THREE.Color(0xff2a3a);
  private clothBits: THREE.Object3D[] = [];
  private bloodBits: THREE.Mesh[] = [];
  private blood = 0;
  private mixer: THREE.AnimationMixer | null = null;
  private clips: THREE.AnimationClip[] = [];
  private activeClip = "";
  private gltfBody = false;
  appearance: CharacterAppearance;

  get feedingLook(): number {
    return this.reveal;
  }

  constructor(appearance: CharacterAppearance) {
    this.appearance = appearance;
    this.root.add(this.body);
    this.rebuild(appearance);
  }

  setRevealWanted(wanted: boolean): void {
    this.revealWanted = wanted ? 1 : 0;
  }

  /** Jump the feeding look without a transition. Used when the creator preview rebuilds. */
  snapReveal(wanted: boolean): void {
    this.revealWanted = wanted ? 1 : 0;
    this.reveal = this.revealWanted;
    this.applyReveal();
  }

  updateReveal(dt: number): void {
    const rate = this.revealWanted > this.reveal ? 9 : 7;
    this.reveal = THREE.MathUtils.damp(this.reveal, this.revealWanted, rate, dt);
    if (Math.abs(this.reveal - this.revealWanted) < 0.01) this.reveal = this.revealWanted;
    this.applyReveal();
  }

  rebuild(appearance: CharacterAppearance): void {
    this.appearance = appearance;
    this.fangs = [];
    this.eyeMats = [];
    this.halos = [];
    this.clothBits = [];
    this.bloodBits = [];
    this.disposeChildren(this.body);
    this.body.clear();
    this.mixer = null;
    this.clips = [];
    this.activeClip = "";
    this.gltfBody = false;
    if (this.buildFromGltf(appearance)) return;

    const scale = BUILDS[appearance.bodyBuild];
    const skin = colorById(SKIN_TONES, appearance.skinTone, 0xd5d0d4).color;
    const hair = colorById(HAIR_COLORS, appearance.hairColor, 0x14110f).color;
    const eye = colorById(EYE_COLORS, appearance.eyeColor, 0xff2a3a);
    const skinMat = std(skin, { roughness: 0.48 });
    const darkSkin = std(new THREE.Color(skin).multiplyScalar(0.82).getHex());
    const cloth = std(0x2c242c, { roughness: 0.86 });
    const wrap = std(0x3a1018, { roughness: 0.8 });
    const hairMat = std(hair, { roughness: 0.7 });
    const fangMat = std(0xf3efe6, { roughness: 0.35 });

    const hipY = 0.92 * scale.height;
    const hips = mesh(new THREE.SphereGeometry(0.2 * scale.width, 12, 8), appearance.clothing === "none" ? skinMat : cloth, 0, hipY, 0);
    hips.scale.set(1.15, 0.72, 0.85);
    this.body.add(hips);
    this.clothBits.push(hips);

    const torso = mesh(
      new THREE.CapsuleGeometry(0.2 * scale.width, 0.34 * scale.height, 4, 10),
      appearance.clothing === "none" ? skinMat : cloth,
      0,
      hipY + 0.4 * scale.height,
      0,
    );
    this.body.add(torso);
    this.clothBits.push(torso);

    const sash = mesh(
      new THREE.CylinderGeometry(0.22 * scale.width, 0.23 * scale.width, 0.08, 10),
      appearance.clothing === "none" ? skinMat : wrap,
      0,
      hipY + 0.16,
      0,
    );
    this.body.add(sash);
    this.clothBits.push(sash);

    const neck = mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.12, 6), skinMat, 0, hipY + 0.74 * scale.height, 0);
    this.body.add(neck);

    const head = new THREE.Group();
    head.position.set(0, hipY + 0.92 * scale.height, 0);
    this.body.add(head);
    this.buildHead(head, appearance.face, skinMat, darkSkin, hairMat, fangMat, eye);

    this.leftArm = this.buildArm(-1, scale, skinMat, cloth, hipY);
    this.rightArm = this.buildArm(1, scale, skinMat, cloth, hipY);
    this.body.add(this.leftArm, this.rightArm);

    this.leftLeg = this.buildLeg(-1, scale, skinMat, cloth);
    this.rightLeg = this.buildLeg(1, scale, skinMat, cloth);
    this.body.add(this.leftLeg, this.rightLeg);

    this.root.scale.setScalar(1);
    this.setClothed(appearance.clothing !== "none");
    this.applyReveal();
    this.applyBlood();
  }

  setClothed(clothed: boolean): void {
    const skin = colorById(SKIN_TONES, this.appearance.skinTone, 0xd5d0d4).color;
    if (this.gltfBody) {
      const cloth = this.appearance.clothing === "hide" ? 0x5a4030 : 0x3a2c28;
      this.body.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const material = child.material;
        if (!(material instanceof THREE.MeshStandardMaterial)) return;
        const name = material.name;
        if (name === "Shirt" || name === "Pants" || name === "Socks") {
          material.color.set(clothed ? cloth : skin);
        }
      });
      return;
    }
    for (const bit of this.clothBits) {
      if (!(bit instanceof THREE.Mesh)) continue;
      const material = bit.material;
      if (!(material instanceof THREE.MeshStandardMaterial)) continue;
      material.color.set(clothed ? (this.appearance.clothing === "hide" ? 0x5a4030 : 0x2c242c) : skin);
    }
  }

  addBlood(amount: number): void {
    this.blood = Math.min(1, this.blood + amount);
    this.applyBlood();
  }

  fadeBlood(dt: number, rate: number): void {
    if (this.blood <= 0) return;
    this.blood = Math.max(0, this.blood - rate * dt);
    this.applyBlood();
  }

  private applyBlood(): void {
    for (const bit of this.bloodBits) {
      bit.visible = this.blood > 0.04;
      const material = bit.material;
      if (material instanceof THREE.MeshBasicMaterial) material.opacity = Math.min(0.85, this.blood);
    }
  }

  update(dt: number, anim: AnimState): void {
    this.time += dt;
    if (this.gltfBody && this.mixer) {
      const next = anim.feeding
        ? ["Man_Sitting", "Female_Sitting", "Idle"]
        : anim.attacking
          ? ["Man_Punch", "Female_Punch", "Punch"]
          : anim.running && anim.speed > 0.2
            ? ["Man_Run", "Female_Run", "Run"]
            : anim.speed > 0.15
              ? ["Man_Walk", "Female_Walk", "Walk", "Walking"]
              : ["Man_Idle", "Female_Idle", "Idle", "Man_Standing"];
      this.playClip(next, anim.running ? 1.15 : 1);
      this.mixer.update(dt);
      this.body.rotation.x = anim.crouching ? 0.28 : anim.feeding ? 0.45 : 0;
      this.body.position.y = anim.feeding ? -0.12 : 0;
      if (anim.struck) this.body.rotation.z = 0.18;
      else this.body.rotation.z = THREE.MathUtils.damp(this.body.rotation.z, 0, 8, dt);
      return;
    }
    const moving = anim.speed > 0.15 && anim.grounded;
    const wantStride = moving ? 1 : 0;
    this.strideBlend = THREE.MathUtils.damp(this.strideBlend, wantStride, 10, dt);
    this.crouchBlend = THREE.MathUtils.damp(this.crouchBlend, anim.crouching ? 1 : 0, 10, dt);
    this.hitBlend = THREE.MathUtils.damp(this.hitBlend, anim.struck ? 1 : 0, anim.struck ? 14 : 6, dt);
    const run = anim.running ? 1 : 0;
    const cadence = 6.2 + anim.speed * (0.9 + run * 0.55);
    const stride = this.strideBlend * Math.min(0.95, 0.28 + anim.speed * 0.08) * (1 - this.crouchBlend * 0.35);
    const swing = Math.sin(this.time * cadence) * stride;
    this.leftLeg.rotation.x = swing;
    this.rightLeg.rotation.x = -swing;
    this.leftArm.rotation.x = -swing * (0.7 + run * 0.25);
    this.rightArm.rotation.x = swing * (0.7 + run * 0.25);
    this.body.rotation.y = swing * 0.08;

    if (!anim.grounded) {
      this.leftArm.rotation.x = -0.7;
      this.rightArm.rotation.x = -0.7;
      this.leftLeg.rotation.x = 0.25;
      this.rightLeg.rotation.x = -0.15;
    }

    const crouchScale = 1 - this.crouchBlend * 0.28;
    this.body.scale.y = crouchScale;
    this.body.position.y = 0;
    this.body.rotation.x = this.crouchBlend * 0.28 + run * this.strideBlend * 0.12;
    this.leftLeg.rotation.x += this.crouchBlend * 0.55;
    this.rightLeg.rotation.x += this.crouchBlend * 0.55;

    if (anim.attacking) {
      const phase = anim.attackPhase ?? 0.5;
      const slash = Math.sin(phase * Math.PI);
      this.rightArm.rotation.x = -0.2 - slash * 1.55;
      this.rightArm.rotation.z = -0.4 - slash * 0.7;
      this.leftArm.rotation.x = -0.45;
      this.body.rotation.y += slash * 0.35;
    } else {
      this.rightArm.rotation.z = THREE.MathUtils.damp(this.rightArm.rotation.z, 0, 12, dt);
    }
    if (anim.feeding) {
      const bite = Math.sin(this.time * 11);
      this.body.rotation.x = 0.85;
      this.body.position.y = -0.16 + bite * 0.03;
      this.leftArm.rotation.x = -1.15;
      this.rightArm.rotation.x = -1.05 + bite * 0.12;
      this.leftLeg.rotation.x = 0.7;
      this.rightLeg.rotation.x = 0.35;
    }
    if (this.hitBlend > 0.02) {
      this.body.rotation.z = this.hitBlend * 0.28;
      this.body.rotation.x -= this.hitBlend * 0.18;
    } else if (anim.dodging) {
      this.body.rotation.z = 0.25;
    } else {
      this.body.rotation.z = THREE.MathUtils.damp(this.body.rotation.z, 0, 10, dt);
    }

    if (!moving && anim.grounded && this.crouchBlend < 0.05 && !anim.feeding) {
      const breath = Math.sin(this.time * 1.7);
      this.body.position.y = breath * 0.016;
      this.body.scale.x = 1 + breath * 0.012;
    } else {
      this.body.scale.x = 1;
    }
  }

  private buildFromGltf(appearance: CharacterAppearance): boolean {
    const cloned = cloneModel("male");
    if (!cloned) return false;
    const skin = colorById(SKIN_TONES, appearance.skinTone, 0xd5d0d4).color;
    const hair = colorById(HAIR_COLORS, appearance.hairColor, 0x14110f).color;
    const eye = colorById(EYE_COLORS, appearance.eyeColor, 0xff2a3a);
    const scale = BUILDS[appearance.bodyBuild];
    cloned.root.scale.set(scale.width, scale.height, scale.width);
    const fit = 1.72 / cloned.height;
    cloned.root.scale.multiplyScalar(fit);
    cloned.root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const material = child.material;
      if (!(material instanceof THREE.MeshStandardMaterial)) return;
      if (material.name === "Skin") material.color.set(skin);
      if (material.name === "Hair" || material.name === "HairBase") {
        material.color.set(hair);
        material.visible = appearance.hairStyle !== "shaved";
      }
      if (material.name === "Eyes") {
        this.humanEye.setHex(restingEyeColor(appearance.eyeColor));
        this.glowEye.setHex(eye.color);
        material.color.copy(this.humanEye);
        material.emissive.copy(this.humanEye);
        material.emissiveIntensity = 0.08;
        this.eyeMats.push(material);
      }
    });
    this.body.add(cloned.root);
    const head = cloned.root.getObjectByName("Head");
    if (head) {
      const fangMat = std(0xf3efe6, { roughness: 0.35 });
      this.addFangs(head as THREE.Group, fangMat);
      const mouthBlood = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 6, 4),
        new THREE.MeshBasicMaterial({ color: 0x6a1018, transparent: true, opacity: 0, depthWrite: false }),
      );
      mouthBlood.position.set(0, -0.04, 0.08);
      mouthBlood.visible = false;
      head.add(mouthBlood);
      this.bloodBits.push(mouthBlood);
    }
    this.mixer = new THREE.AnimationMixer(cloned.root);
    this.clips = cloned.animations;
    this.gltfBody = true;
    this.playClip(["Man_Idle", "Idle"], 1);
    this.setClothed(appearance.clothing !== "none");
    this.applyReveal();
    this.applyBlood();
    return true;
  }

  private playClip(names: string[], speed: number): void {
    if (!this.mixer) return;
    const clip = findClip(this.clips, names);
    if (!clip) return;
    if (clip.name === this.activeClip) {
      const current = this.mixer.existingAction(clip);
      if (current) current.timeScale = speed;
      return;
    }
    const next = this.mixer.clipAction(clip);
    next.reset();
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.timeScale = speed;
    next.fadeIn(0.15);
    next.play();
    if (this.activeClip) {
      const prev = this.clips.find((item) => item.name === this.activeClip);
      if (prev) this.mixer.clipAction(prev).fadeOut(0.15);
    }
    this.activeClip = clip.name;
  }

  private buildHead(
    head: THREE.Group,
    face: FaceShape,
    skinMat: THREE.Material,
    darkSkin: THREE.Material,
    hairMat: THREE.Material,
    fangMat: THREE.Material,
    eye: { color: number; glow?: boolean },
  ): void {
    const faceScale = {
      sharp: { x: 0.92, y: 1.05, z: 0.95, jaw: 0.86 },
      soft: { x: 1.05, y: 0.96, z: 1.02, jaw: 1.05 },
      ancient: { x: 1.0, y: 1.02, z: 1.08, jaw: 1.12 },
      noble: { x: 0.96, y: 1.1, z: 0.98, jaw: 0.9 },
    }[face];

    const skull = mesh(
      new THREE.SphereGeometry(0.2, 16, 12),
      skinMat,
    );
    skull.scale.set(faceScale.x, faceScale.y, faceScale.z);
    head.add(skull);

    const jaw = mesh(new THREE.SphereGeometry(0.12 * faceScale.jaw, 10, 8), skinMat, 0, -0.11, 0.05);
    jaw.scale.set(1.05, 0.7, 0.9);
    head.add(jaw);
    head.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), skinMat, -0.13, -0.02, 0.12));
    head.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), skinMat, 0.13, -0.02, 0.12));
    const lip = mesh(new THREE.SphereGeometry(0.035, 8, 6), darkSkin, 0, -0.07, 0.17);
    lip.scale.set(1.4, 0.45, 0.6);
    head.add(lip);

    const browY = face === "ancient" ? 0.08 : 0.06;
    const browH = face === "ancient" ? 0.05 : 0.03;
    head.add(mesh(new THREE.BoxGeometry(0.26, browH, 0.06), darkSkin, 0, browY, 0.16));

    const noseLen = face === "noble" ? 0.1 : face === "soft" ? 0.06 : 0.08;
    head.add(mesh(new THREE.ConeGeometry(0.035, noseLen, 5), skinMat, 0, -0.01, 0.2));

    this.humanEye.setHex(restingEyeColor(this.appearance.eyeColor));
    this.glowEye.setHex(eye.color);
    const eyeMat = std(this.humanEye.getHex(), {
      emissive: this.humanEye.getHex(),
      emissiveIntensity: 0.08,
      roughness: 0.28,
    });
    this.eyeMats.push(eyeMat);
    const eyeGlow = new THREE.MeshBasicMaterial({
      color: eye.color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    const white = std(0xe8e0d6, { roughness: 0.35 });
    for (const side of [-1, 1]) {
      const sclera = mesh(new THREE.SphereGeometry(0.038, 8, 6), white, side * 0.07, 0.03, 0.158);
      sclera.scale.set(1.15, 0.85, 0.7);
      head.add(sclera);
      const iris = mesh(new THREE.SphereGeometry(0.028, 8, 6), eyeMat, side * 0.07, 0.03, 0.178);
      head.add(iris);
      const halo = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 6), eyeGlow);
      halo.position.copy(iris.position);
      halo.visible = false;
      head.add(halo);
      this.halos.push(halo);
    }

    this.addFangs(head, fangMat);
    const mouthBlood = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 6, 4),
      new THREE.MeshBasicMaterial({ color: 0x6a1018, transparent: true, opacity: 0, depthWrite: false }),
    );
    mouthBlood.position.set(0, -0.08, 0.17);
    mouthBlood.scale.set(1.3, 0.55, 0.5);
    mouthBlood.visible = false;
    head.add(mouthBlood);
    this.bloodBits.push(mouthBlood);
    this.addHair(head, hairMat);
    head.add(mesh(new THREE.SphereGeometry(0.045, 6, 5), skinMat, -0.19, 0, 0));
    head.add(mesh(new THREE.SphereGeometry(0.045, 6, 5), skinMat, 0.19, 0, 0));
  }

  private addFangs(head: THREE.Group, fangMat: THREE.Material): void {
    const style = this.appearance.fangStyle;
    const length = style === "subtle" ? 0.045 : style === "elongated" ? 0.11 : 0.07;
    const radius = style === "subtle" ? 0.012 : 0.016;
    const pairs = style === "twin" ? [-0.055, -0.028, 0.028, 0.055] : [-0.035, 0.035];
    for (const x of pairs) {
      const shownY = -0.1 - length * 0.15;
      const tuckedY = -0.055;
      const fang = mesh(new THREE.ConeGeometry(radius, length, 5), fangMat, x, tuckedY, 0.145);
      fang.rotation.x = Math.PI;
      fang.scale.set(1, 0.04, 1);
      fang.visible = false;
      head.add(fang);
      this.fangs.push({ mesh: fang, tuckedY, shownY });
    }
  }

  private applyReveal(): void {
    const t = this.reveal;
    for (const fang of this.fangs) {
      fang.mesh.visible = t > 0.02;
      fang.mesh.scale.set(0.55 + t * 0.45, Math.max(0.04, t), 0.55 + t * 0.45);
      fang.mesh.position.y = fang.tuckedY + (fang.shownY - fang.tuckedY) * t;
    }
    for (const mat of this.eyeMats) {
      mat.color.copy(this.humanEye).lerp(this.glowEye, t);
      mat.emissive.copy(mat.color);
      mat.emissiveIntensity = 0.08 + t * 2.35;
    }
    for (const halo of this.halos) {
      const material = halo.material;
      if (material instanceof THREE.MeshBasicMaterial) material.opacity = t * 0.32;
      halo.visible = t > 0.03;
    }
  }

  private addHair(head: THREE.Group, hairMat: THREE.Material): void {
    const style = this.appearance.hairStyle;
    if (style === "shaved") {
      const cap = mesh(new THREE.SphereGeometry(0.205, 8, 6), hairMat, 0, 0.03, -0.01);
      cap.scale.set(1.01, 0.72, 1.01);
      head.add(cap);
      return;
    }

    const cap = mesh(new THREE.SphereGeometry(0.215, 8, 6), hairMat, 0, 0.05, -0.02);
    cap.scale.set(1.05, style === "cropped" ? 0.7 : 0.85, 1.05);
    head.add(cap);

    if (style === "cropped") return;

    if (style === "shoulder" || style === "long" || style === "wild") {
      const length = style === "long" ? 0.55 : style === "wild" ? 0.38 : 0.32;
      const fall = mesh(new THREE.CapsuleGeometry(0.08, length, 3, 6), hairMat, 0, -length * 0.35, -0.14);
      fall.scale.set(1.8, 1, 0.7);
      head.add(fall);
      head.add(mesh(new THREE.CapsuleGeometry(0.035, length * 0.85, 3, 6), hairMat, -0.15, -length * 0.28, 0.01));
      head.add(mesh(new THREE.CapsuleGeometry(0.035, length * 0.85, 3, 6), hairMat, 0.15, -length * 0.28, 0.01));
    }

    if (style === "wild") {
      for (let i = 0; i < 6; i += 1) {
        const spike = mesh(
          new THREE.ConeGeometry(0.05, 0.22, 5),
          hairMat,
          (i - 2.5) * 0.06,
          0.2,
          -0.02 + (i % 2) * 0.04,
        );
        spike.rotation.z = (i - 2.5) * 0.12;
        head.add(spike);
      }
    }

    if (style === "tied") {
      head.add(mesh(new THREE.SphereGeometry(0.08, 6, 5), hairMat, 0, 0.02, -0.22));
      const tail = mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.34, 5), hairMat, 0, -0.16, -0.24);
      head.add(tail);
    }
  }

  private buildArm(
    side: number,
    scale: BodyScale,
    skinMat: THREE.Material,
    cloth: THREE.Material,
    hipY: number,
  ): THREE.Group {
    const arm = new THREE.Group();
    arm.position.set(side * 0.32 * scale.width, hipY + 0.62 * scale.height, 0);
    const upper = mesh(
      new THREE.CylinderGeometry(0.055 * scale.limb, 0.06 * scale.limb, 0.32, 10),
      this.appearance.clothing === "none" ? skinMat : cloth,
      0,
      -0.16,
      0,
    );
    const lower = mesh(
      new THREE.CylinderGeometry(0.045 * scale.limb, 0.05 * scale.limb, 0.3, 6),
      skinMat,
      0,
      -0.46,
      0,
    );
    const hand = mesh(new THREE.SphereGeometry(0.048, 8, 6), skinMat, 0, -0.64, 0.02);
    hand.scale.set(0.9, 1.15, 0.7);
    const stain = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 6, 4),
      new THREE.MeshBasicMaterial({ color: 0x6a1018, transparent: true, opacity: 0, depthWrite: false }),
    );
    stain.position.set(0, -0.64, 0.06);
    stain.visible = false;
    this.bloodBits.push(stain);
    this.clothBits.push(upper);
    arm.add(upper, lower, hand, stain);
    return arm;
  }

  private buildLeg(
    side: number,
    scale: BodyScale,
    skinMat: THREE.Material,
    cloth: THREE.Material,
  ): THREE.Group {
    const leg = new THREE.Group();
    leg.position.set(side * 0.12 * scale.width, 0.92 * scale.height, 0);
    const thigh = mesh(
      new THREE.CylinderGeometry(0.07 * scale.limb, 0.075 * scale.limb, 0.42, 10),
      this.appearance.clothing === "none" ? skinMat : cloth,
      0,
      -0.22,
      0,
    );
    const shin = mesh(
      new THREE.CylinderGeometry(0.055 * scale.limb, 0.06 * scale.limb, 0.4, 6),
      skinMat,
      0,
      -0.62,
      0,
    );
    const foot = mesh(new THREE.SphereGeometry(0.07, 8, 6), cloth, 0, -0.86, 0.05);
    foot.scale.set(0.85, 0.55, 1.45);
    this.clothBits.push(foot);
    this.clothBits.push(thigh);
    leg.add(thigh, shin, foot);
    return leg;
  }

  private disposeChildren(object: THREE.Object3D): void {
    object.traverse((child) => {
      if (child instanceof THREE.Mesh && !child.userData.sharedAsset) {
        child.geometry.dispose();
        const material = child.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material.dispose();
      }
    });
  }
}
