export type ActionName =
  | "forward"
  | "back"
  | "left"
  | "right"
  | "run"
  | "jump"
  | "crouch"
  | "pause";

export interface ActionState {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  run: boolean;
  jump: boolean;
  crouch: boolean;
  pause: boolean;
  lookX: number;
  lookY: number;
  pointerLocked: boolean;
}

export interface InputSource {
  attach(target: HTMLElement): void;
  detach(): void;
  poll(): ActionState;
  consumePause(): boolean;
  consumeJump(): boolean;
  requestPointerLock(): void;
  exitPointerLock(): void;
}

const EMPTY: ActionState = {
  forward: false,
  back: false,
  left: false,
  right: false,
  run: false,
  jump: false,
  crouch: false,
  pause: false,
  lookX: 0,
  lookY: 0,
  pointerLocked: false,
};

/**
 * Keyboard + mouse source. A later touch source can implement InputSource
 * and feed the same action names into the character controller.
 */
export class KeyboardMouseInput implements InputSource {
  private target: HTMLElement | null = null;
  private keys = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  private pauseQueued = false;
  private jumpQueued = false;
  private locked = false;

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    this.keys.add(event.code);
    if (event.code === "Escape") this.pauseQueued = true;
    if (event.code === "Space") {
      this.jumpQueued = true;
      event.preventDefault();
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private onMouseMove = (event: MouseEvent): void => {
    if (!this.locked) return;
    this.lookX += event.movementX;
    this.lookY += event.movementY;
  };

  private onPointerLockChange = (): void => {
    this.locked = document.pointerLockElement === this.target;
  };

  private onBlur = (): void => {
    this.keys.clear();
  };

  attach(target: HTMLElement): void {
    this.target = target;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("mousemove", this.onMouseMove);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("pointerlockchange", this.onPointerLockChange);
  }

  detach(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("mousemove", this.onMouseMove);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("pointerlockchange", this.onPointerLockChange);
    this.target = null;
  }

  poll(): ActionState {
    const state: ActionState = {
      ...EMPTY,
      forward: this.keys.has("KeyW") || this.keys.has("ArrowUp"),
      back: this.keys.has("KeyS") || this.keys.has("ArrowDown"),
      left: this.keys.has("KeyA") || this.keys.has("ArrowLeft"),
      right: this.keys.has("KeyD") || this.keys.has("ArrowRight"),
      run: this.keys.has("ShiftLeft") || this.keys.has("ShiftRight"),
      jump: this.keys.has("Space"),
      crouch: this.keys.has("ControlLeft") || this.keys.has("ControlRight") || this.keys.has("KeyC"),
      pause: this.pauseQueued,
      lookX: this.lookX,
      lookY: this.lookY,
      pointerLocked: this.locked,
    };
    this.lookX = 0;
    this.lookY = 0;
    return state;
  }

  consumePause(): boolean {
    const value = this.pauseQueued;
    this.pauseQueued = false;
    return value;
  }

  consumeJump(): boolean {
    const value = this.jumpQueued;
    this.jumpQueued = false;
    return value;
  }

  requestPointerLock(): void {
    if (!this.target) return;
    void this.target.requestPointerLock();
  }

  exitPointerLock(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }
}
