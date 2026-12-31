import * as THREE from "three";
import type { ActionState } from "../input/Input";
import { resolveCollisions, type Collider } from "../world/Landscape";
import { terrainHeight } from "../world/Terrain";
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
  private velocityY = 0;
  private readonly radius = 0.38;

  constructor(private readonly model: CharacterModel) {
    this.snapToGround();
    this.syncModel();
  }

  reset(x: number, y: number, z: number, facing: number, health: number, blood: number): void {
    this.position.set(x, y, z);
    this.facing = facing;
    this.health = health;
    this.blood = blood;
    this.velocityY = 0;
    this.snapToGround();
    this.syncModel();
  }

  update(dt: number, input: ActionState, cameraYaw: number, colliders: Collider[], jumpPressed: boolean): void {
    this.crouching = input.crouch && this.grounded;
    this.running = input.run && !this.crouching;

    const wishX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const wishZ = (input.back ? 1 : 0) - (input.forward ? 1 : 0);
    const wish = new THREE.Vector3(wishX, 0, wishZ);
    if (wish.lengthSq() > 0) wish.normalize();

    const sin = Math.sin(cameraYaw);
    const cos = Math.cos(cameraYaw);
    const worldX = wish.x * cos + wish.z * sin;
    const worldZ = -wish.x * sin + wish.z * cos;

    const moveSpeed = this.crouching ? CROUCH_SPEED : this.running ? RUN_SPEED : WALK_SPEED;
    this.speed = wish.lengthSq() > 0 ? moveSpeed : 0;

    if (this.speed > 0) {
      this.facing = Math.atan2(worldX, worldZ);
      this.position.x += worldX * moveSpeed * dt;
      this.position.z += worldZ * moveSpeed * dt;
    }

    const resolved = resolveCollisions(this.position.x, this.position.z, this.radius, colliders);
    this.position.x = resolved.x;
    this.position.z = resolved.z;

    if (jumpPressed && this.grounded && !this.crouching) {
      this.velocityY = JUMP_SPEED;
      this.grounded = false;
    }

    this.velocityY -= GRAVITY * dt;
    this.position.y += this.velocityY * dt;
    const ground = terrainHeight(this.position.x, this.position.z);
    if (this.position.y <= ground) {
      this.position.y = ground;
      this.velocityY = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    this.syncModel();
    this.model.update(dt, {
      speed: this.speed,
      grounded: this.grounded,
      crouching: this.crouching,
      running: this.running,
    });
  }

  lookHeight(): number {
    return this.crouching ? 1.15 : 1.55;
  }

  private snapToGround(): void {
    this.position.y = terrainHeight(this.position.x, this.position.z);
  }

  private syncModel(): void {
    this.model.root.position.copy(this.position);
    this.model.root.rotation.y = this.facing;
  }
}
