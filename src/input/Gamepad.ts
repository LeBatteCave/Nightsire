export interface PadFrame {
  connected: boolean;
  using: boolean;
  moveX: number;
  moveY: number;
  lookX: number;
  lookY: number;
  jump: boolean;
  jumpPressed: boolean;
  crouch: boolean;
  run: boolean;
  attackPressed: boolean;
  feedPressed: boolean;
  dodgePressed: boolean;
  gatherPressed: boolean;
  inventoryPressed: boolean;
  pausePressed: boolean;
  kind: "keyboard" | "xbox" | "ps5" | "pad";
  confirmPressed: boolean;
  backPressed: boolean;
  navX: number;
  navY: number;
}

const DEAD = 0.22;

function axis(value: number): number {
  return Math.abs(value) < DEAD ? 0 : value;
}

function pressed(pad: Gamepad, index: number): boolean {
  const button = pad.buttons[index];
  if (!button) return false;
  return button.pressed || button.value > 0.45;
}

export class GamepadInput {
  private previous = new Set<number>();
  private using = false;
  private navLatchX = 0;
  private navLatchY = 0;

  poll(): PadFrame {
    const pad = this.activePad();
    if (!pad) {
      this.previous.clear();
      return emptyPad(this.using);
    }

    const moveX = axis(pad.axes[0] ?? 0);
    const moveY = axis(pad.axes[1] ?? 0);
    const lookX = axis(pad.axes[2] ?? 0);
    const lookY = axis(pad.axes[3] ?? 0);
    const down = new Set<number>();
    for (let i = 0; i < pad.buttons.length; i += 1) {
      if (pressed(pad, i)) down.add(i);
    }

    const just = (index: number): boolean => down.has(index) && !this.previous.has(index);
    const dpadX = (down.has(15) ? 1 : 0) - (down.has(14) ? 1 : 0);
    const dpadY = (down.has(13) ? 1 : 0) - (down.has(12) ? 1 : 0);
    const navX = this.edgeAxis(dpadX !== 0 ? dpadX : moveX, "x");
    const navY = this.edgeAxis(dpadY !== 0 ? dpadY : moveY, "y");

    const active =
      moveX !== 0 ||
      moveY !== 0 ||
      lookX !== 0 ||
      lookY !== 0 ||
      down.size > 0;
    if (active) this.using = true;

    const frame: PadFrame = {
      connected: true,
      using: this.using,
      moveX,
      moveY,
      lookX,
      lookY,
      jump: down.has(0),
      jumpPressed: just(0),
      crouch: down.has(1),
      run: down.has(10) || down.has(7),
      attackPressed: just(2),
      feedPressed: just(3),
      dodgePressed: just(4),
      gatherPressed: just(5),
      inventoryPressed: menuPressed(down, this.previous),
      pausePressed: just(9),
      kind: padKind(pad.id),
      confirmPressed: just(0),
      backPressed: just(1),
      navX,
      navY,
    };
    this.previous = down;
    return frame;
  }

  markKeyboard(): void {
    this.using = false;
  }

  private edgeAxis(value: number, which: "x" | "y"): number {
    const dir = value > 0.55 ? 1 : value < -0.55 ? -1 : 0;
    const latch = which === "x" ? this.navLatchX : this.navLatchY;
    if (dir === 0) {
      if (which === "x") this.navLatchX = 0;
      else this.navLatchY = 0;
      return 0;
    }
    if (latch === dir) return 0;
    if (which === "x") this.navLatchX = dir;
    else this.navLatchY = dir;
    return dir;
  }

  private activePad(): Gamepad | null {
    const pads = navigator.getGamepads?.() ?? [];
    for (const pad of pads) {
      if (pad && pad.connected) return pad;
    }
    return null;
  }
}

/** Button 8 is Xbox View and PS5 Create/Share. Touchpad click is often missing, but when present it is 16 or 17. */
function menuPressed(down: Set<number>, previous: Set<number>): boolean {
  for (const index of down) {
    if (index !== 8 && index < 16) continue;
    if (!previous.has(index)) return true;
  }
  return false;
}

function padKind(id: string): PadFrame["kind"] {
  const text = id.toLowerCase();
  if (text.includes("dualsense") || text.includes("dualshock") || text.includes("playstation") || text.includes("054c")) return "ps5";
  if (text.includes("xbox") || text.includes("xinput") || text.includes("045e")) return "xbox";
  return "pad";
}

function emptyPad(using: boolean): PadFrame {
  return {
    connected: false,
    using,
    moveX: 0,
    moveY: 0,
    lookX: 0,
    lookY: 0,
    jump: false,
    jumpPressed: false,
    crouch: false,
    run: false,
    attackPressed: false,
    feedPressed: false,
    dodgePressed: false,
    gatherPressed: false,
    inventoryPressed: false,
    pausePressed: false,
    kind: "keyboard",
    confirmPressed: false,
    backPressed: false,
    navX: 0,
    navY: 0,
  };
}
