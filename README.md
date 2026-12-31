# Nightsire

Nightsire is a stylized 3D browser game. You play the first vampire, near the beginning of time, before humans have fully become human.

This build includes an 18+ warning, the title screen, character creator, the Year 0 origin, a prehistoric open world, vampire survival, tribes, and the ages. The first vampire looks human until feeding or combat. Blood hunger drains over time, faster when running or fighting. Sunlight damage is turned off for now. The day and night cycle still runs. In the story the sun is deadly; the crimson crystal keeps a safe space around it.

The game is for adults. It includes blood, gore, violence, and non-sexual nudity. The warning is remembered in this browser. Pause has Blood & gore (Full or Reduced, default Full) and Nudity (On or Off, default On). Children in the camps always wear a hide wrap.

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
| Gather or search a tent | G |
| Game menu | Tab or I. Controller: Xbox View, or PS5 touchpad or Create. A Menu button is also on screen. |
| Pause | Esc. Controller: Start or Options |
| Skip the origin scene | Space or Esc. Controller: A |
| Turn the character in the creator | Drag on the preview |
| Preview the feeding look | The Feeding look toggle in the character creator |

Mouse look does not depend on mouse capture. Dragging always turns the camera.

A controller also works: left stick moves, right stick looks, A / Cross jumps, B / Circle crouches, L3 or R2 runs, Square / X attacks, Triangle / Y feeds, L1 dodges, R1 gathers, Xbox View or the PS5 touchpad opens the game menu, and Start / Options pauses. The game menu has Inventory, Leveling, and Camp building. The pause menu has Save, Settings, and Quit. Menus and the character creator can be used with the controller.

Phone and touch controls are planned later. Input is kept in its own module so that can be added without rewriting movement.

## World

The land is larger than the first test map: hills, valleys, cliffs, forests, rivers, lakes, and caves you can walk into. A full cycle lasts 60 real minutes: about 20 minutes of daylight, including dawn and dusk, and about 40 minutes of night. Those lengths live in `DAY_NIGHT` in `src/world/DayNight.ts`. New games start at night. Sunlight does not drain health in this build.

A new game begins in Year 0. After the character creator, a short scene shows a crimson crystal fall from the sky and crush a village at the center of the map. Everyone there dies except the player character. A red mist leaves the crystal, drifts among animals and plants, and when the character makes a sound the mist enters them. The scene can be skipped. Play then starts beside the crystal, in the destroyed village. The crystal stays at the center of the map, on dry ground, with walkable paths out to the rest of the land. A bubble of 13.9 m surrounds it. From outside the bubble looks like nothing. Only you can enter. Beasts and tribe members stay outside. Inside, you are safe from the sun, and a faint edge shows where that safety ends. Building is allowed only inside that bubble, except the sleeping fur, which can be placed anywhere. Older saves keep the place where you saved.

You look like an ordinary human. Fangs stay tucked away and the eyes do not glow until you feed, claw, take a hit, or a hostile creature or tribe member is fighting you. The eyes fade into the glow you chose, and the fangs extend. About 2.5 seconds after feeding or combat ends, the fangs retract and the glow fades. The character creator still lets you choose fang style and eye glow color, and a toggle previews that feeding look. Saves keep the fang style and eye glow you chose.

Blood is hunger. It drains slowly while you stand, and faster while you run, claw, or dodge. When blood is low you move slower. At zero, health starts to fall. Crouch to sneak closer. Deer, boar, and proto-humans can be fed on if they have not noticed you. Wolves and cave bears fight back, and must be brought down first. Proto-human tribes live in camps of four sizes: Solo, Small, Medium, and Large. A tribe of 6 is Medium. River camp is Solo, West camp is Small, East camp is Medium, and Hollow camp is Large. Each camp has one tent for every two people, and an extra person gets their own tent. Tents can hold scarce loot. Press F near a tent to claw it; four hits break it, the noise can wake the camp, and any loot falls on the ground. Stones and dropped loot can be picked up with G. Press I to open the inventory and build. They gather and hunt by day and sleep around their fires at night. Each tribe remembers Fear and Reverence. Feeding on them raises fear. Killing beasts near them raises reverence. Being seen attacking or feeding near a camp raises both fear and a little reverence. They may flee, hide, fight with spears, or leave an offering. Over time they gain better tools, more shelters, and a totem, and their numbers can grow or shrink. Walk near a camp to see the tribe panel.

Feeding, hunting, fighting, and exploring new ground earn experience. A level-up is announced. Levels unlock nothing yet. New powers can be added later, one at a time.

Time moves through ages: the Dawn era, the Stone tools era, the Fire and tribes era, and the First villages era. Days passed and your deeds both push the next age forward. Deeds are feeding on tribe members and bringing down wolves or bears. Each age changes tools, clothing, shelters, and camps. Later camps grow into villages with huts and palisades. Watchmen walk at night with torches, and shamans hold rites for you or against you. Tribes remember you as a night god, a night demon, or an uneasy spirit. When an age turns, a title card tells you. Pause shows the current age.

## Save

Pause and choose **Save**, or return to the title (that also saves). **Continue** loads the last save from this browser, including position, hunger, time of day, level, the tribes, and the current age. Older saves are upgraded automatically. They keep the saved position, and they drop removed powers, Influence, and fledglings. The crystal and its bubble are part of the world, so a continued game still finds them.

Pause, then Settings, has Graphics (Low, Medium, or High), Blood & gore, and Nudity. If no graphics choice is saved, a smaller computer starts on Low and otherwise on Medium. These choices are remembered in this browser.

## Project layout

- `src/game` — game flow
- `src/input` — keyboard and mouse, ready for a later touch source
- `src/character` — appearance model and movement
- `src/world` — chunked terrain, caves, sky, and sunlight
- `src/creatures` — wildlife, proto-humans, and the camp
- `src/survival` — hunger and sound cues
- `src/progress` — experience and levels, with an empty power registry
- `src/tribes` — proto-human camps, routines, and attitudes
- `src/ages` — era data, day count, deeds, and age changes
- `src/origin` — the crimson crystal, the Year 0 scene, and the bubble
- `src/save` — versioned browser save
- `src/ui` — title, creator, pause, HUD
- `ROADMAP.md` — the eight planned steps
- `CREDITS.md` — libraries and licenses
