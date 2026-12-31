export type QualityLevel = "low" | "medium" | "high";

export interface QualitySettings {
  level: QualityLevel;
  pixelRatio: number;
  shadows: boolean;
  shadowSize: number;
  bloom: boolean;
  ssao: boolean;
  dof: boolean;
  grain: boolean;
  grass: number;
  waterReflect: boolean;
  godRays: boolean;
}

const KEY = "nightsire.quality";

export const QUALITY: Record<QualityLevel, QualitySettings> = {
  low: {
    level: "low",
    pixelRatio: 1,
    shadows: false,
    shadowSize: 512,
    bloom: false,
    ssao: false,
    dof: false,
    grain: false,
    grass: 0,
    waterReflect: false,
    godRays: false,
  },
  medium: {
    level: "medium",
    pixelRatio: 1,
    shadows: true,
    shadowSize: 512,
    bloom: true,
    ssao: false,
    dof: false,
    grain: true,
    grass: 28,
    waterReflect: true,
    godRays: false,
  },
  high: {
    level: "high",
    pixelRatio: 1.25,
    shadows: true,
    shadowSize: 1024,
    bloom: true,
    ssao: true,
    dof: true,
    grain: true,
    grass: 56,
    waterReflect: true,
    godRays: true,
  },
};

export function loadQuality(): QualityLevel {
  const raw = localStorage.getItem(KEY);
  if (raw === "low" || raw === "medium" || raw === "high") return raw;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  if (cores <= 4 || memory <= 4) return "low";
  return "medium";
}

export function saveQuality(level: QualityLevel): void {
  localStorage.setItem(KEY, level);
}
