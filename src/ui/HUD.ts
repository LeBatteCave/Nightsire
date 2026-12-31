import { el } from "./dom";

export class HUD {
  readonly root: HTMLElement;
  private nameEl: HTMLElement;
  private healthFill: HTMLElement;
  private bloodFill: HTMLElement;
  private lockHint: HTMLElement;
  private controls: HTMLElement;
  private timeEl: HTMLElement;
  private shelterEl: HTMLElement;
  private burn: HTMLElement;
  private promptEl: HTMLElement;
  private causeEl: HTMLElement;
  private levelEl: HTMLElement;
  private noticeEl: HTMLElement;
  private tribeEl: HTMLElement;
  private bloodlineEl: HTMLElement;

  constructor(parent: HTMLElement) {
    this.root = el("div", "hud");
    const top = el("div", "hud-top");
    this.nameEl = el("div", "hud-name", "Vampire");
    this.timeEl = el("div", "hud-time", "Night");
    this.shelterEl = el("div", "hud-shelter", "Safe");
    top.append(this.nameEl, this.timeEl, this.shelterEl);

    const bars = el("div", "hud-bars");
    bars.append(this.bar("Health", "health"));
    bars.append(this.bar("Blood", "blood"));
    this.healthFill = bars.querySelector(".health .bar-fill") as HTMLElement;
    this.bloodFill = bars.querySelector(".blood .bar-fill") as HTMLElement;

    this.lockHint = el("div", "lock-hint", "Hold left or right mouse and drag to look · Q/E or arrows also turn");
    this.controls = el(
      "div",
      "controls-hint",
      "WASD move · Drag or mouse look · Q/E turn · Shift run · Space jump · Ctrl crouch · Esc pause",
    );
    this.burn = el("div", "burn-overlay");
    this.promptEl = el("div", "feed-prompt");
    this.causeEl = el("div", "damage-cause");
    this.levelEl = el("div", "hud-level", "Level 1");
    this.noticeEl = el("div", "level-notice");
    this.tribeEl = el("div", "tribe-panel");
    this.bloodlineEl = el("div", "bloodline-hud");
    this.root.append(this.burn, top, bars, this.levelEl, this.noticeEl, this.tribeEl, this.bloodlineEl, this.promptEl, this.causeEl, this.lockHint, this.controls);
    parent.append(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  update(
    name: string,
    health: number,
    blood: number,
    looking: boolean,
    timeLabel: string,
    shelter: string,
    burning: boolean,
    usingGamepad = false,
    hunger = "",
    prompt = "",
    cause = "",
    levelText = "",
    notice = "",
    tribe = "",
    bloodline = "",
  ): void {
    this.nameEl.textContent = name;
    this.healthFill.style.width = `${Math.max(0, Math.min(100, health))}%`;
    this.bloodFill.style.width = `${Math.max(0, Math.min(100, blood))}%`;
    this.lockHint.hidden = looking && !usingGamepad;
    this.lockHint.textContent = usingGamepad
      ? "Left stick move · Right stick look · A jump · B crouch · Start pause"
      : "Hold left or right mouse and drag to look · Q/E or arrows also turn";
    this.controls.textContent = usingGamepad
      ? "L3 or R2 run · Square attack · Triangle feed · L1 dodge · L2 commands · Start pause"
      : "WASD move · F claw · R feed · X dodge · Tab powers · T commands · H bloodline · 1-5 orders";
    this.timeEl.textContent = timeLabel;
    this.shelterEl.textContent = hunger ? `${shelter} · ${hunger}` : shelter;
    this.promptEl.textContent = prompt;
    this.promptEl.hidden = prompt.length === 0;
    this.causeEl.textContent = cause;
    this.causeEl.hidden = cause.length === 0;
    this.levelEl.textContent = levelText;
    this.noticeEl.textContent = notice;
    this.noticeEl.hidden = notice.length === 0;
    this.tribeEl.textContent = tribe;
    this.tribeEl.hidden = tribe.length === 0;
    this.bloodlineEl.textContent = bloodline;
    this.bloodlineEl.hidden = bloodline.length === 0;
    this.shelterEl.classList.toggle("danger", burning);
    this.burn.style.opacity = burning ? "1" : "0";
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
