export interface ChapterDef {
  id: string;
  name: string;
  date: string;
  year: number;
  hint: string;
}

export const CHAPTERS: ChapterDef[] = [
  {
    id: "irhoud",
    name: "Jebel Irhoud",
    date: "About 300,000 years ago",
    year: -297974,
    hint: "",
  },
  {
    id: "blombos",
    name: "Blombos Cave",
    date: "About 75,000 years ago",
    year: -72974,
    hint: "",
  },
  {
    id: "shanidar",
    name: "Shanidar Cave",
    date: "About 60,000 years ago",
    year: -57974,
    hint: "",
  },
  {
    id: "lascaux",
    name: "Lascaux",
    date: "About 17,000 years ago",
    year: -14974,
    hint: "",
  },
  {
    id: "villages",
    name: "The first villages",
    date: "10,000 BC",
    year: -10000,
    hint: "",
  },
];

/** Dry ground used when a chapter begins. The same land stands in for each age. */
export const CHAPTER_START: { x: number; z: number }[] = [
  { x: 16.4, z: 2.2 },
  { x: -68, z: 32 },
  { x: 72, z: -56 },
  { x: 20, z: -8 },
  { x: 16.4, z: 2.2 },
];

const SKIP_KEY = "nightsire.skipTutorial";

export function tutorialSkipEnabled(): boolean {
  return localStorage.getItem(SKIP_KEY) === "yes";
}

export function setTutorialSkip(on: boolean): void {
  localStorage.setItem(SKIP_KEY, on ? "yes" : "no");
}

export interface TutorialSave {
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
}

export function emptyTutorial(): TutorialSave {
  return {
    chapter: 0,
    done: false,
    moved: false,
    crouched: false,
    fed: false,
    looted: false,
    menuOpened: false,
    sawTribe: false,
    hunted: false,
    painting: false,
  };
}

export class Tutorial {
  state = emptyTutorial();

  reset(save?: TutorialSave): void {
    this.state = save ? { ...emptyTutorial(), ...save } : emptyTutorial();
  }

  toSave(): TutorialSave {
    return { ...this.state };
  }

  current(): ChapterDef {
    return CHAPTERS[Math.min(this.state.chapter, CHAPTERS.length - 1)]!;
  }

  chapterComplete(): boolean {
    const chapter = this.state.chapter;
    if (chapter <= 0) return this.state.moved && this.state.crouched && this.state.fed;
    if (chapter === 1) return this.state.looted && this.state.menuOpened;
    if (chapter === 2) return this.state.sawTribe;
    if (chapter === 3) return this.state.hunted && this.state.painting;
    return true;
  }

  beginChapter(chapter: number): void {
    this.state.chapter = chapter;
    this.state.moved = false;
    this.state.crouched = false;
    this.state.fed = false;
    this.state.looted = false;
    this.state.menuOpened = false;
    this.state.sawTribe = false;
    this.state.hunted = false;
    this.state.painting = false;
  }
}
