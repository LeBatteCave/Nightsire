import type { CharacterAppearance } from "../core/types";
import {
  BODY_BUILDS,
  cloneAppearance,
  EYE_COLORS,
  FACE_SHAPES,
  FANG_STYLES,
  HAIR_COLORS,
  CLOTHING,
  HAIR_STYLES,
  SKIN_TONES,
  type ColorOption,
} from "../data/appearance";
import { el } from "./dom";

export class CharacterCreator {
  readonly root: HTMLElement;
  appearance: CharacterAppearance;
  private nameInput: HTMLInputElement;
  private error: HTMLElement;
  private previewFeeding = false;
  private previewBtn: HTMLButtonElement;
  private onChange: (appearance: CharacterAppearance) => void;
  private onPreview: (feeding: boolean) => void;
  private onBack: () => void;
  private onBegin: (appearance: CharacterAppearance) => void;

  constructor(
    parent: HTMLElement,
    initial: CharacterAppearance,
    onChange: (appearance: CharacterAppearance) => void,
    onPreview: (feeding: boolean) => void,
    onBack: () => void,
    onBegin: (appearance: CharacterAppearance) => void,
  ) {
    this.appearance = cloneAppearance(initial);
    this.onChange = onChange;
    this.onPreview = onPreview;
    this.onBack = onBack;
    this.onBegin = onBegin;

    this.root = el("div", "screen creator-screen");
    const header = el("div", "creator-header");
    header.append(el("p", "eyebrow", "Before the first hunt"), el("h2", "", "Shape the first vampire"));
    this.root.append(header);

    const layout = el("div", "creator-layout");
    const left = el("div", "creator-panel");
    const right = el("div", "creator-panel");

    const nameLabel = el("label", "field");
    nameLabel.append(el("span", "", "Name"));
    this.nameInput = el("input");
    this.nameInput.maxLength = 24;
    this.nameInput.placeholder = "Give them a name";
    this.nameInput.value = this.appearance.name;
    this.nameInput.addEventListener("input", () => {
      this.appearance.name = this.nameInput.value;
      this.emit();
    });
    nameLabel.append(this.nameInput);
    left.append(nameLabel);

    left.append(this.choiceGroup("Body build", BODY_BUILDS, this.appearance.bodyBuild, (id) => {
      this.appearance.bodyBuild = id;
    }));
    left.append(this.swatchGroup("Skin tone", SKIN_TONES, this.appearance.skinTone, (id) => {
      this.appearance.skinTone = id;
    }));
    left.append(this.choiceGroup("Face", FACE_SHAPES, this.appearance.face, (id) => {
      this.appearance.face = id;
    }));

    right.append(this.choiceGroup("Hair style", HAIR_STYLES, this.appearance.hairStyle, (id) => {
      this.appearance.hairStyle = id;
    }));
    right.append(this.swatchGroup("Hair color", HAIR_COLORS, this.appearance.hairColor, (id) => {
      this.appearance.hairColor = id;
    }));
    right.append(this.swatchGroup("Eye glow", EYE_COLORS, this.appearance.eyeColor, (id) => {
      this.appearance.eyeColor = id;
    }));
    right.append(this.choiceGroup("Fang style", FANG_STYLES, this.appearance.fangStyle, (id) => {
      this.appearance.fangStyle = id;
    }));
    right.append(this.choiceGroup("Clothing", CLOTHING, this.appearance.clothing, (id) => {
      this.appearance.clothing = id;
    }));
    const previewGroup = el("div", "choice-group");
    previewGroup.append(el("span", "choice-label", "Feeding look"));
    this.previewBtn = el("button", "choice-btn", "Preview feeding look");
    this.previewBtn.type = "button";
    this.previewBtn.addEventListener("click", () => this.setPreview(!this.previewFeeding));
    previewGroup.append(this.previewBtn);
    previewGroup.append(el("p", "hint", "Fangs and glowing eyes stay hidden until you feed or fight."));
    right.append(previewGroup);

    const stage = el("div", "creator-stage");
    stage.append(el("p", "stage-hint", "Drag to turn"));
    layout.append(left, stage, right);
    this.root.append(layout);

    this.error = el("p", "form-error");
    this.error.hidden = true;
    this.root.append(this.error);

    const actions = el("div", "creator-actions");
    const back = el("button", "menu-btn", "Back");
    back.type = "button";
    back.addEventListener("click", () => this.onBack());
    const begin = el("button", "menu-btn primary", "Begin the night");
    begin.type = "button";
    begin.addEventListener("click", () => this.begin());
    actions.append(back, begin);
    this.root.append(actions);
    parent.append(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
    if (visible) {
      this.nameInput.value = this.appearance.name;
      this.error.hidden = true;
      this.setPreview(false);
    }
  }

  setAppearance(appearance: CharacterAppearance): void {
    this.appearance = cloneAppearance(appearance);
    this.nameInput.value = this.appearance.name;
    this.setPreview(false);
    this.refreshSelections();
  }

  private setPreview(feeding: boolean): void {
    this.previewFeeding = feeding;
    this.previewBtn.classList.toggle("selected", feeding);
    this.previewBtn.textContent = feeding ? "Hide feeding look" : "Preview feeding look";
    this.onPreview(feeding);
  }

  private begin(): void {
    const name = this.appearance.name.trim();
    if (!name) {
      this.error.hidden = false;
      this.error.textContent = "Give the first vampire a name.";
      this.nameInput.focus();
      return;
    }
    this.appearance.name = name;
    this.onBegin(cloneAppearance(this.appearance));
  }

  private emit(): void {
    this.onChange(cloneAppearance(this.appearance));
  }

  private choiceGroup<T extends string>(
    label: string,
    options: { id: T; label: string }[],
    selected: T,
    apply: (id: T) => void,
  ): HTMLElement {
    const group = el("div", "choice-group");
    group.dataset.group = label;
    group.append(el("span", "choice-label", label));
    const row = el("div", "choice-row");
    for (const option of options) {
      const btn = el("button", "choice-btn", option.label);
      btn.type = "button";
      btn.dataset.value = option.id;
      if (option.id === selected) btn.classList.add("selected");
      btn.addEventListener("click", () => {
        apply(option.id);
        for (const child of row.querySelectorAll("button")) child.classList.remove("selected");
        btn.classList.add("selected");
        this.emit();
      });
      row.append(btn);
    }
    group.append(row);
    return group;
  }

  private swatchGroup(
    label: string,
    options: ColorOption[],
    selected: string,
    apply: (id: string) => void,
  ): HTMLElement {
    const group = el("div", "choice-group");
    group.dataset.group = label;
    group.append(el("span", "choice-label", label));
    const row = el("div", "swatch-row");
    for (const option of options) {
      const btn = el("button", option.glow ? "swatch glow" : "swatch");
      btn.type = "button";
      btn.title = option.label;
      btn.dataset.value = option.id;
      btn.style.background = `#${option.color.toString(16).padStart(6, "0")}`;
      if (option.id === selected) btn.classList.add("selected");
      btn.addEventListener("click", () => {
        apply(option.id);
        for (const child of row.querySelectorAll("button")) child.classList.remove("selected");
        btn.classList.add("selected");
        this.emit();
      });
      row.append(btn);
    }
    group.append(row);
    return group;
  }

  private refreshSelections(): void {
    const map: Record<string, string> = {
      "Body build": this.appearance.bodyBuild,
      Face: this.appearance.face,
      "Hair style": this.appearance.hairStyle,
      "Fang style": this.appearance.fangStyle,
      Clothing: this.appearance.clothing,
      "Skin tone": this.appearance.skinTone,
      "Hair color": this.appearance.hairColor,
      "Eye glow": this.appearance.eyeColor,
    };
    for (const group of this.root.querySelectorAll<HTMLElement>(".choice-group")) {
      const selected = map[group.dataset.group ?? ""];
      for (const btn of group.querySelectorAll("button")) {
        btn.classList.toggle("selected", btn.dataset.value === selected);
      }
    }
  }
}
