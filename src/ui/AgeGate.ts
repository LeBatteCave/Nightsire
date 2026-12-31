import { el } from "./dom";

export class AgeGate {
  readonly root: HTMLElement;

  constructor(parent: HTMLElement, onContinue: () => void) {
    this.root = el("div", "screen age-screen");
    const panel = el("div", "pause-panel age-panel");
    panel.append(
      el("p", "eyebrow", "18+"),
      el("h2", "", "Mature content"),
      el(
        "p",
        "hint",
        "Nightsire is for adults. It includes blood, gore, violence, and non-sexual nudity. There is no sexual content.",
      ),
    );
    const go = el("button", "menu-btn primary", "Continue");
    go.type = "button";
    go.addEventListener("click", onContinue);
    panel.append(go);
    this.root.append(panel);
    parent.append(this.root);
    this.root.hidden = true;
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }
}
