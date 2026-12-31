import { el } from "./dom";

export class TitleScreen {
  readonly root: HTMLElement;
  private continueBtn: HTMLButtonElement;
  private onNew: () => void;
  private onContinue: () => void;

  constructor(parent: HTMLElement, onNew: () => void, onContinue: () => void) {
    this.onNew = onNew;
    this.onContinue = onContinue;
    this.root = el("div", "screen title-screen");
    const panel = el("div", "title-panel");
    panel.append(
      el("p", "eyebrow", "The first night"),
      el("h1", "wordmark", "NIGHTSIRE"),
      el("p", "tagline", "You are the first vampire. Humankind has not yet become itself."),
    );

    const actions = el("div", "menu-actions");
    const newBtn = el("button", "menu-btn primary", "New game");
    newBtn.type = "button";
    newBtn.addEventListener("click", () => this.onNew());
    this.continueBtn = el("button", "menu-btn", "Continue");
    this.continueBtn.type = "button";
    this.continueBtn.addEventListener("click", () => this.onContinue());
    actions.append(newBtn, this.continueBtn);
    panel.append(actions);
    panel.append(el("p", "hint", "Keyboard, mouse, or controller · Best on a computer"));
    this.root.append(panel);
    parent.append(this.root);
  }

  setVisible(visible: boolean, canContinue: boolean): void {
    this.root.hidden = !visible;
    this.continueBtn.disabled = !canContinue;
  }
}
