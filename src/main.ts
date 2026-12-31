import "./styles.css";
import { Game } from "./game/Game";
import { loadWorldTextures } from "./world/Textures";

const canvas = document.querySelector<HTMLCanvasElement>("#game-canvas");
const ui = document.querySelector<HTMLElement>("#ui-root");

if (!canvas || !ui) {
  throw new Error("Nightsire could not find its canvas.");
}

await loadWorldTextures();
const game = new Game(canvas, ui);
game.start();
