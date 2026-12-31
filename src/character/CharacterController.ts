import * as THREE from "three";
import type { ActionState } from "../input/Input";
import { bloodDrain, moveScale, starveDamage } from "../survival/Hunger";
import type { World } from "../world/World";
import type { CharacterModel } from "./CharacterModel";

const WALK_SPEED = 4.2;
const RUN_SPEED = 7.4;
const CROUCH_SPEED = 2.1;
const JUMP_SPEED = 7.2;
const GRAVITY = 22;

export class CharacterController {
  readonly position = new THREE.Vector3(0, 0, 0);
  facing = 0;
  health = 100;
  blood = 100;
  grounded = true;
  crouching = false;
  running = false;
  speed = 0;
  burning = false;
  dodging = false;
  feeding = false;
  attacking = false;
  damageCause = "";
  get recentlyStruck(): boolean {
    return this.hurtTimer > 0 && this.damageCause !== "Starving" && this.damageCause !== "Sunlight";
  }
  private velocityY = 0;
  private dodgeTimer = 0;
  private attackTimer = 0;
  private hurtTimer = 0;
  private lastSafeX = 0;
  private lastSafeZ = 0;
  private readonly radius = 0.38;

  constructor(
    private readonly model: CharacterModel,
    private readonly world: World,
  ) {
    this.snapToGround();
    this.syncModel();
  }

  reset(x: number, y: number, z: number, facing: number, health: number, blood: number): void {
    this.position.set(x, y, z);
    this.facing = facing;
    this.health = health;
    this.blood = blood;
    this.velocityY = 0;
    this.burning = false;
    this.dodging = false;
    this.feeding = false;
    this.attacking = false;
    this.damageCause = "";
    this.dodgeTimer = 0;
    this.attackTimer = 0;
    this.hurtTimer = 0;
    this.snapToGround();
    this.rememberSafe();
    this.syncModel();
  }

  update(dt: number, input: ActionState, cameraYaw: number, jumpPressed: boolean): void {
    this.crouching = input.crouch && this.grounded && !this.feeding;
    this.running = input.run && !this.crouching && !this.feeding;
    this.attackTimer = Math.max(0, this.attackTimer - dt);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.attacking = this.attackTimer > 0;
    if (input.attack && this.attackTimer <= 0 && !this.feeding) {
      this.attackTimer = 0.38;
      this.attacking = true;
    }
    if (input.dodge && this.dodgeTimer <= 0 && this.grounded && !this.feeding) {
      this.dodgeTimer = 0.28;
      this.dodging = true;
      const burst = 9.5;
      this.position.x += Math.sin(this.facing) * burst * 0.08;
      this.position.z += Math.cos(this.facing) * burst * 0.08;
    }
    this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
    this.dodging = this.dodgeTimer > 0;
    const wishX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const wishZ = (input.back ? 1 : 0) - (input.forward ? 1 : 0);
    const wish = new THREE.Vector3(wishX, 0, wishZ);
    if (wish.lengthSq() > 0) wish.normalize();

    const sin = Math.sin(cameraYaw);
    const cos = Math.cos(cameraYaw);
    const worldX = wish.x * cos + wish.z * sin;
    const worldZ = -wish.x * sin + wish.z * cos;

    const waterSlow = this.world.inWater(this.position.x, this.position.z) ? 0.62 : 1;
    const moveSpeed =
      (this.crouching ? CROUCH_SPEED : this.running ? RUN_SPEED : WALK_SPEED) * waterSlow * moveScale(this.blood) * (this.feeding ? 0 : 1);
    this.speed = wish.lengthSq() > 0 ? moveSpeed : 0;

    if (this.speed > 0) {
      this.facing = Math.atan2(worldX, worldZ);
      this.position.x += worldX * moveSpeed * dt;
      this.position.z += worldZ * moveSpeed * dt;
    }

    const resolved = this.world.resolveMove(this.position.x, this.position.z, this.radius);
    this.position.x = resolved.x;
    this.position.z = resolved.z;
    if (!Number.isFinite(this.position.x) || !Number.isFinite(this.position.z)) {
      this.position.x = this.lastSafeX;
      this.position.z = this.lastSafeZ;
    }

    if (jumpPressed && this.grounded && !this.crouching) {
      this.velocityY = JUMP_SPEED;
      this.grounded = false;
    }

    this.velocityY -= GRAVITY * dt;
    this.position.y += this.velocityY * dt;
    const ground = this.world.groundHeight(this.position.x, this.position.z);
    if (this.position.y <= ground) {
      this.position.y = ground;
      this.velocityY = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    if (!Number.isFinite(this.position.y)) this.snapToGround();
    if (Number.isFinite(this.position.x) && Number.isFinite(this.position.z) && Number.isFinite(this.position.y)) {
      this.rememberSafe();
    }
    this.syncModel();
    this.model.update(dt, {
      speed: this.speed,
      grounded: this.grounded,
      crouching: this.crouching,
      running: this.running,
      attacking: this.attacking,
      attackPhase: this.attacking ? 1 - this.attackTimer / 0.38 : 0,
      feeding: this.feeding,
      dodging: this.dodging,
      struck: this.recentlyStruck,
    });
  }

  applyHunger(dt: number): void {
    this.blood = Math.max(
      0,
      this.blood -
        bloodDrain(dt, {
          running: this.running && this.speed > 0,
          moving: this.speed > 0.1,
          crouching: this.crouching,
          attacking: this.attacking,
          dodging: this.dodging,
        }),
    );
    const starve = starveDamage(dt, this.blood);
    if (starve > 0) this.takeDamage(starve, "Starving");
    else if (this.hurtTimer <= 0 && this.blood > 30) {
      this.health = Math.min(100, this.health + 1.2 * dt);
    }
  }

  feed(amount: number): void {
    this.blood = Math.min(100, this.blood + amount);
    this.health = Math.min(100, this.health + amount * 0.15);
  }

  takeDamage(amount: number, cause: string): void {
    if (this.dodging || amount <= 0) return;
    this.health = Math.max(0, this.health - amount);
    this.damageCause = cause;
    this.hurtTimer = 2.4;
  }

  applySun(dt: number, exposed: boolean): void {
    this.burning = exposed;
    if (exposed) this.takeDamage(11 * dt, "Sunlight");
  }

  lookHeight(): number {
    return this.crouching ? 1.15 : 1.55;
  }

  private snapToGround(): void {
    const ground = this.world.groundHeight(this.position.x, this.position.z);
    this.position.y = Number.isFinite(ground) ? ground : 0;
  }

  private rememberSafe(): void {
    this.lastSafeX = this.position.x;
    this.lastSafeZ = this.position.z;
  }

  private syncModel(): void {
    this.model.root.position.copy(this.position);
    this.model.root.rotation.y = this.facing;
  }
}
