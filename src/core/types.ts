export type GameMode = "title" | "creator" | "intro" | "playing" | "paused" | "powers" | "turning" | "commands" | "bloodline" | "era";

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
    influence: number;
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
  bloodline: {
    companions: {
      id: string;
      name: string;
      x: number;
      z: number;
      facing: number;
      health: number;
      maxHealth: number;
      blood: number;
      xp: number;
      level: number;
      command: string;
      waitX: number;
      waitZ: number;
    }[];
  };
  ages: {
    eraId: string;
    daysPassed: number;
    seenEra: string;
  };
}

export interface AnimState {
  speed: number;
  grounded: boolean;
  crouching: boolean;
  running: boolean;
  attacking?: boolean;
  feeding?: boolean;
  dodging?: boolean;
}
