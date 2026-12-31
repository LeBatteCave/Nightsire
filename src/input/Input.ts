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
  turnLeft: boolean;
  turnRight: boolean;
  lookUp: boolean;
  lookDown: boolean;
  pointerLocked: boolean;
  looking: boolean;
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
  turnLeft: false,
  turnRight: false,
  lookUp: false,
  lookDown: false,
  pointerLocked: false,
  looking: false,
};

/**
 * Keyboard + mouse source. A later touch source can implement InputSource
 * and feed the same action names into the character controller.
 *
 * Look works three ways:
 * - pointer lock, when the browser allows it
 * - hold left or right mouse and drag, with no pointer lock
 * - Q/E or arrow keys
 */
export class KeyboardMouseInput implements InputSource {
  private target: HTMLElement | null = null;
  private keys = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  private pauseQueued = false;
  private jumpQueued = false;
  private locked = false;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private hasLooked = false;

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    this.keys.add(event.code);
    if (event.code === "Escape") this.pauseQueued = true;
    if (event.code === "Space") {
      this.jumpQueued = true;
      event.preventDefault();
    }
    if (
      event.code === "ArrowUp" ||
      event.code === "ArrowDown" ||
      event.code === "ArrowLeft" ||
      event.code === "ArrowRight"
    ) {
      event.preventDefault();
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private onMouseMove = (event: MouseEvent): void => {
    if (this.locked) {
      const dx = event.movementX || 0;
      const dy = event.movementY || 0;
      if (dx !== 0 || dy !== 0) {
        this.lookX += dx;
        this.lookY += dy;
        this.hasLooked = true;
      }
      return;
    }
    if (!this.dragging) return;
    const dx = event.clientX - this.lastX;
    const dy = event.clientY - this.lastY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    if (dx !== 0 || dy !== 0) {
      this.lookX += dx;
      this.lookY += dy;
      this.hasLooked = true;
    }
  };

  private onMouseDown = (event: MouseEvent): void => {
    if (event.button !== 0 && event.button !== 2) return;
    this.dragging = true;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.requestPointerLock();
  };

  private onMouseUp = (event: MouseEvent): void => {
    if (event.button !== 0 && event.button !== 2) return;
    this.dragging = false;
  };

  private onContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  private onPointerLockChange = (): void => {
    this.locked = document.pointerLockElement === this.target;
    if (!this.locked) this.dragging = false;
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.dragging = false;
  };

  attach(target: HTMLElement): void {
    this.target = target;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("mousemove", this.onMouseMove);
    window.addEventListener("mouseup", this.onMouseUp);
    window.addEventListener("blur", this.onBlur);
    target.addEventListener("mousedown", this.onMouseDown);
    target.addEventListener("contextmenu", this.onContextMenu);
    document.addEventListener("pointerlockchange", this.onPointerLockChange);
  }

  detach(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("mousemove", this.onMouseMove);
    window.removeEventListener("mouseup", this.onMouseUp);
    window.removeEventListener("blur", this.onBlur);
    this.target?.removeEventListener("mousedown", this.onMouseDown);
    this.target?.removeEventListener("contextmenu", this.onContextMenu);
    document.removeEventListener("pointerlockchange", this.onPointerLockChange);
    this.target = null;
  }

  poll(): ActionState {
    const turnLeft = this.keys.has("KeyQ") || this.keys.has("ArrowLeft");
    const turnRight = this.keys.has("KeyE") || this.keys.has("ArrowRight");
    const lookUp = this.keys.has("ArrowUp");
    const lookDown = this.keys.has("ArrowDown");
    if (turnLeft || turnRight || lookUp || lookDown) this.hasLooked = true;

    const state: ActionState = {
      ...EMPTY,
      forward: this.keys.has("KeyW"),
      back: this.keys.has("KeyS"),
      left: this.keys.has("KeyA"),
      right: this.keys.has("KeyD"),
      run: this.keys.has("ShiftLeft") || this.keys.has("ShiftRight"),
      jump: this.keys.has("Space"),
      crouch: this.keys.has("ControlLeft") || this.keys.has("ControlRight") || this.keys.has("KeyC"),
      pause: this.pauseQueued,
      lookX: this.lookX,
      lookY: this.lookY,
      turnLeft,
      turnRight,
      lookUp,
      lookDown,
      pointerLocked: this.locked,
      looking: this.locked || this.dragging || this.hasLooked,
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
    if (!this.target || this.locked) return;
    const request = this.target.requestPointerLock();
    if (request && typeof request.catch === "function") {
      void request.catch(() => {
        // Drag-look still works when the browser refuses pointer lock.
      });
    }
  }

  exitPointerLock(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }
}
