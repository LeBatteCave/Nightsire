export type GameMode = "warning" | "title" | "creator" | "intro" | "playing" | "paused" | "era";

export type Clothing = "none" | "wrap" | "hide";

export type BodyBuild = "slender" | "balanced" | "powerful" | "gaunt";
export type FaceShape = "sharp" | "soft" | "ancient" | "noble";
export type HairStyle = "shaved" | "cropped" | "shoulder" | "wild" | "tied" | "long";
export type FangStyle = "subtle" | "classic" | "elongated" | "twin";

export interface CharacterAppearance {
  name: string;
  bodyBuild: BodyBuild;
  skinTone: string;
  face: FaceShape;
  hairStyle: HairStyle;
  hairColor: string;
  eyeColor: string;
  fangStyle: FangStyle;
  clothing: Clothing;
}

export interface PlayerSave {
  x: number;
  y: number;
  z: number;
  facing: number;
  health: number;
  blood: number;
  hunger: number;
}

export interface CameraSave {
  yaw: number;
  pitch: number;
}

export interface SaveGame {
  version: number;
  savedAt: string;
  character: CharacterAppearance;
  player: PlayerSave;
  camera: CameraSave;
  timeOfDay: number;
  progress: {
    xp: number;
    level: number;
    points: number;
    powers: string[];
    explored: string[];
  };
  tribes: {
    id: string;
    fear: number;
    reverence: number;
    population: number;
    stage: number;
    age: number;
    myth: string;
  }[];
  ages: {
    eraId: string;
    daysPassed: number;
    deeds: number;
    seenEra: string;
    year?: number;
  };
  tutorial?: {
    chapter: number;
    done: boolean;
    moved: boolean;
    crouched: boolean;
    fed: boolean;
    looted: boolean;
    menuOpened: boolean;
    sawTribe: boolean;
    hunted: boolean;
    painting: boolean;
  };
  camp?: {
    inventory: Record<string, number>;
    looted: string[];
    picked: string[];
    built: { id: string; x: number; z: number }[];
    destroyed?: string[];
    drops?: { id: string; item: string; x: number; z: number }[];
  };
}

export interface AnimState {
  speed: number;
  grounded: boolean;
  crouching: boolean;
  running: boolean;
  attacking?: boolean;
  attackPhase?: number;
  feeding?: boolean;
  dodging?: boolean;
  struck?: boolean;
}
