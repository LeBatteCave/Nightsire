import "./styles.css";
import { Game } from "./game/Game";

const canvas = document.querySelector<HTMLCanvasElement>("#game-canvas");
const ui = document.querySelector<HTMLElement>("#ui-root");

if (!canvas || !ui) {
  throw new Error("Nightsire could not find its canvas.");
}

const game = new Game(canvas, ui);
game.start();
