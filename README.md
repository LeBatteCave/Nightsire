# Nightsire

Nightsire is a stylized 3D browser game. You play the first vampire, near the beginning of time, before humans have fully become human.

This build covers the foundations and the character creator: title screen, third-person movement, a small night landscape, save and load, and a custom vampire you shape before play.

## Play

You need [Node.js](https://nodejs.org/) 20 or newer.

```bash
npm install
npm run dev
```

Then open the local address Vite prints (usually `http://127.0.0.1:5173`).

To make a static build:

```bash
npm run build
npm run preview
```

The built files are in `dist/` and can be hosted as a static site.

## Controls

| Action | Control |
| --- | --- |
| Move | W A S D or arrow keys |
| Look | Mouse (click the game to capture the mouse) |
| Run | Hold Shift |
| Jump | Space |
| Crouch | Hold Ctrl or C |
| Pause | Esc |
| Turn the character in the creator | Drag on the preview |

Phone and touch controls are planned later. Input is kept in its own module so that can be added without rewriting movement.

## Save

Pause and choose **Save**, or return to the title (that also saves). **Continue** on the title screen loads the last save from this browser.

## Project layout

- `src/game` — game flow
- `src/input` — keyboard and mouse, ready for a later touch source
- `src/character` — appearance model and movement
- `src/world` — terrain and landscape
- `src/save` — versioned browser save
- `src/ui` — title, creator, pause, HUD
- `ROADMAP.md` — the eight planned steps
- `CREDITS.md` — libraries and licenses
