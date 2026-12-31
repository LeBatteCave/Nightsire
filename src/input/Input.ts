export type ActionName =
  | "forward"
  | "back"
  | "left"
  | "right"
  | "run"
  | "jump"
  | "crouch"
  | "pause"
  | "attack"
  | "feed"
  | "dodge"
  | "powers"
  | "dash"
  | "vision"
  | "senses"
  | "carry"
  | "commands"
  | "bloodline";

export interface ActionState {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  run: boolean;
  jump: boolean;
  crouch: boolean;
  pause: boolean;
  attack: boolean;
  feed: boolean;
  dodge: boolean;
  powers: boolean;
  dash: boolean;
  vision: boolean;
  senses: boolean;
  carry: boolean;
  commands: boolean;
  bloodline: boolean;
  commandSlot: number;
  lookX: number;
  lookY: number;
  turnLeft: boolean;
  turnRight: boolean;
  lookUp: boolean;
  lookDown: boolean;
  pointerLocked: boolean;
  looking: boolean;
  usingGamepad: boolean;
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
  attack: false,
  feed: false,
  dodge: false,
  powers: false,
  dash: false,
  vision: false,
  senses: false,
  carry: false,
  commands: false,
  bloodline: false,
  commandSlot: 0,
  lookX: 0,
  lookY: 0,
  turnLeft: false,
  turnRight: false,
  lookUp: false,
  lookDown: false,
  pointerLocked: false,
  looking: false,
  usingGamepad: false,
};

/**
 * Keyboard + mouse source.
 *
 * Look works without pointer lock:
 * - hold left or right mouse and drag
 * - if the browser refuses pointer lock, mouse movement after a click also looks
 * Pointer lock is used when the browser allows it.
 * Q/E or arrow keys turn as a backup.
 */
export class KeyboardMouseInput implements InputSource {
  private target: HTMLElement | null = null;
  private keys = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  private pauseQueued = false;
  private jumpQueued = false;
  private attackQueued = false;
  private feedQueued = false;
  private dodgeQueued = false;
  private powersQueued = false;
  private dashQueued = false;
  private visionQueued = false;
  private sensesQueued = false;
  private carryQueued = false;
  private commandsQueued = false;
  private bloodlineQueued = false;
  private commandSlotQueued = 0;
  private locked = false;
  private dragging = false;
  private freeLook = false;
  private lastX = 0;
  private lastY = 0;
  private hasLooked = false;
  private lockDenied = false;
  private lookEnabled = false;

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    this.keys.add(event.code);
    if (event.code === "Escape") this.pauseQueued = true;
    if (event.code === "Space") {
      this.jumpQueued = true;
      event.preventDefault();
    }
    if (event.code === "KeyF") this.attackQueued = true;
    if (event.code === "KeyR") this.feedQueued = true;
    if (event.code === "KeyX" || event.code === "AltLeft" || event.code === "AltRight") {
      this.dodgeQueued = true;
      event.preventDefault();
    }
    if (event.code === "Tab" || event.code === "KeyP") {
      this.powersQueued = true;
      event.preventDefault();
    }
    if (event.code === "KeyB") this.dashQueued = true;
    if (event.code === "KeyN") this.visionQueued = true;
    if (event.code === "KeyV") this.sensesQueued = true;
    if (event.code === "KeyG") this.carryQueued = true;
    if (event.code === "KeyT") this.commandsQueued = true;
    if (event.code === "KeyH") this.bloodlineQueued = true;
    if (event.code === "Digit1") this.commandSlotQueued = 1;
    if (event.code === "Digit2") this.commandSlotQueued = 2;
    if (event.code === "Digit3") this.commandSlotQueued = 3;
    if (event.code === "Digit4") this.commandSlotQueued = 4;
    if (event.code === "Digit5") this.commandSlotQueued = 5;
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

  private onPointerMove = (event: PointerEvent): void => {
    if (this.locked) {
      const dx = event.movementX || 0;
      const dy = event.movementY || 0;
      if (dx !== 0 || dy !== 0) this.addLook(dx, dy);
      return;
    }

    const held = (event.buttons & 1) !== 0 || (event.buttons & 2) !== 0;
    if (held) this.dragging = true;
    if (!this.dragging && !this.freeLook) return;

    const dx = event.clientX - this.lastX;
    const dy = event.clientY - this.lastY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    if (dx !== 0 || dy !== 0) this.addLook(dx, dy);
  };

