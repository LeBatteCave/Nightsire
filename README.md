# Nightsire

Nightsire is a stylized 3D browser game. You play the first vampire, near the beginning of time, before humans have fully become human.

This build includes the title screen, character creator, the Year 0 origin, a prehistoric open world, vampire survival, tribes, a bloodline, and the ages. The first vampire looks human until feeding or combat. Blood hunger drains over time, faster when running or fighting. Sunlight damage is turned off for now, for you and for fledglings. The day and night cycle still runs. In the story the sun is deadly; the crashed ship keeps a safe space around it.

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
| Bloodline commands | T, then Follow, Wait, Hunt, Guard, or Attack. 1–5 also give those orders |
| Bloodline panel | H |
| Pause | Esc |
| Skip the origin scene | Space or Esc. Controller: A |
| Turn the character in the creator | Drag on the preview |
| Preview the feeding look | The Feeding look toggle in the character creator |

Mouse look does not depend on mouse capture. Dragging always turns the camera.

A controller also works: left stick moves, right stick looks, A / Cross jumps, B / Circle crouches, L3 or R2 runs, Square / X attacks, Triangle / Y feeds, L1 dodges, R1 dashes, R3 carries, L2 opens bloodline commands, D-pad up toggles night eyes, D-pad down toggles senses, Select / Share opens powers, and Start / Options pauses. Menus, powers, commands, the bloodline panel, and the character creator can be used with the controller.

Phone and touch controls are planned later. Input is kept in its own module so that can be added without rewriting movement.

## World

The land is larger than the first test map: hills, valleys, cliffs, forests, rivers, lakes, and caves you can walk into. A full day lasts about four minutes. New games start at night. Sunlight does not drain health in this build.

A new game begins in Year 0. After the character creator, a short scene shows a small ship crash into a village at the center of the map. A red mist leaves the craft, and when the character makes a sound the mist enters them. The scene can be skipped. Play then starts beside the ship, in the burnt village. The ship stays at the center of the map. A bubble about the size of a small house surrounds it. From outside the bubble looks like nothing. Only you can enter. Beasts, tribe members, and fledglings stay outside. Inside, you are safe from the sun, and a faint edge shows where that safety ends. Older saves keep the place where you saved.

You look like an ordinary human. Fangs stay tucked away and the eyes do not glow until you feed, claw, take a hit, or a hostile creature or tribe member is fighting you. The eyes fade into the glow you chose, and the fangs extend. About 2.5 seconds after feeding or combat ends, the fangs retract and the glow fades. The character creator still lets you choose fang style and eye glow color, and a toggle previews that feeding look. Fledglings use the proto-human model, which has no fangs or glowing eyes, so their look does not change. Saves keep the fang style and eye glow you chose.

Blood is hunger. It drains slowly while you stand, and faster while you run, claw, or dodge. When blood is low you move slower. At zero, health starts to fall. Crouch to sneak closer. Deer, boar, and proto-humans can be fed on if they have not noticed you. Wolves and cave bears fight back, and must be brought down first. Three proto-human tribes live in camps: River camp southeast of the start, West camp, and East camp. They gather and hunt by day and sleep around their fires at night. Each tribe remembers Fear and Reverence. Feeding on them raises fear. Killing beasts near them, using powers where they can see, and your Influence raise reverence. They may flee, hide, fight with spears, or leave an offering. Over time they gain better tools, more shelters, and a totem, and their numbers can grow or shrink. Walk near a camp to see the tribe panel.

Feeding, hunting, fighting, and exploring new ground earn experience. A level-up gives a power point. Open Powers to learn Strength, Speed, Night vision, or Senses. Influence grows when you feed on proto-humans, spare a downed proto-human, or bring down a wolf or bear. Night eyes and senses drain blood while they are on.

The bloodline opens at level 2 and Influence 10. Feed on a tribe member, then choose to turn them instead of draining them. A fledgling rises with a primitive name you can change. They follow, wait, hunt, guard, or attack on your order. Each has health and their own blood hunger, and they hunt and feed themselves when they can. They level slowly and can die. How many you may keep grows with your level. Turning someone raises that tribe's Fear and Reverence. Walk with fledglings to see them listed; press H for the bloodline panel.

Time moves through ages: the Dawn era, the Stone tools era, the Fire and tribes era, and the First villages era. Days passed and your Influence both push the next age forward. Each age changes tools, clothing, shelters, and camps. Later camps grow into villages with huts and palisades. Watchmen walk at night with torches, and shamans hold rites for you or against you. Tribes remember you as a night god, a night demon, or an uneasy spirit. When an age turns, a title card tells you. Pause shows the current age.

## Save

Pause and choose **Save**, or return to the title (that also saves). **Continue** loads the last save from this browser, including position, hunger, time of day, level, powers, influence, the tribes, your bloodline, and the current age. Older saves are upgraded automatically, and they keep the saved position. The ship and its bubble are part of the world, so a continued game still finds them.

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
- `src/bloodline` — turning, fledglings, and their orders
- `src/ages` — era data, day count, and age changes
- `src/origin` — the crashed ship, the Year 0 scene, and the bubble
- `src/save` — versioned browser save
- `src/ui` — title, creator, pause, HUD
- `ROADMAP.md` — the eight planned steps
- `CREDITS.md` — libraries and licenses
