# Nightsire

Nightsire is a stylized 3D browser game. You play the first vampire, near the beginning of time, before humans have fully become human.

This build includes the title screen, character creator, a prehistoric open world, and vampire survival. Blood hunger drains over time, faster when running or fighting. Animals and a few proto-humans wander the land. Sunlight damage is turned off for now. The day and night cycle still runs.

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
| Move | W A S D |
| Look | Hold the left or right mouse button and drag. If the browser allows it, clicking can also capture the mouse. |
| Turn | Q / E, or the arrow keys |
| Run | Hold Shift |
| Jump | Space |
| Crouch / sneak | Hold Ctrl or C |
| Claw attack | F |
| Feed | R, when close to prey |
| Dodge | X or Alt |
| Pause | Esc |
| Turn the character in the creator | Drag on the preview |

Mouse look does not depend on mouse capture. Dragging always turns the camera.

A controller also works: left stick moves, right stick looks, A / Cross jumps, B / Circle crouches, L3 or R2 runs, Square / X attacks, Triangle / Y feeds, L1 dodges, and Start / Options pauses. Menus and the character creator can be used with the controller.

Phone and touch controls are planned later. Input is kept in its own module so that can be added without rewriting movement.

## World

The land is larger than the first test map: hills, valleys, cliffs, forests, rivers, lakes, and caves you can walk into. A full day lasts about four minutes. New games start at night. Sunlight does not drain health in this build.

Blood is hunger. It drains slowly while you stand, and faster while you run, claw, or dodge. When blood is low you move slower. At zero, health starts to fall. Crouch to sneak closer. Deer, boar, and proto-humans can be fed on if they have not noticed you. Wolves and cave bears fight back, and must be brought down first. A camp of proto-humans sits southeast of the start.

## Save

Pause and choose **Save**, or return to the title (that also saves). **Continue** loads the last save from this browser, including position, hunger, and time of day. Older saves are upgraded automatically.

The pause menu also has a Graphics setting: Low, Medium, or High. Medium is the default. The choice is remembered in this browser.

## Project layout

- `src/game` — game flow
- `src/input` — keyboard and mouse, ready for a later touch source
- `src/character` — appearance model and movement
- `src/world` — chunked terrain, caves, sky, and sunlight
- `src/creatures` — wildlife, proto-humans, and the camp
- `src/survival` — hunger and sound cues
- `src/save` — versioned browser save
- `src/ui` — title, creator, pause, HUD
- `ROADMAP.md` — the eight planned steps
- `CREDITS.md` — libraries and licenses
