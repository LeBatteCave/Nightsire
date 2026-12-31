import { el } from "./dom";
import type { EraDef } from "../ages/Eras";

export class EraCard {
  readonly root: HTMLElement;
  private title: HTMLElement;
  private text: HTMLElement;

  constructor(
    parent: HTMLElement,
    private readonly onClose: () => void,
  ) {
    this.root = el("div", "screen era-screen");
    const panel = el("div", "pause-panel era-panel");
    panel.append(el("p", "eyebrow", "The ages turn"));
    this.title = el("h2", "", "");
    this.text = el("p", "hint", "");
    const close = el("button", "menu-btn primary", "Continue");
    close.type = "button";
    close.addEventListener("click", () => this.onClose());
    panel.append(this.title, this.text, close);
    this.root.append(panel);
    parent.append(this.root);
    this.root.hidden = true;
  }

  show(era: EraDef): void {
    this.title.textContent = era.title;
    this.text.textContent = era.text;
    this.root.hidden = false;
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }
}
