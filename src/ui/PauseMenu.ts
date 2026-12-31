import { el } from "./dom";

export class PauseMenu {
  readonly root: HTMLElement;
  private status: HTMLElement;

  constructor(
    parent: HTMLElement,
    onResume: () => void,
    onSave: () => void,
    onQuit: () => void,
  ) {
    this.root = el("div", "screen pause-screen");
    const panel = el("div", "pause-panel");
    panel.append(el("p", "eyebrow", "The night waits"), el("h2", "", "Paused"));
    const actions = el("div", "menu-actions");
    const resume = el("button", "menu-btn primary", "Resume");
    resume.type = "button";
    resume.addEventListener("click", onResume);
    const save = el("button", "menu-btn", "Save");
    save.type = "button";
    save.addEventListener("click", onSave);
    const quit = el("button", "menu-btn", "Return to title");
    quit.type = "button";
    quit.addEventListener("click", onQuit);
    actions.append(resume, save, quit);
    this.status = el("p", "save-status");
    panel.append(actions, this.status);
    this.root.append(panel);
    parent.append(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
    if (!visible) this.status.textContent = "";
  }

  showSaved(): void {
    this.status.textContent = "Saved.";
  }
}
