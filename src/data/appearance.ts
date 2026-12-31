import type {
  BodyBuild,
  CharacterAppearance,
  Clothing,
  FaceShape,
  FangStyle,
  HairStyle,
} from "../core/types";

export interface ColorOption {
  id: string;
  label: string;
  color: number;
  glow?: boolean;
}

export const BODY_BUILDS: { id: BodyBuild; label: string }[] = [
  { id: "slender", label: "Slender" },
  { id: "balanced", label: "Balanced" },
  { id: "powerful", label: "Powerful" },
  { id: "gaunt", label: "Gaunt" },
];

export const FACE_SHAPES: { id: FaceShape; label: string }[] = [
  { id: "sharp", label: "Sharp" },
  { id: "soft", label: "Soft" },
  { id: "ancient", label: "Ancient" },
  { id: "noble", label: "Noble" },
];

export const HAIR_STYLES: { id: HairStyle; label: string }[] = [
  { id: "shaved", label: "Shaved" },
  { id: "cropped", label: "Cropped" },
  { id: "shoulder", label: "Shoulder" },
  { id: "wild", label: "Wild mane" },
  { id: "tied", label: "Tied back" },
  { id: "long", label: "Long" },
];

export const FANG_STYLES: { id: FangStyle; label: string }[] = [
  { id: "subtle", label: "Subtle" },
  { id: "classic", label: "Classic" },
  { id: "elongated", label: "Elongated" },
  { id: "twin", label: "Twin pairs" },
];

export const SKIN_TONES: ColorOption[] = [
  { id: "moonpale", label: "Moon pale", color: 0xd5d0d4 },
  { id: "ash", label: "Ash", color: 0xcfc4ba },
  { id: "ivory", label: "Ivory", color: 0xe4d0b8 },
  { id: "olive", label: "Olive", color: 0xb08968 },
  { id: "bronze", label: "Bronze", color: 0x8d5a3c },
  { id: "umber", label: "Umber", color: 0x5c3a2a },
  { id: "obsidian", label: "Obsidian", color: 0x2f2824 },
  { id: "bloodless", label: "Bloodless", color: 0xb7a8a6 },
];

export const HAIR_COLORS: ColorOption[] = [
  { id: "black", label: "Black", color: 0x14110f },
  { id: "brown", label: "Dark brown", color: 0x3a2418 },
  { id: "ash", label: "Ash", color: 0x8a847c },
  { id: "silver", label: "Silver", color: 0xc5c2bc },
  { id: "crimson", label: "Crimson", color: 0x6a1c22 },
  { id: "white", label: "Bone white", color: 0xe8e4dc },
];

export const EYE_COLORS: ColorOption[] = [
  { id: "brown", label: "Brown", color: 0x5a3a22 },
  { id: "amber", label: "Amber", color: 0xb07a28 },
  { id: "grey", label: "Grey", color: 0x8a9098 },
  { id: "moss", label: "Moss", color: 0x3f6a45 },
  { id: "dusk", label: "Dusk blue", color: 0x3a5478 },
  { id: "glow-crimson", label: "Glow crimson", color: 0xff2a3a, glow: true },
  { id: "glow-gold", label: "Glow gold", color: 0xffc14a, glow: true },
  { id: "glow-ice", label: "Glow ice", color: 0x8ad8ff, glow: true },
  { id: "glow-violet", label: "Glow violet", color: 0xc070ff, glow: true },
];

export const DEFAULT_APPEARANCE: CharacterAppearance = {
  name: "",
  bodyBuild: "balanced",
  skinTone: "moonpale",
  face: "sharp",
  hairStyle: "shoulder",
  hairColor: "black",
  eyeColor: "glow-crimson",
  fangStyle: "classic",
  clothing: "wrap",
};

export const CLOTHING: { id: CharacterAppearance["clothing"]; label: string }[] = [
  { id: "none", label: "None" },
  { id: "wrap", label: "Wrap" },
  { id: "hide", label: "Hide" },
];

export function colorById(list: ColorOption[], id: string, fallback: number): ColorOption {
  return list.find((item) => item.id === id) ?? { id, label: id, color: fallback };
}

/** Resting eyes stay human. Glow colors darken until feeding or combat. */
export function restingEyeColor(id: string): number {
  const eye = colorById(EYE_COLORS, id, 0x5a3a22);
  if (!eye.glow) return eye.color;
  if (id === "glow-gold") return 0x6a4a28;
  if (id === "glow-ice") return 0x4a5560;
  if (id === "glow-violet") return 0x4a3a52;
  return 0x4a2a22;
}

export function cloneAppearance(source: CharacterAppearance): CharacterAppearance {
  return { ...source };
}

export function sanitizeAppearance(raw: Partial<CharacterAppearance> | undefined): CharacterAppearance {
  const next = cloneAppearance(DEFAULT_APPEARANCE);
  if (!raw) return next;
  if (typeof raw.name === "string") next.name = raw.name.slice(0, 24);
  if (BODY_BUILDS.some((item) => item.id === raw.bodyBuild)) next.bodyBuild = raw.bodyBuild!;
  if (SKIN_TONES.some((item) => item.id === raw.skinTone)) next.skinTone = raw.skinTone!;
  if (FACE_SHAPES.some((item) => item.id === raw.face)) next.face = raw.face!;
  if (HAIR_STYLES.some((item) => item.id === raw.hairStyle)) next.hairStyle = raw.hairStyle!;
  if (HAIR_COLORS.some((item) => item.id === raw.hairColor)) next.hairColor = raw.hairColor!;
  if (EYE_COLORS.some((item) => item.id === raw.eyeColor)) next.eyeColor = raw.eyeColor!;
  if (FANG_STYLES.some((item) => item.id === raw.fangStyle)) next.fangStyle = raw.fangStyle!;
  if (CLOTHING.some((item) => item.id === raw.clothing)) next.clothing = raw.clothing as Clothing;
  return next;
}
