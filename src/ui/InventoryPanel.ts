import { ITEM_NAMES, RECIPES, type CampLife, type ItemId, type Recipe } from "../camp/CampLife";
import { el } from "./dom";

export class InventoryPanel {
  readonly root: HTMLElement;
  private readonly list: HTMLElement;
  private selected = 0;
  open = false;

  constructor(
    parent: HTMLElement,
    private readonly life: CampLife,
    private readonly onCraft: (recipe: Recipe) => void,
  ) {
    this.root = el("div", "screen inventory-screen");
    const panel = el("div", "pause-panel");
    panel.append(el("p", "eyebrow", "Camp"), el("h2", "", "Inventory"));
    this.list = el("div", "inventory-list");
    panel.append(this.list, el("p", "hint", "I or Select closes. Enter or A builds the selected recipe."));
    this.root.append(panel);
    parent.append(this.root);
    this.root.hidden = true;
  }

  setOpen(open: boolean): void {
    this.open = open;
    this.root.hidden = !open;
    if (open) this.refresh();
  }

  move(delta: number): void {
    this.selected = (this.selected + delta + RECIPES.length) % RECIPES.length;
    this.refresh();
  }

  craftSelected(): void {
    const recipe = RECIPES[this.selected];
    if (recipe) this.onCraft(recipe);
    this.refresh();
  }

  refresh(): void {
    this.list.replaceChildren();
    const held = (Object.keys(ITEM_NAMES) as ItemId[])
      .filter((id) => this.life.count(id) > 0)
      .map((id) => `${ITEM_NAMES[id]} ×${this.life.count(id)}`);
    this.list.append(el("p", "hint", held.length ? held.join(" · ") : "Nothing carried."));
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
      this.list.append(row);
    });
  }
}
