import { el } from "./dom";
import type { QualityLevel } from "../render/Quality";
import type { GoreLevel } from "../settings/Content";

export class PauseMenu {
  readonly root: HTMLElement;
  private status: HTMLElement;
  private eraEl: HTMLElement;
  private settings: HTMLElement;
  private qualityButtons: HTMLButtonElement[] = [];
  private goreButtons: HTMLButtonElement[] = [];
  private nudityButtons: HTMLButtonElement[] = [];
  private skipButtons: HTMLButtonElement[] = [];
  private skipChapterBtn: HTMLButtonElement;

  constructor(
    parent: HTMLElement,
    onResume: () => void,
    onSave: () => void,
    onQuit: () => void,
    onQuality: (level: QualityLevel) => void,
    onGore: (level: GoreLevel) => void,
    onNudity: (on: boolean) => void,
    onSkipTutorial: (on: boolean) => void,
    onSkipChapter: () => void,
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
    const save = el("button", "menu-btn", "Save");
    save.type = "button";
    save.addEventListener("click", onSave);
    const settingsBtn = el("button", "menu-btn", "Settings");
    settingsBtn.type = "button";
    settingsBtn.addEventListener("click", () => {
      this.settings.hidden = !this.settings.hidden;
    });
    const quit = el("button", "menu-btn", "Quit");
    quit.type = "button";
    quit.addEventListener("click", onQuit);
    actions.append(resume, save, settingsBtn, quit);

    this.settings = el("div", "pause-settings");
    this.settings.hidden = true;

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

    const gore = el("div", "quality-row");
    gore.append(el("span", "choice-label", "Blood & gore"));
    const goreRow = el("div", "choice-row");
    (["full", "reduced"] as GoreLevel[]).forEach((level) => {
      const btn = el("button", "choice-btn", level === "full" ? "Full" : "Reduced");
      btn.type = "button";
      btn.dataset.gore = level;
      btn.addEventListener("click", () => onGore(level));
      this.goreButtons.push(btn);
      goreRow.append(btn);
    });
    gore.append(goreRow);

    const nudity = el("div", "quality-row");
    nudity.append(el("span", "choice-label", "Nudity"));
    const nudityRow = el("div", "choice-row");
    ([true, false] as boolean[]).forEach((on) => {
      const btn = el("button", "choice-btn", on ? "On" : "Off");
      btn.type = "button";
      btn.dataset.nudity = on ? "on" : "off";
      btn.addEventListener("click", () => onNudity(on));
      this.nudityButtons.push(btn);
      nudityRow.append(btn);
    });
    nudity.append(nudityRow);
    const skip = el("div", "quality-row");
    skip.append(el("span", "choice-label", "Skip tutorial"));
    const skipRow = el("div", "choice-row");
    ([true, false] as boolean[]).forEach((on) => {
      const btn = el("button", "choice-btn", on ? "On" : "Off");
      btn.type = "button";
      btn.dataset.skip = on ? "on" : "off";
      btn.addEventListener("click", () => onSkipTutorial(on));
      this.skipButtons.push(btn);
      skipRow.append(btn);
    });
    skip.append(skipRow);
    this.skipChapterBtn = el("button", "menu-btn", "Skip this chapter");
    this.skipChapterBtn.type = "button";
    this.skipChapterBtn.addEventListener("click", onSkipChapter);
    this.settings.append(quality, gore, nudity, skip, this.skipChapterBtn);

    this.status = el("p", "save-status");
    panel.append(actions, this.settings, this.status);
    this.root.append(panel);
    parent.append(this.root);
  }

  setQuality(level: QualityLevel): void {
    for (const btn of this.qualityButtons) {
      btn.classList.toggle("selected", btn.dataset.quality === level);
    }
  }

  setGore(level: GoreLevel): void {
    for (const btn of this.goreButtons) {
      btn.classList.toggle("selected", btn.dataset.gore === level);
    }
  }

  setNudity(on: boolean): void {
    for (const btn of this.nudityButtons) {
      btn.classList.toggle("selected", btn.dataset.nudity === (on ? "on" : "off"));
    }
  }

  setSkipTutorial(on: boolean): void {
    for (const btn of this.skipButtons) {
      btn.classList.toggle("selected", btn.dataset.skip === (on ? "on" : "off"));
    }
  }

  setSkipChapterVisible(visible: boolean): void {
    this.skipChapterBtn.hidden = !visible;
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
    if (!visible) {
      this.status.textContent = "";
      this.settings.hidden = true;
    }
  }

  showSaved(): void {
    this.status.textContent = "Saved.";
  }

  setEra(text: string): void {
    this.eraEl.textContent = text;
  }
}
