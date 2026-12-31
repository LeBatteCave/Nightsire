import { el } from "./dom";
import type { CompanionCommand } from "../bloodline/Bloodline";
import type { Bloodline } from "../bloodline/Bloodline";

const COMMANDS: { id: CompanionCommand; label: string }[] = [
  { id: "follow", label: "Follow" },
  { id: "wait", label: "Wait" },
  { id: "hunt", label: "Hunt" },
  { id: "guard", label: "Guard" },
  { id: "attack", label: "Attack" },
];

export class TurnChoice {
  readonly root: HTMLElement;

  constructor(
    parent: HTMLElement,
    private readonly onTurn: () => void,
    private readonly onDrain: () => void,
  ) {
    this.root = el("div", "screen turn-screen");
    const panel = el("div", "pause-panel");
    panel.append(el("p", "eyebrow", "The blood is open"), el("h2", "", "Turn or drain"));
    const hint = el("p", "hint", "They are fed upon, and still alive. Turning them makes a fledgling of your blood.");
    hint.style.marginBottom = "18px";
    panel.append(hint);
    const actions = el("div", "menu-actions");
    const turn = el("button", "menu-btn primary", "Turn them");
    turn.type = "button";
    turn.addEventListener("click", () => this.onTurn());
    const drain = el("button", "menu-btn", "Drain them");
    drain.type = "button";
    drain.addEventListener("click", () => this.onDrain());
    actions.append(turn, drain);
    panel.append(actions);
    this.root.append(panel);
    parent.append(this.root);
    this.root.hidden = true;
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }
}

export class CommandMenu {
  readonly root: HTMLElement;

  constructor(
    parent: HTMLElement,
    private readonly onCommand: (command: CompanionCommand) => void,
    private readonly onBloodline: () => void,
    private readonly onClose: () => void,
  ) {
    this.root = el("div", "screen command-screen");
    const panel = el("div", "command-panel");
    panel.append(el("p", "eyebrow", "Your blood"), el("h2", "", "Commands"));
    const wheel = el("div", "command-wheel");
    for (const command of COMMANDS) {
      const btn = el("button", "menu-btn", command.label);
      btn.type = "button";
      btn.addEventListener("click", () => this.onCommand(command.id));
      wheel.append(btn);
    }
    const bloodline = el("button", "menu-btn", "Bloodline");
    bloodline.type = "button";
    bloodline.addEventListener("click", () => this.onBloodline());
    const close = el("button", "menu-btn", "Close");
    close.type = "button";
    close.addEventListener("click", () => this.onClose());
    panel.append(wheel, bloodline, close);
    this.root.append(panel);
    parent.append(this.root);
    this.root.hidden = true;
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }
}

export class BloodlinePanel {
  readonly root: HTMLElement;
  private list: HTMLElement;
  private summary: HTMLElement;

  constructor(
    parent: HTMLElement,
    private readonly onRename: (id: string, name: string) => void,
    private readonly onClose: () => void,
  ) {
    this.root = el("div", "screen bloodline-screen");
    const panel = el("div", "power-panel");
    panel.append(el("p", "eyebrow", "Those who rose"), el("h2", "", "Bloodline"));
    this.summary = el("p", "power-summary");
    this.list = el("div", "bloodline-list");
    const close = el("button", "menu-btn", "Close");
    close.type = "button";
    close.addEventListener("click", () => this.onClose());
    panel.append(this.summary, this.list, close);
    this.root.append(panel);
    parent.append(this.root);
    this.root.hidden = true;
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  render(bloodline: Bloodline, unlocked: boolean, cap: number, level: number, influence: number): void {
    this.summary.textContent = unlocked
      ? `Fledglings ${bloodline.count()} / ${cap} · Level ${level} · Influence ${influence}`
      : `The bloodline opens at level ${2} and Influence ${10}. Now level ${level}, Influence ${influence}.`;
    this.list.replaceChildren();
    const rows = bloodline.summary();
    if (rows.length === 0) {
      this.list.append(el("p", "hint", unlocked ? "No fledglings yet. Feed on a human, then turn them." : "Keep feeding, hunting, and walking the land."));
      return;
    }
    const ids = bloodline.ids();
    rows.forEach((row, index) => {
      const item = el("div", "bloodline-row");
      const id = ids[index]?.id ?? "";
      const name = el("input");
      name.value = row.name;
      name.maxLength = 16;
      name.addEventListener("change", () => this.onRename(id, name.value));
      const detail = el(
        "span",
        "",
        `Health ${row.health} · Blood ${row.blood} · Level ${row.level} · ${row.command}`,
      );
      item.append(name, detail);
      this.list.append(item);
    });
  }
}
