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
| Powers | Tab or P |
| Night eyes | N, after learning Night vision |
| Senses | V, after learning Senses |
| Carry and throw | G, after learning Carry and throw |
| Burst dash | B, after learning Burst dash |
| Pause | Esc |
| Turn the character in the creator | Drag on the preview |

Mouse look does not depend on mouse capture. Dragging always turns the camera.

A controller also works: left stick moves, right stick looks, A / Cross jumps, B / Circle crouches, L3 or R2 runs, Square / X attacks, Triangle / Y feeds, L1 dodges, R1 dashes, R3 carries, D-pad up toggles night eyes, D-pad down toggles senses, Select / Share opens powers, and Start / Options pauses. Menus, powers, and the character creator can be used with the controller.

Phone and touch controls are planned later. Input is kept in its own module so that can be added without rewriting movement.

## World

The land is larger than the first test map: hills, valleys, cliffs, forests, rivers, lakes, and caves you can walk into. A full day lasts about four minutes. New games start at night. Sunlight does not drain health in this build.

Blood is hunger. It drains slowly while you stand, and faster while you run, claw, or dodge. When blood is low you move slower. At zero, health starts to fall. Crouch to sneak closer. Deer, boar, and proto-humans can be fed on if they have not noticed you. Wolves and cave bears fight back, and must be brought down first. Three proto-human tribes live in camps: River camp southeast of the start, West camp, and East camp. They gather and hunt by day and sleep around their fires at night. Each tribe remembers Fear and Reverence. Feeding on them raises fear. Killing beasts near them, using powers where they can see, and your Influence raise reverence. They may flee, hide, fight with spears, or leave an offering. Over time they gain better tools, more shelters, and a totem, and their numbers can grow or shrink. Walk near a camp to see the tribe panel.

Feeding, hunting, fighting, and exploring new ground earn experience. A level-up gives a power point. Open Powers to learn Strength, Speed, Night vision, or Senses. Influence grows when you feed on proto-humans, spare a downed proto-human, or bring down a wolf or bear. Night eyes and senses drain blood while they are on.

## Save

Pause and choose **Save**, or return to the title (that also saves). **Continue** loads the last save from this browser, including position, hunger, time of day, level, powers, influence, and the tribes. Older saves are upgraded automatically.

The pause menu also has a Graphics setting: Low, Medium, or High. Medium is the default. The choice is remembered in this browser.

## Project layout

- `src/game` — game flow
- `src/input` — keyboard and mouse, ready for a later touch source
- `src/character` — appearance model and movement
- `src/world` — chunked terrain, caves, sky, and sunlight
- `src/creatures` — wildlife, proto-humans, and the camp
- `src/survival` — hunger and sound cues
- `src/progress` — experience, powers, and influence
- `src/tribes` — proto-human camps, routines, and attitudes
- `src/save` — versioned browser save
- `src/ui` — title, creator, pause, HUD
- `ROADMAP.md` — the eight planned steps
- `CREDITS.md` — libraries and licenses
