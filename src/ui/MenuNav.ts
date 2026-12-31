export class MenuNav {
  private index = 0;

  move(root: HTMLElement, dx: number, dy: number): void {
    const items = this.items(root);
    if (items.length === 0) return;
    const step = dy !== 0 ? dy : dx;
    if (step === 0) return;
    this.index = (this.index + step + items.length) % items.length;
    this.paint(items);
  }

  confirm(root: HTMLElement): void {
    const items = this.items(root);
    const item = items[this.index] ?? items[0];
    item?.click();
  }

  reset(root: HTMLElement | null): void {
    this.index = 0;
    if (root) this.paint(this.items(root));
  }

  refresh(root: HTMLElement): void {
    const items = this.items(root);
    if (items.length === 0) return;
    this.index = Math.min(this.index, items.length - 1);
    this.paint(items);
  }

  focusLabel(root: HTMLElement, label: string): void {
    const items = this.items(root);
    const index = items.findIndex((item) => item.textContent === label);
    this.index = index < 0 ? 0 : index;
    this.paint(items);
  }

  clear(): void {
    for (const node of document.querySelectorAll(".pad-focus")) node.classList.remove("pad-focus");
  }

  private items(root: HTMLElement): HTMLElement[] {
    return [...root.querySelectorAll<HTMLElement>("button:not([disabled]), input")].filter(
      (node) => node.offsetParent !== null || node.getClientRects().length > 0,
    );
  }

  private paint(items: HTMLElement[]): void {
    this.clear();
    const item = items[this.index];
    if (!item) return;
    item.classList.add("pad-focus");
  }
}
