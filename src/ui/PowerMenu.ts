import { el } from "./dom";
import { POWERS, xpForLevel, type PowerId, type Progress } from "../progress/Progress";

export class PowerMenu {
  readonly root: HTMLElement;
  private summary: HTMLElement;
  private list: HTMLElement;
  private status: HTMLElement;

  constructor(
    parent: HTMLElement,
    private readonly onUnlock: (id: PowerId) => void,
    private readonly onClose: () => void,
  ) {
    this.root = el("div", "screen power-screen");
    const panel = el("div", "power-panel");
    panel.append(el("p", "eyebrow", "What the blood remembers"), el("h2", "", "Powers"));
    this.summary = el("p", "power-summary");
    this.list = el("div", "power-list");
    this.status = el("p", "save-status");
    const close = el("button", "menu-btn", "Close");
    close.type = "button";
    close.addEventListener("click", () => this.onClose());
    panel.append(this.summary, this.list, this.status, close);
    this.root.append(panel);
    parent.append(this.root);
    this.root.hidden = true;
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
    if (!visible) this.status.textContent = "";
  }

  render(progress: Progress): void {
    this.summary.textContent = `Level ${progress.level} · XP ${Math.floor(progress.xp)} / ${xpForLevel(progress.level)} · Points ${progress.points} · Influence ${progress.influence}`;
    this.list.replaceChildren();
    for (const power of POWERS) {
      const learned = progress.has(power.id);
      const locked = Boolean(power.requires && !progress.has(power.requires));
      const btn = el("button", learned ? "power-btn learned" : "power-btn");
      btn.type = "button";
      btn.disabled = learned || locked;
      btn.append(el("strong", "", `${power.branch}: ${power.name}`), el("span", "", power.detail));
      btn.addEventListener("click", () => this.onUnlock(power.id));
      this.list.append(btn);
    }
  }

  showStatus(text: string): void {
    this.status.textContent = text;
  }
}
