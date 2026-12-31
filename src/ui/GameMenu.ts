import { ITEM_NAMES, RECIPES, type CampLife, type ItemId, type Recipe } from "../camp/CampLife";
import { xpForLevel, type Progress } from "../progress/Progress";
import { el } from "./dom";

type TabId = "inventory" | "leveling" | "building";

export class GameMenu {
  readonly root: HTMLElement;
  private readonly body: HTMLElement;
  private readonly tabs: HTMLButtonElement[] = [];
  private tab: TabId = "inventory";
  private selected = 0;
  open = false;

  constructor(
    parent: HTMLElement,
    private readonly life: CampLife,
    private readonly progress: Progress,
    private readonly onCraft: (recipe: Recipe) => void,
    private readonly worldLine: () => string,
  ) {
    this.root = el("div", "screen inventory-screen");
    const panel = el("div", "pause-panel");
    panel.append(el("p", "eyebrow", "The night"), el("h2", "", "Menu"));
    const tabRow = el("div", "choice-row menu-tabs");
    const labels: [TabId, string][] = [
      ["inventory", "Inventory"],
      ["leveling", "Leveling"],
      ["building", "Camp building"],
    ];
    for (const [id, label] of labels) {
      const btn = el("button", "choice-btn", label);
      btn.type = "button";
      btn.dataset.tab = id;
      btn.addEventListener("click", () => this.setTab(id));
      this.tabs.push(btn);
      tabRow.append(btn);
    }
    this.body = el("div", "inventory-list");
    panel.append(tabRow, this.body, el("p", "hint", "Tab, I, View, Create, or touchpad closes. Left and right change tabs."));
    this.root.append(panel);
    parent.append(this.root);
    this.root.hidden = true;
  }

  setOpen(open: boolean, tab: TabId = this.tab): void {
    this.open = open;
    this.root.hidden = !open;
    if (open) {
      this.tab = tab;
      this.refresh();
    }
  }

  setTab(tab: TabId): void {
    this.tab = tab;
    this.selected = 0;
    this.refresh();
  }

  cycleTab(delta: number): void {
    const order: TabId[] = ["inventory", "leveling", "building"];
    const index = order.indexOf(this.tab);
    this.setTab(order[(index + delta + order.length) % order.length]!);
  }

  move(delta: number): void {
    if (this.tab !== "building") return;
    this.selected = (this.selected + delta + RECIPES.length) % RECIPES.length;
    this.refresh();
  }

  craftSelected(): void {
    if (this.tab !== "building") return;
    const recipe = RECIPES[this.selected];
    if (recipe) this.onCraft(recipe);
    this.refresh();
  }

  refresh(): void {
    for (const btn of this.tabs) btn.classList.toggle("selected", btn.dataset.tab === this.tab);
    this.body.replaceChildren();
    if (this.tab === "inventory") {
      const held = (Object.keys(ITEM_NAMES) as ItemId[])
        .filter((id) => this.life.count(id) > 0)
        .map((id) => `${ITEM_NAMES[id]} ×${this.life.count(id)}`);
      this.body.append(el("p", "hint", held.length ? held.join(" · ") : "Nothing carried."));
      return;
    }
    if (this.tab === "leveling") {
      this.body.append(
        el("p", "hint", `Level ${this.progress.level}`),
        el("p", "hint", this.worldLine()),
        el("p", "hint", `Experience ${this.progress.xp} / ${xpForLevel(this.progress.level)}`),
        el("p", "hint", `Unspent points ${this.progress.points}`),
        el("p", "hint", "Levels unlock nothing yet. New powers can be added later."),
      );
      return;
    }
    RECIPES.forEach((recipe, index) => {
      const needs = Object.entries(recipe.needs)
        .map(([id, count]) => `${ITEM_NAMES[id as ItemId]} ${count}`)
        .join(", ");
      const tool = recipe.tool ? ` · needs ${ITEM_NAMES[recipe.tool]}` : "";
      const row = el("button", "menu-btn", `${ITEM_NAMES[recipe.id]} — ${needs}${tool}`);
      row.type = "button";
      if (index === this.selected) row.classList.add("selected");
      row.disabled = !this.life.canCraft(recipe);
      row.addEventListener("click", () => {
        this.selected = index;
        this.onCraft(recipe);
        this.refresh();
      });
      this.body.append(row);
    });
  }
}