  private onPointerDown = (event: PointerEvent): void => {
    if (!this.lookEnabled) return;
    if (event.button !== 0 && event.button !== 2) return;
    if (!this.isGameSurface(event)) return;
    this.dragging = true;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    if (this.lockDenied) this.freeLook = true;
    this.requestPointerLock();
    try {
      this.target?.setPointerCapture(event.pointerId);
    } catch {
      // Capture is optional. Window pointermove still tracks the drag.
    }
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (event.button !== 0 && event.button !== 2) return;
    if ((event.buttons & 1) === 0 && (event.buttons & 2) === 0) this.dragging = false;
  };

  private onContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  private onPointerLockChange = (): void => {
    this.locked = document.pointerLockElement === this.target;
    // A failed or blocked lock must not cancel an in-progress drag.
    if (this.locked) this.freeLook = false;
  };

  private onPointerLockError = (): void => {
    this.lockDenied = true;
    this.locked = false;
    this.freeLook = true;
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.dragging = false;
    this.freeLook = false;
  };

  attach(target: HTMLElement): void {
    this.target = target;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
    window.addEventListener("blur", this.onBlur);
    window.addEventListener("pointerdown", this.onPointerDown);
    target.addEventListener("contextmenu", this.onContextMenu);
    document.addEventListener("pointerlockchange", this.onPointerLockChange);
    document.addEventListener("pointerlockerror", this.onPointerLockError);
  }

  detach(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
    window.removeEventListener("blur", this.onBlur);
    window.removeEventListener("pointerdown", this.onPointerDown);
    this.target?.removeEventListener("contextmenu", this.onContextMenu);
    document.removeEventListener("pointerlockchange", this.onPointerLockChange);
    document.removeEventListener("pointerlockerror", this.onPointerLockError);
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
      attack: this.attackQueued,
      feed: this.feedQueued,
      dodge: this.dodgeQueued,
      powers: this.powersQueued,
      dash: this.dashQueued,
      vision: this.visionQueued,
      senses: this.sensesQueued,
      carry: this.carryQueued,
      commands: this.commandsQueued,
      bloodline: this.bloodlineQueued,
      commandSlot: this.commandSlotQueued,
      lookX: this.lookX,
      lookY: this.lookY,
      turnLeft,
      turnRight,
      lookUp,
      lookDown,
      pointerLocked: this.locked,
      looking: this.locked || this.dragging || this.freeLook || this.hasLooked,
    };
    this.lookX = 0;
    this.lookY = 0;
    this.attackQueued = false;
    this.feedQueued = false;
    this.dodgeQueued = false;
    this.powersQueued = false;
    this.dashQueued = false;
    this.visionQueued = false;
    this.sensesQueued = false;
    this.carryQueued = false;
    this.commandsQueued = false;
    this.bloodlineQueued = false;
    this.commandSlotQueued = 0;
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

  setLookEnabled(enabled: boolean): void {
    this.lookEnabled = enabled;
    if (!enabled) {
      this.dragging = false;
      this.freeLook = false;
    }
  }

  requestPointerLock(): void {
    if (!this.target || this.locked) return;
    try {
      const request = this.target.requestPointerLock();
      if (request && typeof request.catch === "function") {
        void request.catch(() => {
          this.lockDenied = true;
          this.freeLook = true;
        });
      }
    } catch {
      this.lockDenied = true;
      this.freeLook = true;
    }
  }

  exitPointerLock(): void {
    this.freeLook = false;
    this.dragging = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }

  private addLook(dx: number, dy: number): void {
    this.lookX += dx;
    this.lookY += dy;
    this.hasLooked = true;
  }

  private isGameSurface(event: PointerEvent): boolean {
    if (!this.target) return false;
    if (event.target === this.target) return true;
    const node = event.target;
    if (node instanceof Element && node.closest("button, input, a, .screen, .creator-panel, .pause-panel, .title-panel")) {
      return false;
    }
    const rect = this.target.getBoundingClientRect();
    return (
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    );
  }
}
