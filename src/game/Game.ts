import * as THREE from "three";
import { FollowCamera } from "../camera/FollowCamera";
import { CharacterController } from "../character/CharacterController";
import { CharacterModel } from "../character/CharacterModel";
import type { CharacterAppearance, GameMode, SaveGame } from "../core/types";
import { cloneAppearance, DEFAULT_APPEARANCE } from "../data/appearance";
import { GamepadInput, type PadFrame } from "../input/Gamepad";
import { KeyboardMouseInput, type ActionState } from "../input/Input";
import { loadSave, SAVE_VERSION, writeSave } from "../save/SaveSystem";
import { CharacterCreator } from "../ui/CharacterCreator";
import { HUD } from "../ui/HUD";
import { PauseMenu } from "../ui/PauseMenu";
import { MenuNav } from "../ui/MenuNav";
import { TitleScreen } from "../ui/TitleScreen";
import { PostFX } from "../render/PostFX";
import { loadQuality, QUALITY, saveQuality, type QualityLevel } from "../render/Quality";
import { SPAWN, terrainHeight } from "../world/Height";
import { cycleSeconds } from "../world/DayNight";
import { SkyCycle, type SkyState } from "../world/SkyCycle";
import { NEW_GAME_TIME, setSunlightDamageEnabled, SUNLIGHT_DAMAGE_ENABLED } from "../world/Rules";
import { insideBubble, CRYSTAL_SPAWN } from "../origin/CrystalSite";
import { OriginIntro } from "../origin/Intro";
import { Atmosphere } from "../world/Atmosphere";
import { sunlightExposure, type ShelterKind } from "../world/Sunlight";
import { World } from "../world/World";
import { Wildlife } from "../creatures/Wildlife";
import { AudioCues } from "../survival/AudioCues";
import { hungerLabel } from "../survival/Hunger";
import { Progress } from "../progress/Progress";
import { CHUNK_SIZE } from "../world/Height";
import { Tribes } from "../tribes/Tribes";
import { Ages } from "../ages/Eras";
import { formatYear, yearForLevel } from "../ages/YearCurve";
import { CHAPTER_START, CHAPTERS, setTutorialSkip, Tutorial, tutorialSkipEnabled } from "../tutorial/Chapters";
import { CAVES, cavePoint } from "../world/Caves";
import { EraCard } from "../ui/EraCard";
import { AgeGate } from "../ui/AgeGate";
import { Gore } from "../survival/Gore";
import { acknowledgeAge, ageAcknowledged, loadGore, loadNudity, saveGore, saveNudity, type GoreLevel } from "../settings/Content";
import { CampLife } from "../camp/CampLife";
import { GameMenu } from "../ui/GameMenu";

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly worldScene = new THREE.Scene();
  private readonly creatorScene = new THREE.Scene();
  private readonly worldCamera: THREE.PerspectiveCamera;
  private readonly creatorCamera: THREE.PerspectiveCamera;
  private readonly follow: FollowCamera;
  private readonly input = new KeyboardMouseInput();
  private readonly pad = new GamepadInput();
  private readonly menuNav = new MenuNav();
  private usingGamepad = false;
  private lastTime = performance.now();
  private mode: GameMode = "title";
  private appearance = cloneAppearance(DEFAULT_APPEARANCE);
  private playerModel: CharacterModel | null = null;
  private playerLight: THREE.PointLight | null = null;
  private controller: CharacterController | null = null;
  private previewModel: CharacterModel;
  private previewYaw = 0.4;
  private draggingPreview = false;
  private lastPointerX = 0;
  private titleTime = 0;
  private title: TitleScreen;
  private creator: CharacterCreator;
  private pause: PauseMenu;
  private hud: HUD;
  private readonly progress = new Progress();
  private running = false;
  private readonly world = new World();
  private sky: SkyCycle;
  private skyState: SkyState | null = null;
  private shelter: ShelterKind = "night";
  private sunLight: THREE.DirectionalLight;
  private quality: QualityLevel = loadQuality();
  private worldFX: PostFX;
  private creatorFX: PostFX;
  private fxTime = 0;
  private readonly wildlife = new Wildlife(this.world);
  private readonly tribes = new Tribes(this.world);
  private readonly campLife = new CampLife();
  private inventory!: GameMenu;
  private padKind: "keyboard" | "xbox" | "ps5" | "pad" = "keyboard";
  private readonly ages = new Ages();
  private readonly tutorial = new Tutorial();
  private chapterCard = false;
  private chapterStart = { x: 0, z: 0 };
  private painting: THREE.Group | null = null;
  private paintingAt = { x: 0, z: 0 };
  private lastLevel = 1;
  private eraCard: EraCard;
  private ageGate: AgeGate;
  private readonly gore = new Gore();
  private readonly atmosphere = new Atmosphere();
  private goreLevel = loadGore();
  private nudity = loadNudity();
  private intro: OriginIntro | null = null;
  private introActor: CharacterModel | null = null;
  private introOverlay: HTMLElement;
  private yearMark: HTMLElement;
  private readonly audio = new AudioCues();
  private feedPrompt = "";
  private tribePanel = "";
  private causeTimer = 0;
  private vampireHold = 0;
  private previewFeeding = false;
  private faceHold = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = QUALITY[this.quality].shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.45;

    this.worldCamera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 340);
    this.creatorCamera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 40);
    this.follow = new FollowCamera(this.worldCamera);

    this.sunLight = this.buildWorld();
    this.buildCreator();
    this.worldFX = new PostFX(this.renderer, this.worldScene, this.worldCamera);
    this.creatorFX = new PostFX(this.renderer, this.creatorScene, this.creatorCamera);
    this.world.update(SPAWN.x, SPAWN.z);
    this.worldScene.add(this.world.chunks.group);
    this.worldScene.add(this.wildlife.group);
    this.worldScene.add(this.tribes.group);
    this.worldScene.add(this.campLife.group);
    this.worldScene.add(this.world.crystal.group);
    this.worldScene.add(this.gore.group);
    this.worldScene.add(this.atmosphere.group);
    this.gore.level = this.goreLevel;
    this.tribes.setNudity(this.nudity);
    this.wildlife.setVisible(false);
    this.tribes.setVisible(false);
    this.sky = new SkyCycle(this.worldScene, this.sunLight, this.hemiLight);

    this.previewModel = new CharacterModel(this.appearance);
    this.previewModel.root.position.set(0, 0.18, 0);
    this.creatorScene.add(this.previewModel.root);

    this.title = new TitleScreen(
      uiRoot,
      () => this.openCreator(),
      () => this.continueGame(),
    );
    this.creator = new CharacterCreator(
      uiRoot,
      this.appearance,
      (next) => this.applyPreview(next),
      (feeding) => this.setPreviewFeeding(feeding),
      () => this.showTitle(),
      (next) => this.beginNewGame(next),
    );
    this.pause = new PauseMenu(
      uiRoot,
      () => this.resume(),
      () => this.saveGame(),
      () => this.quitToTitle(),
      (level) => this.setQuality(level),
      (level) => this.setGore(level),
      (on) => this.setNudity(on),
      (on) => this.setSkipTutorial(on),
      () => this.skipChapter(),
    );
    this.pause.setQuality(this.quality);
    this.pause.setGore(this.goreLevel);
    this.pause.setNudity(this.nudity);
    this.pause.setSkipTutorial(tutorialSkipEnabled());
    this.ageGate = new AgeGate(uiRoot, () => this.acceptAge());
    this.eraCard = new EraCard(uiRoot, () => this.closeEraCard());
    this.canvas.tabIndex = 0;
    this.canvas.addEventListener("pointerdown", () => this.canvas.focus());
    this.hud = new HUD(uiRoot, () => this.toggleGameMenu());
    this.inventory = new GameMenu(
      uiRoot,
      this.campLife,
      this.progress,
      (recipe) => {
        if (!this.controller) return;
        const message = this.campLife.craft(recipe, this.controller.position.x + 1.4, this.controller.position.z);
        this.progress.show(message);
      },
      () => `${formatYear(this.ages.year)} · ${this.ages.current().name}`,
    );
    this.buildPainting();
    this.introOverlay = document.createElement("div");
    this.introOverlay.className = "intro-overlay";
    this.introOverlay.hidden = true;
    this.yearMark = document.createElement("p");
    this.yearMark.className = "year-mark";
    this.yearMark.textContent = "Year 0";
    const skipHint = document.createElement("p");
    skipHint.className = "intro-skip";
    skipHint.textContent = "Space or Esc skips. Controller: A.";
    this.introOverlay.append(this.yearMark, skipHint);
    uiRoot.append(this.introOverlay);

    this.input.attach(canvas);
    this.bindEvents();
    if (ageAcknowledged()) this.showTitle();
    else this.showWarning();
    this.onResize();
    this.applyQuality();
    this.exposeDevTools();
  }

  private exposeDevTools(): void {
    if (!import.meta.env.DEV) return;
    const api = {
      setTime: (time: number) => this.sky.setTime(time),
      teleport: (x: number, z: number) => {
        if (!this.controller) return;
        const health = this.controller.health;
        const blood = this.controller.blood;
        this.controller.reset(x, 0, z, this.controller.facing, health, blood);
        this.world.update(x, z);
      },
      state: () => ({
        x: this.controller?.position.x ?? 0,
        z: this.controller?.position.z ?? 0,
        health: this.controller?.health ?? 0,
        timeOfDay: this.sky.timeOfDay,
        shelter: this.shelter,
        label: this.skyState?.label ?? "",
        yaw: this.follow.yaw,
        pitch: this.follow.pitch,
        previewYaw: this.previewYaw,
        y: this.controller?.position.y ?? 0,
        crouching: this.controller?.crouching ?? false,
        bodyY: this.playerModel ? this.playerModel.root.position.y : 0,
        blood: this.controller?.blood ?? 0,
        creatures: this.wildlife.summary(),
        progress: this.progress.toSave(),
        tribes: this.tribes.summary(),
        feeding: this.controller?.feeding ?? false,
        mode: this.mode,
        ages: this.ages.toSave(),
        era: this.ages.current().name,
        vampireLook: this.playerModel?.feedingLook ?? this.previewModel.feedingLook,
        attacking: this.controller?.attacking ?? false,
        struck: this.controller?.recentlyStruck ?? false,
        intro: this.intro ? { time: this.intro.time, done: this.intro.done, year: this.intro.yearShown } : null,
        bubble: this.controller ? insideBubble(this.controller.position.x, this.controller.position.z) : false,
        sunDamage: SUNLIGHT_DAMAGE_ENABLED,
        tutorial: this.tutorial.toSave(),
        year: this.ages.year,
        yearLabel: formatYear(this.ages.year),
      }),
      skipIntro: () => this.finishIntro(),
      setSunDamage: (enabled: boolean) => setSunlightDamageEnabled(enabled),
      placeBeast: (x: number, z: number) => this.wildlife.debugPlace("deer", x, z),
      faceView: () => {
        this.faceHold = 1.2;
        this.applyFaceView();
      },
      setBlood: (blood: number) => {
        if (this.controller) this.controller.blood = blood;
      },
      addXp: (amount: number) => this.progress.addXp(amount),
      addDeed: (amount: number) => this.ages.addDeed(amount),
      advanceDays: (amount: number) => {
        this.ages.advanceDays(amount);
        this.checkEra();
      },
      nearestHuman: () => this.tribes.nearestLiving(this.controller?.position.x ?? 0, this.controller?.position.z ?? 0),
      give: (id: string, amount = 1) => this.campLife.add(id as never, amount),
      craft: (id: string) => {
        if (!this.controller) return "";
        const recipe = this.campLife.recipe(id);
        if (!recipe) return "Unknown recipe.";
        return this.campLife.craft(recipe, this.controller.position.x + 1.4, this.controller.position.z);
      },
      skipChapter: () => this.skipChapter(),
      setChapter: (chapter: number) => this.setChapter(chapter),
      setSkipTutorial: (on: boolean) => this.setSkipTutorial(on),
      tents: () => this.campLife.tentSummary(),
      strikeTent: () => {
        if (!this.controller) return null;
        return this.campLife.strike(this.controller.position.x, this.controller.position.z);
      },
    };
    (window as unknown as { nightsire: typeof api }).nightsire = api;
  }

  private hemiLight!: THREE.HemisphereLight;

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  private buildWorld(): THREE.DirectionalLight {
    this.worldScene.background = new THREE.Color(0x07060c);
    this.worldScene.fog = new THREE.FogExp2(0x0c0a12, 0.006);

    this.hemiLight = new THREE.HemisphereLight(0x8ea0c4, 0x2a1c16, 0.7);
    this.worldScene.add(this.hemiLight);

    const sun = new THREE.DirectionalLight(0xfff1d2, 1.1);
    sun.position.set(-18, 28, -12);
    sun.castShadow = true;
    sun.shadow.radius = 2.5;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 120;
    sun.shadow.camera.left = -50;
    sun.shadow.camera.right = 50;
    sun.shadow.camera.top = 50;
    sun.shadow.camera.bottom = -50;
    this.worldScene.add(sun);
    this.worldScene.add(sun.target);

    this.playerLight = new THREE.PointLight(0xe8d2b0, 0.28, 7, 1.8);
    this.worldScene.add(this.playerLight);
    return sun;
  }

  private buildCreator(): void {
    this.creatorScene.background = new THREE.Color(0x120e14);
    this.creatorScene.fog = new THREE.Fog(0x120e14, 8, 18);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(2.4, 24),
      new THREE.MeshStandardMaterial({ color: 0x1a1416, roughness: 0.9, flatShading: true }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.creatorScene.add(floor);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 1.0, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: 0x2a2224, roughness: 0.85, flatShading: true }),
    );
    pedestal.position.y = 0.09;
    pedestal.receiveShadow = true;
    pedestal.castShadow = true;
    this.creatorScene.add(pedestal);

    this.creatorScene.add(new THREE.HemisphereLight(0xb0b6cc, 0x2a1818, 1.05));
    const key = new THREE.DirectionalLight(0xfff1de, 1.8);
    key.position.set(2.2, 3.6, 3.4);
    key.castShadow = true;
    this.creatorScene.add(key);
    const rim = new THREE.DirectionalLight(0xc04058, 0.9);
    rim.position.set(-2.6, 2.4, -2.2);
    this.creatorScene.add(rim);
    const face = new THREE.PointLight(0xffe6c8, 1.4, 6);
    face.position.set(0.4, 1.7, 1.8);
    this.creatorScene.add(face);

    this.creatorCamera.position.set(0, 1.2, 4.15);
    this.creatorCamera.lookAt(0, 1.02, 0);
  }

  private bindEvents(): void {
    window.addEventListener("resize", () => this.onResize());
    window.addEventListener("pointerdown", (event) => {
      if (this.mode !== "creator") return;
      if (event.button !== 0 && event.button !== 2) return;
      if (event.target instanceof Element && event.target.closest("button, input, .creator-panel, .creator-header, .creator-actions")) {
        return;
      }
      this.draggingPreview = true;
      this.lastPointerX = event.clientX;
    });
    window.addEventListener("pointerup", () => {
      this.draggingPreview = false;
    });
    window.addEventListener("pointermove", (event) => {
      if (this.mode !== "creator") return;
      const held = (event.buttons & 1) !== 0 || (event.buttons & 2) !== 0;
      if (!this.draggingPreview && !held) return;
      if (event.target instanceof Element && event.target.closest("button, input, .creator-panel")) return;
      this.draggingPreview = true;
      const dx = event.clientX - this.lastPointerX;
      this.lastPointerX = event.clientX;
      if (dx !== 0) this.previewYaw += dx * 0.01;
    });
    document.addEventListener("pointerlockchange", () => {
      // Escape releases pointer lock in most browsers. Pause only if play was using lock.
      if (this.mode === "playing" && document.pointerLockElement !== this.canvas) {
        if (this.input.consumePause()) this.pauseGame();
      }
    });
  }

  private frame(): void {
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    const pad = this.pad.poll();
    const pausedAtStart = this.mode === "paused";
    if (pad.using) this.usingGamepad = true;
    this.handleMenuPad(pad);
    if (this.mode === "warning" || this.mode === "title") this.updateTitle(dt);
    if (this.mode === "creator") this.updateCreator(dt, pad);
    if (this.mode === "intro") this.updateIntro(dt, pad);
    if (this.mode === "playing") this.updatePlaying(dt, pad);
    else if (this.mode === "intro") {
      // Skip is handled in updateIntro.
    } else if (this.mode === "era") {
      const menu = this.input.poll();
      if (
        this.input.consumePause() ||
        this.input.consumeJump() ||
        pad.confirmPressed ||
        pad.jumpPressed ||
        pad.backPressed ||
        pad.pausePressed ||
        menu.feed
      ) {
        this.closeEraCard();
      }
    } else {
      this.input.poll();
      if (this.mode === "paused" && this.input.consumePause()) this.resume();
      else this.input.consumePause();
      this.input.consumeJump();
    }
    if (pausedAtStart && this.mode === "paused" && pad.pausePressed) this.resume();
    this.fxTime += dt;
    this.world.tick(dt);
    if (this.mode === "paused" || this.mode === "era") {
      this.updateSky(0, false);
      this.renderWorld();
    } else if (this.mode === "creator") {
      this.creatorFX.setTime(this.fxTime);
      this.creatorFX.render(this.creatorScene, this.creatorCamera);
    } else this.renderWorld();
  }

  private updateTitle(dt: number): void {
    this.titleTime += dt;
    this.world.update(0, 0);
    this.sky.setTime(NEW_GAME_TIME);
    this.updateSky(0, false);
    const radius = 28;
    const angle = this.titleTime * 0.05;
    const y = terrainHeight(Math.sin(angle) * radius, Math.cos(angle) * radius) + 10;
    this.worldCamera.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
    this.worldCamera.lookAt(0, 3, 0);
  }

  private updateCreator(dt: number, pad: PadFrame): void {
    if (pad.lookX !== 0) this.previewYaw += pad.lookX * dt * 2.2;
    else if (!this.draggingPreview) this.previewYaw += dt * 0.25;
    this.previewModel.root.rotation.y = this.previewYaw;
    this.previewModel.update(dt, { speed: 0, grounded: true, crouching: false, running: false });
    this.previewModel.updateReveal(dt);
  }

  private updatePlaying(dt: number, pad: PadFrame): void {
    if (this.inventory.open) {
      if (this.input.consumePause() || pad.pausePressed || pad.backPressed || this.input.consumeInventory() || pad.inventoryPressed) {
        this.inventory.setOpen(false);
        this.tickTutorial();
        return;
      }
      if (pad.navX !== 0) this.inventory.cycleTab(pad.navX > 0 ? 1 : -1);
      if (pad.navY !== 0) this.inventory.move(pad.navY > 0 ? 1 : -1);
      if (pad.confirmPressed) this.inventory.craftSelected();
      this.input.poll();
      this.tickTutorial();
      return;
    }
    if (this.input.consumeInventory() || pad.inventoryPressed) {
      this.inventory.setOpen(true, "inventory");
      this.tutorial.state.menuOpened = true;
      this.input.exitPointerLock();
      return;
    }
    if (this.input.consumePause() || pad.pausePressed) {
      this.pauseGame();
      return;
    }
    const state = this.mergePad(this.input.poll(), pad);
    if (pad.using) {
      this.usingGamepad = true;
      this.padKind = pad.kind;
    } else if (state.forward || state.back || state.left || state.right || state.lookX !== 0 || state.lookY !== 0) {
      this.usingGamepad = false;
      this.padKind = "keyboard";
    }
    const jump = this.input.consumeJump() || pad.jumpPressed;
    this.follow.applyLook(state.lookX, state.lookY);
    this.follow.applyLook(pad.lookX * 18, pad.lookY * 14);
    const keyLook = 420 * dt;
    if (state.turnLeft) this.follow.applyLook(-keyLook, 0);
    if (state.turnRight) this.follow.applyLook(keyLook, 0);
    if (state.lookUp) this.follow.applyLook(0, -keyLook * 0.7);
    if (state.lookDown) this.follow.applyLook(0, keyLook * 0.7);
    if (!this.controller || !this.playerModel) return;
    this.world.update(this.controller.position.x, this.controller.position.z);
    this.controller.update(dt, state, this.follow.yaw, jump);
    this.updateSky(dt, true);
    this.ages.advanceDays(dt / cycleSeconds());
    this.syncWorldYear();
    this.checkEra();
    if (this.mode !== "playing") return;
    this.tickTutorial();
    if (this.mode !== "playing") return;
    this.applySunlight(dt);
    if (this.input.consumeGather() || pad.gatherPressed) {
      if (this.nearPainting()) {
        this.tutorial.state.painting = true;
        this.progress.show("A red star falls. The figures run from a red mist.");
      } else {
        const found = this.campLife.interact(this.controller.position.x, this.controller.position.z);
        if (found) {
          this.progress.show(found);
          if (found.startsWith("Took ") || found.startsWith("Picked up") || found === "The tent is empty.") {
            this.tutorial.state.looted = true;
          }
        }
      }
    }
    const lootHint = this.nearPainting()
      ? "Press G to look at the painting"
      : this.campLife.hint(this.controller.position.x, this.controller.position.z);
    if (lootHint && !this.feedPrompt) this.feedPrompt = lootHint;
    this.updateSurvival(dt, state);
    this.follow.update(this.controller.position, this.controller.lookHeight(), dt);
    if (this.faceHold > 0) {
      this.faceHold = Math.max(0, this.faceHold - dt);
      this.applyFaceView();
    }
    if (this.playerLight) {
      this.playerLight.position.set(
        this.controller.position.x,
        this.controller.position.y + 2.1,
        this.controller.position.z,
      );
      const night = this.skyState?.isNight ?? true;
      this.playerLight.intensity = this.campLife.hasTorch() ? (night ? 1.6 : 0.4) : night ? 0.85 : 0.22;
    }
    this.atmosphere.update(
      dt,
      this.controller.position.x,
      this.controller.position.z,
      this.skyState?.isNight ?? true,
      !(this.skyState?.isNight ?? true),
    );
    this.world.crystal.setBubbleVisible(insideBubble(this.controller.position.x, this.controller.position.z));
    this.hud.update(
      this.appearance.name,
      this.controller.health,
      this.controller.blood,
      state.looking,
      this.skyState?.label ?? "Night",
      this.shelterLabel(),
      SUNLIGHT_DAMAGE_ENABLED && this.controller.burning,
      this.usingGamepad,
      this.padKind,
      hungerLabel(this.controller.blood),
      this.feedPrompt,
      this.causeTimer > 0 ? this.controller.damageCause : "",
      `Level ${this.progress.level} · ${formatYear(this.ages.year)} · ${this.ages.current().name}`,
      this.progress.notice,
      this.tribePanel,
    );
  }

  private updateSurvival(dt: number, state: ActionState): void {
    if (!this.controller) return;
    this.controller.applyHunger(dt);
    const result = this.wildlife.update(
      dt,
      {
        x: this.controller.position.x,
        y: this.controller.position.y,
        z: this.controller.position.z,
        facing: this.controller.facing,
        crouching: this.controller.crouching,
        running: this.controller.running,
        speed: this.controller.speed,
        dodging: this.controller.dodging,
      },
      state.attack,
      state.feed,
    );
    const tribe = this.tribes.update(
      dt,
      {
        x: this.controller.position.x,
        y: this.controller.position.y,
        z: this.controller.position.z,
        facing: this.controller.facing,
        crouching: this.controller.crouching,
        running: this.controller.running,
        speed: this.controller.speed,
        dodging: this.controller.dodging,
      },
      this.skyState?.isNight ?? true,
      state.attack && !result.hit,
      state.feed && !result.feeding && result.fedBlood <= 0,
    );
    if (state.attack || state.feed) this.tribes.noteSeen(this.controller.position.x, this.controller.position.z);
    if (state.attack && !result.hit && !tribe.hit) {
      const strike = this.campLife.strike(this.controller.position.x, this.controller.position.z);
      if (strike.hit) {
        this.progress.show(strike.message);
        if (strike.destroyed) this.hideBrokenTents();
        const woke = this.tribes.wakeFromNoise(this.controller.position.x, this.controller.position.z);
        if (woke) this.progress.show(woke);
      }
    }
    this.controller.feeding = result.feeding || tribe.feeding;
    this.feedPrompt = tribe.feedPrompt ?? result.feedPrompt ?? "";
    this.tribePanel = tribe.panel ?? "";
    if (tribe.panel) this.tutorial.state.sawTribe = true;
    if (tribe.playerDamage > 0) {
      this.controller.takeDamage(tribe.playerDamage, tribe.rite ? "Ward" : "Spear");
      this.audio.play("hurt");
    }
    if (tribe.rite) this.progress.show(tribe.rite);
    if (tribe.fedBlood > 0) {
      this.markBlood();
      this.controller.feed(tribe.fedBlood);
      this.progress.addXp(28);
      this.ages.addDeed(2);
      this.tutorial.state.fed = true;
      this.audio.play("feed");
    }
    if (tribe.hit) {
      this.progress.addXp(5);
      this.markBlood();
    }
    if (tribe.offeringBlood > 0) {
      this.controller.feed(tribe.offeringBlood);
      this.progress.show("The tribe left an offering.");
    }
    if (result.playerDamage > 0) {
      this.controller.takeDamage(result.playerDamage, "Wounded");
      this.audio.play("hurt");
    }
    if (result.fedBlood > 0) {
      this.markBlood();
      this.controller.feed(result.fedBlood);
      this.progress.addXp(28);
      if (result.fedKind === "proto") this.ages.addDeed(2);
      this.tutorial.state.fed = true;
      this.audio.play("feed");
    } else if (result.cue === "hit") this.audio.play("hit");
    if (result.hit) {
      this.progress.addXp(5);
      this.markBlood();
      if (this.goreLevel === "full") this.markBlood();
    }
    for (const kind of result.downed) {
      this.progress.addXp(16);
      if (kind === "wolf" || kind === "bear") {
        this.ages.addDeed(1);
        this.tutorial.state.hunted = true;
        this.tribes.noteBeastKilled(this.controller.position.x, this.controller.position.z);
      }
    }
    this.progress.visit(`${Math.floor(this.controller.position.x / CHUNK_SIZE)},${Math.floor(this.controller.position.z / CHUNK_SIZE)}`);
    this.progress.tick(dt);
    this.gore.update(dt);
    this.playerModel?.fadeBlood(dt, this.goreLevel === "full" ? 0.035 : 0.09);
    this.updateVampireLook(dt);
    if (result.fedBlood <= 0 && result.cue === "attack") this.audio.play("attack");
    else if (result.fedBlood <= 0 && result.cue === "feed") this.audio.play("feed");
    if (state.attack) this.audio.play("attack");
    if (state.dodge) this.audio.play("dodge");
    if (this.controller.damageCause) this.causeTimer = 2.2;
    this.causeTimer = Math.max(0, this.causeTimer - dt);
    if (this.controller.health <= 0) this.revive();
  }

  private hideBrokenTents(): void {
    for (const tent of this.campLife.destroyedTents()) this.tribes.hideTent(tent.campId, tent.index);
  }

  private revive(): void {
    if (!this.controller) return;
    this.controller.reset(SPAWN.x, 0, SPAWN.z, 0, 45, 35);
    this.controller.damageCause = "You fell. The night returns you.";
    this.causeTimer = 3;
    this.world.update(SPAWN.x, SPAWN.z);
  }

  private mergePad(state: ActionState, pad: PadFrame): ActionState {
    if (!pad.connected) return state;
    return {
      ...state,
      forward: state.forward || pad.moveY < -0.2,
      back: state.back || pad.moveY > 0.2,
      left: state.left || pad.moveX < -0.2,
      right: state.right || pad.moveX > 0.2,
      run: state.run || pad.run,
      crouch: state.crouch || pad.crouch,
      attack: state.attack || pad.attackPressed,
      feed: state.feed || pad.feedPressed,
      dodge: state.dodge || pad.dodgePressed,
      usingGamepad: pad.using,
    };
  }

  private handleMenuPad(pad: PadFrame): void {
    if (this.mode === "playing") {
      this.menuNav.clear();
      return;
    }
    const root =
      this.mode === "warning"
        ? this.ageGate.root
        : this.mode === "title"
        ? this.title.root
        : this.mode === "creator"
          ? this.creator.root
          : this.mode === "paused"
            ? this.pause.root
            : this.mode === "era"
              ? this.eraCard.root
              : null;
    if (!root || root.hidden) return;
    if (pad.navX !== 0 || pad.navY !== 0) {
      this.usingGamepad = true;
      this.menuNav.move(root, pad.navX, pad.navY);
    }
    if (pad.confirmPressed) {
      this.usingGamepad = true;
      this.menuNav.confirm(root);
    }
    if (pad.backPressed) {
      if (this.mode === "creator") this.showTitle();
      if (this.mode === "paused") this.resume();
      if (this.mode === "era") this.closeEraCard();
    }
  }

  private updateSky(dt: number, advance: boolean): void {
    const focus = this.controller?.position ?? new THREE.Vector3(0, 2, 0);
    this.skyState = this.sky.update(dt, focus, advance);
  }

  private applySunlight(dt: number): void {
    if (!this.controller || !this.skyState) return;
    this.shelter = sunlightExposure(
      this.controller.position.x,
      this.controller.position.y,
      this.controller.position.z,
      this.skyState.sunDirection,
      this.skyState.sunElevation,
      this.world.treesNear(this.controller.position.x, this.controller.position.z),
    );
    if (!SUNLIGHT_DAMAGE_ENABLED) {
      this.controller.burning = false;
      return;
    }
    const exposed = this.shelter === "sun";
    this.controller.applySun(dt, exposed);
  }

  private shelterLabel(): string {
    if (!SUNLIGHT_DAMAGE_ENABLED) {
      if (this.shelter === "cave") return "Cave";
      if (this.shelter === "crystal") return "Crystal shelter";
      if (this.controller && this.campLife.nearFire(this.controller.position.x, this.controller.position.z)) return "Fire pit";
      return this.skyState?.label ?? "Night";
    }
    if (this.shelter === "sun") return "Direct sun";
    if (this.shelter === "cave") return "Cave shelter";
    if (this.shelter === "crystal") return "Crystal shelter";
    if (this.shelter === "shade") return "Shade";
    return "Safe";
  }

  private renderWorld(): void {
    const night = this.skyState ? Math.max(0, 1 - Math.max(0, this.skyState.sunElevation) * 2) : 1;
    this.worldFX.setNight(night);
    const dawn = this.skyState ? Math.max(0, 1 - Math.abs(this.skyState.sunElevation) * 2.2) : 0;
    this.worldFX.setGodRays(QUALITY[this.quality].godRays ? dawn * 0.45 : 0);
    this.worldFX.setTime(this.fxTime);
    this.worldFX.render(this.worldScene, this.worldCamera);
  }

  private setGore(level: GoreLevel): void {
    this.goreLevel = level;
    this.gore.level = level;
    saveGore(level);
    this.pause.setGore(level);
  }

  private setNudity(on: boolean): void {
    this.nudity = on;
    saveNudity(on);
    this.pause.setNudity(on);
    this.tribes.setNudity(on);
    this.applyPlayerClothes();
  }

  private applyPlayerClothes(): void {
    const clothed = !this.nudity || this.appearance.clothing !== "none";
    this.playerModel?.setClothed(clothed);
    this.previewModel.setClothed(clothed);
  }

  private markBlood(): void {
    if (!this.controller) return;
    this.gore.burst(this.controller.position.x, this.controller.position.y, this.controller.position.z, this.controller.position.y);
    this.playerModel?.addBlood(this.goreLevel === "full" ? 0.7 : 0.28);
  }

  private setQuality(level: QualityLevel): void {
    this.quality = level;
    saveQuality(level);
    this.pause.setQuality(level);
    this.applyQuality();
  }

  private applyQuality(): void {
    const settings = QUALITY[this.quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, settings.pixelRatio));
    this.renderer.shadowMap.enabled = settings.shadows;
    this.sunLight.castShadow = settings.shadows;
    this.sunLight.shadow.mapSize.set(settings.shadowSize, settings.shadowSize);
    this.world.setGrassCount(settings.grass);
    this.world.setWaterReflect(settings.waterReflect);
    this.wildlife.setShadows(settings.shadows);
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.worldFX.configure(settings, width, height);
    this.creatorFX.configure({ ...settings, dof: settings.dof, ssao: false }, width, height);
    this.onResize();
  }

  private showWarning(): void {
    this.mode = "warning";
    this.input.setLookEnabled(false);
    this.title.setVisible(false, false);
    this.creator.setVisible(false);
    this.pause.setVisible(false);
    this.hud.setVisible(false);
    this.ageGate.setVisible(true);
    this.menuNav.reset(this.ageGate.root);
  }

  private acceptAge(): void {
    acknowledgeAge();
    this.ageGate.setVisible(false);
    this.showTitle();
  }

  private showTitle(): void {
    this.mode = "title";
    this.ageGate.setVisible(false);
    this.input.setLookEnabled(false);
    this.input.exitPointerLock();
    this.menuNav.reset(this.title.root);
    if (this.playerModel) this.playerModel.root.visible = false;
    this.wildlife.setVisible(false);
    this.tribes.setVisible(false);
    this.eraCard.setVisible(false);
    this.introOverlay.hidden = true;
    this.title.setVisible(true, loadSave() !== null);
    this.creator.setVisible(false);
    this.pause.setVisible(false);
    this.hud.setVisible(false);
  }

  private openCreator(): void {
    const existing = loadSave();
    if (existing) {
      const ok = window.confirm("Start a new game? The saved night will be replaced when you begin.");
      if (!ok) return;
    }
    this.mode = "creator";
    this.input.setLookEnabled(false);
    this.appearance = cloneAppearance(DEFAULT_APPEARANCE);
    this.previewFeeding = false;
    this.creator.setAppearance(this.appearance);
    this.applyPreview(this.appearance);
    this.title.setVisible(false, false);
    this.creator.setVisible(true);
    this.pause.setVisible(false);
    this.hud.setVisible(false);
  }

  private startIntro(): void {
    if (this.introActor) this.worldScene.remove(this.introActor.root);
    this.introActor = new CharacterModel(this.appearance);
    this.worldScene.add(this.introActor.root);
    if (this.playerModel) this.playerModel.root.visible = false;
    this.wildlife.setVisible(true);
    this.tribes.setVisible(true);
    this.mode = "intro";
    this.input.setLookEnabled(false);
    this.creator.setVisible(false);
    this.hud.setVisible(false);
    this.yearMark.hidden = true;
    this.introOverlay.hidden = false;
    this.intro = new OriginIntro(this.world.crystal, this.worldCamera, this.introActor);
    this.world.update(0, 0);
    this.sky.setTime(NEW_GAME_TIME);
  }

  private updateIntro(dt: number, pad: PadFrame): void {
    if (!this.intro) return;
    const menu = this.input.poll();
    if (this.input.consumeJump() || this.input.consumePause() || menu.jump || pad.confirmPressed || pad.backPressed || pad.jumpPressed) {
      this.intro.skip();
    }
    this.updateSky(dt, false);
    if (this.worldScene.fog instanceof THREE.FogExp2) this.worldScene.fog.density = 0.0032;
    this.intro.update(dt, () => this.audio.play("hurt"));
    this.yearMark.hidden = !this.intro.yearShown;
    if (this.intro.done) this.finishIntro();
  }

  private finishIntro(): void {
    if (this.mode !== "intro") return;
    this.intro?.skip();
    if (this.introActor) {
      this.worldScene.remove(this.introActor.root);
      this.introActor = null;
    }
    this.intro = null;
    this.introOverlay.hidden = true;
    this.world.crystal.setCrystalHeight(1.85);
    this.world.crystal.setVillageCrushed(true);
    this.world.crystal.setMistVisible(false);
    if (this.controller) {
      this.controller.reset(CRYSTAL_SPAWN.x, 0, CRYSTAL_SPAWN.z, Math.atan2(-CRYSTAL_SPAWN.x, -CRYSTAL_SPAWN.z), 100, 100);
    }
    this.follow.yaw = Math.atan2(CRYSTAL_SPAWN.x, CRYSTAL_SPAWN.z);
    this.follow.pitch = 0.28;
    if (this.controller) this.follow.snap(this.controller.position, this.controller.lookHeight());
    this.enterPlay();
    this.beginTutorialAfterIntro();
    this.saveGame();
  }

  private beginNewGame(appearance: CharacterAppearance): void {
    this.appearance = cloneAppearance(appearance);
    this.sky.setTime(NEW_GAME_TIME);
    this.progress.reset();
    this.wildlife.reset();
    this.ages.reset();
    this.tutorial.reset();
    this.lastLevel = 1;
    this.tribes.reset(undefined, this.ages.current(), this.ages.index());
    this.campLife.reset(this.tribes.camps());
    this.hideBrokenTents();
    this.vampireHold = 0;
    this.spawnPlayer(CRYSTAL_SPAWN.x, 0, CRYSTAL_SPAWN.z, Math.atan2(-CRYSTAL_SPAWN.x, -CRYSTAL_SPAWN.z), 100, 100);
    this.startIntro();
  }

  private continueGame(): void {
    const save = loadSave();
    if (!save) return;
    this.appearance = cloneAppearance(save.character);
    this.sky.setTime(save.timeOfDay);
    this.progress.reset({
      xp: save.progress.xp,
      level: save.progress.level,
      points: save.progress.points,
      powers: save.progress.powers,
      explored: save.progress.explored,
    });
    this.lastLevel = this.progress.level;
    this.wildlife.reset();
    this.ages.reset(save.ages);
    this.tutorial.reset(save.tutorial);
    this.tribes.reset(
      save.tribes.map((tribe) => ({
        ...tribe,
        myth: tribe.myth === "god" || tribe.myth === "demon" || tribe.myth === "spirit" ? tribe.myth : "none",
      })),
      this.ages.current(),
      this.ages.index(),
    );
    this.campLife.reset(this.tribes.camps(), save.camp as never);
    this.hideBrokenTents();
    this.vampireHold = 0;
    this.spawnPlayer(
      save.player.x,
      save.player.y,
      save.player.z,
      save.player.facing,
      save.player.health,
      save.player.hunger,
    );
    this.follow.yaw = save.camera.yaw;
    this.follow.pitch = save.camera.pitch;
    this.follow.snap(this.controller!.position, this.controller!.lookHeight());
    this.enterPlay();
  }

  private spawnPlayer(
    x: number,
    y: number,
    z: number,
    facing: number,
    health: number,
    blood: number,
  ): void {
    if (this.playerModel) {
      this.worldScene.remove(this.playerModel.root);
    }
    this.world.update(x, z);
    this.playerModel = new CharacterModel(this.appearance);
    this.worldScene.add(this.playerModel.root);
    this.controller = new CharacterController(this.playerModel, this.world);
    this.controller.reset(x, y, z, facing, health, blood);
    this.applyPlayerClothes();
  }

  private enterPlay(): void {
    this.mode = "playing";
    this.input.setLookEnabled(true);
    this.menuNav.clear();
    if (this.playerModel) this.playerModel.root.visible = true;
    this.wildlife.setVisible(true);
    this.tribes.setVisible(true);
    this.audio.unlock();
    this.title.setVisible(false, false);
    this.creator.setVisible(false);
    this.pause.setVisible(false);
    this.eraCard.setVisible(false);
    this.introOverlay.hidden = true;
    this.hud.setVisible(true);
    this.hud.showMenuHints();
    this.canvas.focus();
  }

  private toggleGameMenu(): void {
    if (this.mode !== "playing") return;
    if (this.inventory.open) {
      this.inventory.setOpen(false);
      this.canvas.focus();
      return;
    }
    this.inventory.setOpen(true, "inventory");
    this.tutorial.state.menuOpened = true;
    this.input.exitPointerLock();
  }

  private pauseGame(): void {
    if (this.mode !== "playing") return;
    this.mode = "paused";
    this.input.setLookEnabled(false);
    this.input.exitPointerLock();
    this.menuNav.reset(this.pause.root);
    this.pause.setEra(`${formatYear(this.ages.year)} · ${this.ages.current().name} · Day ${Math.floor(this.ages.daysPassed) + 1}`);
    this.pause.setSkipTutorial(tutorialSkipEnabled());
    this.pause.setSkipChapterVisible(!this.tutorial.state.done);
    this.pause.setVisible(true);
    this.hud.setVisible(false);
  }

  private resume(): void {
    if (this.mode !== "paused") return;
    this.mode = "playing";
    this.input.setLookEnabled(true);
    this.pause.setVisible(false);
    this.hud.setVisible(true);
    this.input.requestPointerLock();
  }

  private quitToTitle(): void {
    this.saveGame();
    this.showTitle();
  }

  private saveGame(): void {
    if (!this.controller) return;
    const save: SaveGame = {
      version: SAVE_VERSION,
      savedAt: new Date().toISOString(),
      character: cloneAppearance(this.appearance),
      player: {
        x: this.controller.position.x,
        y: this.controller.position.y,
        z: this.controller.position.z,
        facing: this.controller.facing,
        health: this.controller.health,
        blood: this.controller.blood,
        hunger: this.controller.blood,
      },
      camera: {
        yaw: this.follow.yaw,
        pitch: this.follow.pitch,
      },
      timeOfDay: this.sky.timeOfDay,
      progress: this.progress.toSave(),
      tribes: this.tribes.toSave(),
      ages: this.ages.toSave(),
      camp: this.campLife.toSave(),
      tutorial: this.tutorial.toSave(),
    };
    writeSave(save);
    if (this.mode === "paused") this.pause.showSaved();
  }

  private buildPainting(): void {
    const cave = CAVES[0]!;
    const point = cavePoint(cave, 0, 6.2);
    const group = new THREE.Group();
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 1.1),
      new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.95 }),
    );
    const star = new THREE.Mesh(
      new THREE.CircleGeometry(0.11, 8),
      new THREE.MeshStandardMaterial({ color: 0x8a1820, emissive: 0x6a1018, emissiveIntensity: 0.42 }),
    );
    star.position.set(-0.28, 0.28, 0.02);
    const streak = new THREE.Mesh(
      new THREE.PlaneGeometry(0.08, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x6a1218, emissive: 0x4a0c12, emissiveIntensity: 0.28 }),
    );
    streak.position.set(-0.12, 0.12, 0.02);
    streak.rotation.z = 0.7;
    const mist = new THREE.Mesh(
      new THREE.CircleGeometry(0.26, 8),
      new THREE.MeshStandardMaterial({ color: 0x6a1820, transparent: true, opacity: 0.5 }),
    );
    mist.position.set(0.08, -0.02, 0.02);
    group.add(wall, star, streak, mist);
    for (let i = 0; i < 4; i += 1) {
      const figure = new THREE.Mesh(
        new THREE.PlaneGeometry(0.07, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.9 }),
      );
      figure.position.set(0.28 + i * 0.12, -0.22, 0.025);
      figure.rotation.z = -0.35;
      group.add(figure);
    }
    group.position.set(point.x, cave.floorY + 1.3, point.z);
    group.rotation.y = Math.atan2(cave.dirX, cave.dirZ);
    this.painting = group;
    this.paintingAt = { x: point.x, z: point.z };
    this.worldScene.add(group);
  }

  private nearPainting(): boolean {
    if (!this.controller || !this.painting) return false;
    return Math.hypot(this.controller.position.x - this.paintingAt.x, this.controller.position.z - this.paintingAt.z) < 2.6;
  }

  private beginTutorialAfterIntro(): void {
    if (tutorialSkipEnabled()) {
      this.finishTutorial();
      return;
    }
    this.tutorial.reset();
    this.enterChapter(0, true);
  }

  private enterChapter(chapter: number, showCard: boolean): void {
    const index = Math.max(0, Math.min(CHAPTERS.length - 1, Math.floor(chapter)));
    this.tutorial.beginChapter(index);
    const def = CHAPTERS[index]!;
    this.ages.setYear(def.year);
    const spot = CHAPTER_START[index] ?? CHAPTER_START[0]!;
    this.placePlayer(spot.x, spot.z);
    this.chapterStart = { x: spot.x, z: spot.z };
    this.syncWorldYear();
    if (index >= CHAPTERS.length - 1) {
      this.tutorial.state.done = true;
      this.ages.setYear(yearForLevel(this.progress.level));
      this.syncWorldYear();
    }
    if (showCard && this.mode === "playing") this.openChapterCard(def.name, def.date);
    else this.checkEra();
  }

  private tickTutorial(): void {
    if (this.tutorial.state.done || !this.controller) return;
    if (tutorialSkipEnabled()) {
      this.finishTutorial();
      return;
    }
    const moved = Math.hypot(this.controller.position.x - this.chapterStart.x, this.controller.position.z - this.chapterStart.z);
    if (moved > 3.2) this.tutorial.state.moved = true;
    if (this.controller.crouching) this.tutorial.state.crouched = true;
    if (this.inventory.open) this.tutorial.state.menuOpened = true;
    if (this.tutorial.chapterComplete()) this.advanceChapter();
  }

  private advanceChapter(): void {
    if (this.tutorial.state.done) return;
    const next = this.tutorial.state.chapter + 1;
    if (next >= CHAPTERS.length - 1) {
      this.finishTutorial();
      return;
    }
    this.enterChapter(next, true);
  }

  private finishTutorial(): void {
    this.tutorial.state.chapter = CHAPTERS.length - 1;
    this.tutorial.state.done = true;
    this.enterChapter(CHAPTERS.length - 1, true);
  }

  private skipChapter(): void {
    if (this.tutorial.state.done) return;
    if (this.mode === "paused") this.resume();
    this.advanceChapter();
    this.saveGame();
  }

  private setChapter(chapter: number): void {
    if (this.mode !== "playing" && this.mode !== "paused" && this.mode !== "era") return;
    if (this.mode === "paused" || this.mode === "era") {
      this.mode = "playing";
      this.pause.setVisible(false);
      this.eraCard.setVisible(false);
      this.hud.setVisible(true);
    }
    this.tutorial.state.done = chapter >= CHAPTERS.length - 1;
    this.enterChapter(chapter, true);
  }

  private setSkipTutorial(on: boolean): void {
    setTutorialSkip(on);
    this.pause.setSkipTutorial(on);
    if (on && !this.tutorial.state.done && (this.mode === "playing" || this.mode === "paused")) {
      if (this.mode === "paused") this.resume();
      this.finishTutorial();
    }
  }

  private placePlayer(x: number, z: number): void {
    if (!this.controller) return;
    this.controller.reset(x, 0, z, this.controller.facing, this.controller.health, this.controller.blood);
    this.world.update(x, z);
    this.follow.snap(this.controller.position, this.controller.lookHeight());
  }

  private syncWorldYear(): void {
    if (this.tutorial.state.done) {
      const year = yearForLevel(this.progress.level);
      if (year !== this.ages.year || this.progress.level !== this.lastLevel) {
        this.ages.setYear(year);
        if (this.progress.level > this.lastLevel) {
          this.progress.show(`${formatYear(year)}.`);
        }
        this.lastLevel = this.progress.level;
      }
    }
  }

  private openChapterCard(title: string, date: string): void {
    if (this.mode !== "playing") return;
    this.chapterCard = true;
    this.mode = "era";
    this.inventory.setOpen(false);
    this.input.setLookEnabled(false);
    this.input.exitPointerLock();
    this.hud.setVisible(false);
    this.eraCard.showText(title, date);
    this.menuNav.reset(this.eraCard.root);
  }

  private checkEra(): void {
    let changed = false;
    for (let step = 0; step < 8; step += 1) {
      const next = this.ages.consider();
      if (!next) break;
      this.tribes.applyEra(next, this.ages.index(), this.tribes.toSave());
      this.campLife.reset(this.tribes.camps(), this.campLife.toSave());
      this.hideBrokenTents();
      changed = true;
    }
    if (!changed) {
      if (this.ages.needsCard() && this.mode === "playing") this.openEraCard();
      return;
    }
    this.progress.show(`${this.ages.current().name} begins.`);
    if (this.mode === "playing") this.openEraCard();
  }

  private openEraCard(): void {
    if (this.mode !== "playing") return;
    this.mode = "era";
    this.inventory.setOpen(false);
    this.input.setLookEnabled(false);
    this.input.exitPointerLock();
    this.hud.setVisible(false);
    this.eraCard.show(this.ages.current());
    this.menuNav.reset(this.eraCard.root);
  }

  private closeEraCard(): void {
    if (this.mode !== "era") return;
    const chapterCard = this.chapterCard;
    if (!chapterCard) this.ages.markSeen();
    this.chapterCard = false;
    this.mode = "playing";
    this.eraCard.setVisible(false);
    this.hud.setVisible(true);
    this.input.setLookEnabled(true);
    if (chapterCard) this.checkEra();
    else if (this.ages.needsCard()) this.openEraCard();
    if (this.mode === "playing") this.input.requestPointerLock();
  }

  private applyPreview(appearance: CharacterAppearance): void {
    this.appearance = cloneAppearance(appearance);
    this.previewModel.rebuild(appearance);
    this.previewModel.root.position.y = 0.18;
    this.previewModel.snapReveal(this.previewFeeding);
    this.applyPlayerClothes();
  }

  private applyFaceView(): void {
    if (!this.controller) return;
    const yaw = this.controller.facing;
    const focusY = this.controller.position.y + 1.62;
    this.worldCamera.position.set(
      this.controller.position.x + Math.sin(yaw) * 1.15,
      focusY + 0.04,
      this.controller.position.z + Math.cos(yaw) * 1.15,
    );
    this.worldCamera.lookAt(this.controller.position.x, focusY, this.controller.position.z);
  }

  private setPreviewFeeding(feeding: boolean): void {
    this.previewFeeding = feeding;
    this.previewModel.setRevealWanted(feeding);
  }

  private updateVampireLook(dt: number): void {
    if (!this.controller || !this.playerModel) return;
    const engaged =
      this.controller.feeding ||
      this.controller.attacking ||
      this.controller.recentlyStruck ||
      this.wildlife.hostileEngaged(this.controller.position.x, this.controller.position.z) ||
      this.tribes.hostileEngaged(this.controller.position.x, this.controller.position.z);
    if (engaged) this.vampireHold = 2.5;
    else this.vampireHold = Math.max(0, this.vampireHold - dt);
    this.playerModel.setRevealWanted(this.vampireHold > 0);
    this.playerModel.updateReveal(dt);
  }

  private onResize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.worldCamera.aspect = width / height;
    this.worldCamera.updateProjectionMatrix();
    this.creatorCamera.aspect = width / height;
    this.creatorCamera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.worldFX.setSize(width, height);
    this.creatorFX.setSize(width, height);
  }
}
