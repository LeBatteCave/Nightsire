import "./styles.css";
import { Game } from "./game/Game";
import { loadWorldTextures } from "./world/Textures";
import { loadModels } from "./assets/Models";

const canvas = document.querySelector<HTMLCanvasElement>("#game-canvas");
const ui = document.querySelector<HTMLElement>("#ui-root");

if (!canvas || !ui) {
  throw new Error("Nightsire could not find its canvas.");
}

await Promise.all([loadWorldTextures(), loadModels()]);
const game = new Game(canvas, ui);
game.start();
