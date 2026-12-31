import { el } from "./dom";

export class HUD {
  readonly root: HTMLElement;
  private nameEl: HTMLElement;
  private healthFill: HTMLElement;
  private bloodFill: HTMLElement;
  private lockHint: HTMLElement;
  private controls: HTMLElement;

  constructor(parent: HTMLElement) {
    this.root = el("div", "hud");
    const top = el("div", "hud-top");
    this.nameEl = el("div", "hud-name", "Vampire");
    top.append(this.nameEl);

    const bars = el("div", "hud-bars");
    bars.append(this.bar("Health", "health"));
    bars.append(this.bar("Blood", "blood"));
    this.healthFill = bars.querySelector(".health .bar-fill") as HTMLElement;
    this.bloodFill = bars.querySelector(".blood .bar-fill") as HTMLElement;

    this.lockHint = el("div", "lock-hint", "Click to look around");
    this.controls = el(
      "div",
      "controls-hint",
      "WASD move · Mouse look · Shift run · Space jump · Ctrl crouch · Esc pause",
    );
    this.root.append(top, bars, this.lockHint, this.controls);
    parent.append(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  update(name: string, health: number, blood: number, pointerLocked: boolean): void {
    this.nameEl.textContent = name;
    this.healthFill.style.width = `${Math.max(0, Math.min(100, health))}%`;
    this.bloodFill.style.width = `${Math.max(0, Math.min(100, blood))}%`;
    this.lockHint.hidden = pointerLocked;
  }

  private bar(label: string, kind: string): HTMLElement {
    const wrap = el("div", `bar ${kind}`);
    wrap.append(el("span", "bar-label", label));
    const track = el("div", "bar-track");
    track.append(el("div", "bar-fill"));
    wrap.append(track);
    return wrap;
  }
}
