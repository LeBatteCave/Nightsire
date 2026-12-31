import { el } from "./dom";
import type { QualityLevel } from "../render/Quality";

export class PauseMenu {
  readonly root: HTMLElement;
  private status: HTMLElement;
  private eraEl: HTMLElement;
  private qualityButtons: HTMLButtonElement[] = [];

  constructor(
    parent: HTMLElement,
    onResume: () => void,
    onSave: () => void,
    onQuit: () => void,
    onQuality: (level: QualityLevel) => void,
    onPowers: () => void,
    onBloodline: () => void,
  ) {
    this.root = el("div", "screen pause-screen");
    const panel = el("div", "pause-panel");
    panel.append(el("p", "eyebrow", "The night waits"), el("h2", "", "Paused"));
    this.eraEl = el("p", "era-indicator", "Dawn era");
    panel.append(this.eraEl);
    const actions = el("div", "menu-actions");
    const resume = el("button", "menu-btn primary", "Resume");
    resume.type = "button";
    resume.addEventListener("click", onResume);
    const powers = el("button", "menu-btn", "Powers");
    powers.type = "button";
    powers.addEventListener("click", onPowers);
    const bloodline = el("button", "menu-btn", "Bloodline");
    bloodline.type = "button";
    bloodline.addEventListener("click", onBloodline);
    const save = el("button", "menu-btn", "Save");
    save.type = "button";
    save.addEventListener("click", onSave);
    const quit = el("button", "menu-btn", "Return to title");
    quit.type = "button";
    quit.addEventListener("click", onQuit);
    actions.append(resume, powers, bloodline, save, quit);

    const quality = el("div", "quality-row");
    quality.append(el("span", "choice-label", "Graphics"));
    const buttons = el("div", "choice-row");
    (["low", "medium", "high"] as QualityLevel[]).forEach((level) => {
      const btn = el("button", "choice-btn", level[0]!.toUpperCase() + level.slice(1));
      btn.type = "button";
      btn.dataset.quality = level;
      btn.addEventListener("click", () => onQuality(level));
      this.qualityButtons.push(btn);
      buttons.append(btn);
    });
    quality.append(buttons);

    this.status = el("p", "save-status");
    panel.append(actions, quality, this.status);
    this.root.append(panel);
    parent.append(this.root);
  }

  setQuality(level: QualityLevel): void {
    for (const btn of this.qualityButtons) {
      btn.classList.toggle("selected", btn.dataset.quality === level);
    }
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
    if (!visible) this.status.textContent = "";
  }

  showSaved(): void {
    this.status.textContent = "Saved.";
  }

  setEra(text: string): void {
    this.eraEl.textContent = text;
  }
}
