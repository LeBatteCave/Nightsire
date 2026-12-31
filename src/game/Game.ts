import * as THREE from "three";
import { FollowCamera } from "../camera/FollowCamera";
import { CharacterController } from "../character/CharacterController";
import { CharacterModel } from "../character/CharacterModel";
import type { CharacterAppearance, GameMode, SaveGame } from "../core/types";
import { cloneAppearance, DEFAULT_APPEARANCE } from "../data/appearance";
import { KeyboardMouseInput } from "../input/Input";
import { loadSave, writeSave } from "../save/SaveSystem";
import { CharacterCreator } from "../ui/CharacterCreator";
import { HUD } from "../ui/HUD";
import { PauseMenu } from "../ui/PauseMenu";
import { TitleScreen } from "../ui/TitleScreen";
import { createLandscape, createSky, type Collider } from "../world/Landscape";
import { createTerrainMesh } from "../world/Terrain";

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly worldScene = new THREE.Scene();
  private readonly creatorScene = new THREE.Scene();
  private readonly worldCamera: THREE.PerspectiveCamera;
  private readonly creatorCamera: THREE.PerspectiveCamera;
  private readonly follow: FollowCamera;
  private readonly input = new KeyboardMouseInput();
  private lastTime = performance.now();
  private readonly colliders: Collider[];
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
  private running = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.28;

    this.worldCamera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 220);
    this.creatorCamera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 40);
    this.follow = new FollowCamera(this.worldCamera);

    this.buildWorld();
    this.buildCreator();
    const landscape = createLandscape();
    this.worldScene.add(landscape.group);
    this.colliders = landscape.colliders;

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
      () => this.showTitle(),
      (next) => this.beginNewGame(next),
    );
    this.pause = new PauseMenu(
      uiRoot,
      () => this.resume(),
      () => this.saveGame(),
      () => this.quitToTitle(),
    );
    this.hud = new HUD(uiRoot);

    this.input.attach(canvas);
    this.bindEvents();
    this.showTitle();
    this.onResize();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  private buildWorld(): void {
    this.worldScene.background = new THREE.Color(0x07060c);
    this.worldScene.fog = new THREE.FogExp2(0x0c0a12, 0.014);
    this.worldScene.add(createTerrainMesh());
    this.worldScene.add(createSky());

    const hemi = new THREE.HemisphereLight(0x8ea0c4, 0x2a1c16, 0.95);
    this.worldScene.add(hemi);

    const moon = new THREE.DirectionalLight(0xd5def0, 1.55);
    moon.position.set(-18, 28, -12);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    moon.shadow.camera.near = 2;
    moon.shadow.camera.far = 80;
    moon.shadow.camera.left = -40;
    moon.shadow.camera.right = 40;
    moon.shadow.camera.top = 40;
    moon.shadow.camera.bottom = -40;
    this.worldScene.add(moon);

    const fill = new THREE.DirectionalLight(0x6a3040, 0.45);
    fill.position.set(12, 8, 16);
    this.worldScene.add(fill);

    this.playerLight = new THREE.PointLight(0xe8d2b0, 1.6, 10, 1.6);
    this.worldScene.add(this.playerLight);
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
    this.canvas.addEventListener("click", () => {
      if (this.mode === "playing") this.input.requestPointerLock();
    });
    this.canvas.addEventListener("pointerdown", (event) => {
      if (this.mode !== "creator") return;
      this.draggingPreview = true;
      this.lastPointerX = event.clientX;
    });
    window.addEventListener("pointerup", () => {
      this.draggingPreview = false;
    });
    window.addEventListener("pointermove", (event) => {
      if (!this.draggingPreview || this.mode !== "creator") return;
      const dx = event.clientX - this.lastPointerX;
      this.lastPointerX = event.clientX;
      this.previewYaw += dx * 0.01;
    });
    document.addEventListener("pointerlockchange", () => {
      if (this.mode === "playing" && document.pointerLockElement !== this.canvas) {
        // Escape unlocks the pointer; treat that as pause unless we already paused.
        if (!this.input.consumePause()) this.pauseGame();
      }
    });
  }

  private frame(): void {
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    if (this.mode === "title") this.updateTitle(dt);
    if (this.mode === "creator") this.updateCreator(dt);
    if (this.mode === "playing") this.updatePlaying(dt);
    if (this.mode === "paused") this.renderWorld();
    else if (this.mode === "creator") this.renderer.render(this.creatorScene, this.creatorCamera);
    else this.renderWorld();
  }

  private updateTitle(dt: number): void {
    this.titleTime += dt;
    const radius = 16;
    const angle = this.titleTime * 0.07;
    this.worldCamera.position.set(Math.sin(angle) * radius, 5.2, Math.cos(angle) * radius);
    this.worldCamera.lookAt(0, 1.4, 0);
  }

  private updateCreator(dt: number): void {
    if (!this.draggingPreview) this.previewYaw += dt * 0.25;
    this.previewModel.root.rotation.y = this.previewYaw;
    this.previewModel.update(dt, { speed: 0, grounded: true, crouching: false, running: false });
  }

  private updatePlaying(dt: number): void {
    if (this.input.consumePause()) {
      this.pauseGame();
      return;
    }
    const state = this.input.poll();
    const jump = this.input.consumeJump();
    if (state.pointerLocked) this.follow.applyLook(state.lookX, state.lookY);
    if (!this.controller || !this.playerModel) return;
    this.controller.update(dt, state, this.follow.yaw, this.colliders, jump);
    this.follow.update(this.controller.position, this.controller.lookHeight(), dt);
    if (this.playerLight) {
      this.playerLight.position.set(
        this.controller.position.x,
        this.controller.position.y + 2.1,
        this.controller.position.z,
      );
    }
    this.hud.update(this.appearance.name, this.controller.health, this.controller.blood, state.pointerLocked);
  }

  private renderWorld(): void {
    this.renderer.render(this.worldScene, this.worldCamera);
  }

  private showTitle(): void {
    this.mode = "title";
    this.input.exitPointerLock();
    if (this.playerModel) this.playerModel.root.visible = false;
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
    this.appearance = cloneAppearance(DEFAULT_APPEARANCE);
    this.creator.setAppearance(this.appearance);
    this.applyPreview(this.appearance);
    this.title.setVisible(false, false);
    this.creator.setVisible(true);
    this.pause.setVisible(false);
    this.hud.setVisible(false);
  }

  private beginNewGame(appearance: CharacterAppearance): void {
    this.appearance = cloneAppearance(appearance);
    this.spawnPlayer(0, 0, 0, 0, 100, 100);
    this.follow.yaw = Math.PI;
    this.follow.pitch = 0.28;
    this.follow.snap(this.controller!.position, this.controller!.lookHeight());
    this.enterPlay();
    this.saveGame();
  }

  private continueGame(): void {
    const save = loadSave();
    if (!save) return;
    this.appearance = cloneAppearance(save.character);
    this.spawnPlayer(
      save.player.x,
      save.player.y,
      save.player.z,
      save.player.facing,
      save.player.health,
      save.player.blood,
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
    this.playerModel = new CharacterModel(this.appearance);
    this.worldScene.add(this.playerModel.root);
    this.controller = new CharacterController(this.playerModel);
    this.controller.reset(x, y, z, facing, health, blood);
  }

  private enterPlay(): void {
    this.mode = "playing";
    if (this.playerModel) this.playerModel.root.visible = true;
    this.title.setVisible(false, false);
    this.creator.setVisible(false);
    this.pause.setVisible(false);
    this.hud.setVisible(true);
    this.input.requestPointerLock();
  }

  private pauseGame(): void {
    if (this.mode !== "playing") return;
    this.mode = "paused";
    this.input.exitPointerLock();
    this.pause.setVisible(true);
    this.hud.setVisible(false);
  }

  private resume(): void {
    if (this.mode !== "paused") return;
    this.mode = "playing";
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
      version: 1,
      savedAt: new Date().toISOString(),
      character: cloneAppearance(this.appearance),
      player: {
        x: this.controller.position.x,
        y: this.controller.position.y,
        z: this.controller.position.z,
        facing: this.controller.facing,
        health: this.controller.health,
        blood: this.controller.blood,
      },
      camera: {
        yaw: this.follow.yaw,
        pitch: this.follow.pitch,
      },
    };
    writeSave(save);
    if (this.mode === "paused") this.pause.showSaved();
  }

  private applyPreview(appearance: CharacterAppearance): void {
    this.appearance = cloneAppearance(appearance);
    this.previewModel.rebuild(appearance);
    this.previewModel.root.position.y = 0.18;
  }

  private onResize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.worldCamera.aspect = width / height;
    this.worldCamera.updateProjectionMatrix();
    this.creatorCamera.aspect = width / height;
    this.creatorCamera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }
}
