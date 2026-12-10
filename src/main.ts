import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AudioManager } from './audio';
import { EntityManager } from './entities';
import { PhysicsWorld } from './physics';
import { DEFAULT_SAVE, loadSave, persistSave, registerAutoSave } from './platform';
import {
  CAR_MAX_X,
  EndlessRoadSystem,
  LANE_X,
  getRoadCenterX,
  getRoadHeight,
  getRoadSlope,
  getRoadYaw,
  getSlopeLabel,
  prepareBoothTemplate,
  prepareBuildingTemplate,
  prepareTowerTemplate,
  prepareTreeTemplate,
  prepareLampTemplate,
} from './road';
import { applyComicStyle, makeToonMaterial } from './toon';
import {
  GameScreen,
  GameStateSnapshot,
  InputState,
  SaveData,
  UPGRADES,
  UpgradeId,
} from './types';
import { GameUI } from './ui';

class RooftopRushGame {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private lampLight: THREE.PointLight;

  private audio: AudioManager;
  private ui: GameUI;
  private road!: EndlessRoadSystem;
  private entities!: EntityManager;
  private physics = new PhysicsWorld();

  // Player hatchback hierarchy
  private carRoot = new THREE.Group();
  private carVisual = new THREE.Group();
  private wheels: THREE.Object3D[] = [];
  private rooftopChair: THREE.Object3D | null = null;
  private upgradeMeshes: Partial<Record<UpgradeId, THREE.Object3D>> = {};

  // Simulation state
  private save: SaveData = { ...DEFAULT_SAVE, ownedUpgrades: [] };
  private screen: GameScreen = 'title';
  private input: InputState = {
    left: false,
    right: false,
    gas: false,
    brake: false,
  };

  private lane = 0; // 0 = left half, 1 = right half
  private carX: number = LANE_X[0];
  private carVx = 0;
  private carY = 0;
  private carZ = 0;
  private carVy = 0;
  private speed = 18;
  private airborne = false;
  private airTime = 0;

  private lives = 3;
  private maxLives = 3;
  private shieldActive = false;
  private runCoins = 0;
  private distance = 0;

  private invulnTimer = 0;
  private spinTimer = 0;
  private shakeTimer = 0;
  private landSquash = 0;
  private chairWobble = 0;
  private chairWobbleVel = 0;
  private titleClock = 0;

  // Weather cycle
  private weatherClock = 0;
  private rainTarget = 0;
  private rainIntensity = 0;
  private rainForced: boolean | null = null;
  private rainWarned = false;

  // Gamepad continuous inputs
  private padSteer = 0;
  private padGas = false;
  private padBrake = false;
  private gyroSteer = 0;
  private carMixer: THREE.AnimationMixer | null = null;

  private skyDry = new THREE.Color(0x7ccbf7);
  private skyRain = new THREE.Color(0x526b84);
  private skyCurrent = new THREE.Color(0x7ccbf7);

  private ready = false;
  private timer = new THREE.Timer();
  private stateSnapshot: GameStateSnapshot;

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    window.addEventListener('deviceorientation', (e: DeviceOrientationEvent) => {
      if (e.gamma == null) return;
      const deadzone = 5;
      const maxTilt = 25;
      const g = e.gamma;
      if (Math.abs(g) <= deadzone) {
        this.gyroSteer = 0;
      } else {
        const sign = Math.sign(g);
        const norm = Math.min(1, (Math.abs(g) - deadzone) / (maxTilt - deadzone));
        this.gyroSteer = sign * norm;
      }
    });
    const requestGyro = () => {
      const doe = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
      if (typeof doe?.requestPermission === 'function') {
        doe.requestPermission().catch(() => {});
      }
      window.removeEventListener('touchstart', requestGyro);
    };
    window.addEventListener('touchstart', requestGyro, { passive: true });

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.background = this.skyDry.clone();
    this.scene.fog = new THREE.Fog(this.skyDry.getHex(), 105, 255);

    this.camera = new THREE.PerspectiveCamera(
      58,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.2,
      260,
    );

    // Bright cartoon daylight lighting
    this.hemiLight = new THREE.HemisphereLight(0xfff9e6, 0x4d7a5a, 1.55);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5d6, 2.35);
    this.sunLight.position.set(18, 34, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 95;
    this.sunLight.shadow.camera.left = -24;
    this.sunLight.shadow.camera.right = 24;
    this.sunLight.shadow.camera.top = 28;
    this.sunLight.shadow.camera.bottom = -20;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Warm brass floor lamp point light (active when Lamp upgrade owned)
    this.lampLight = new THREE.PointLight(0xffdf78, 0, 14, 1.5);
    this.lampLight.position.set(0.58, 2.85, 0.52);
    this.carVisual.add(this.lampLight);

    this.carRoot.add(this.carVisual);
    this.scene.add(this.carRoot);

    this.audio = new AudioManager(false);
    this.stateSnapshot = this.buildSnapshot();

    this.ui = new GameUI(this.input, {
      onStart: () => this.startRun(),
      onRetry: () => this.startRun(),
      onPause: () => this.pause(),
      onResume: () => this.resume(),
      onTitle: () => this.goToTitle(),
      onToggleMute: () => {
        const muted = this.audio.toggleMute();
        this.save.muted = muted;
        persistSave(this.save);
        return muted;
      },
      onBuyUpgrade: (id) => this.buyUpgrade(id),
      onAnyInteraction: () => {
        this.audio.unlock();
        this.audio.play('click');
      },
    });

    this.setupEvents();
    this.registerWindowHandle();
    this.boot();
  }

  private async boot(): Promise<void> {
    // Hydrate save data without blocking rendering
    loadSave().then((loaded) => {
      this.save = loaded;
      this.audio.setMuted(this.save.muted);
      this.ui.setMuteLabel(this.save.muted);
      this.syncUpgradeVisuals();
      this.ui.renderGarage(this.save.bankCoins, this.save.ownedUpgrades);
      this.syncSnapshot();
    });
    registerAutoSave(() => this.save);

    const texLoader = new THREE.TextureLoader();
    const gltfLoader = new GLTFLoader();

    const loadTex = (url: string): Promise<THREE.Texture> =>
      new Promise((resolve, reject) => {
        texLoader.load(
          url,
          (t) => {
            t.colorSpace = THREE.SRGBColorSpace;
            resolve(t);
          },
          undefined,
          reject,
        );
      });

    const loadGlb = (url: string): Promise<THREE.Object3D | null> =>
      gltfLoader
        .loadAsync(url)
        .then((g) => g.scene)
        .catch(() => null);

    const loadingBar = document.getElementById('loading-bar');
    const loadingPct = document.getElementById('loading-pct');
    const loadingScreen = document.getElementById('loading-screen');
    const totalAssets = 13;
    let loadedAssets = 0;
    const track = <T>(p: Promise<T>): Promise<T> =>
      p.finally(() => {
        loadedAssets++;
        const pct = Math.round((loadedAssets / totalAssets) * 100);
        if (loadingBar) loadingBar.style.width = `${pct}%`;
        if (loadingPct) loadingPct.textContent = `LOADING MODELS... ${pct}%`;
      });

    const [roadTex, walkTex, brickTex, carGltf, busGlb, pigeonGlb, boothGlb, buildingGlb, towerGlb, treeGlb, lampGlb, threeWheelGlb, upgradesGlb] =
      await Promise.all([
        track(loadTex('assets/textures/road_comic.png')),
        track(loadTex('assets/textures/sidewalk_comic.png')),
        track(loadTex('assets/textures/brick_comic.png')),
        track(gltfLoader.loadAsync('assets/models/CompleteCar.glb').catch(() => null)),
        track(loadGlb('assets/models/Custombus.glb')),
        track(loadGlb('assets/models/pigeon.glb')),
        track(loadGlb('assets/models/telephonebooth.glb')),
        track(loadGlb('assets/models/building.glb')),
        track(loadGlb('assets/models/tower.glb')),
        track(loadGlb('assets/models/tree.glb')),
        track(loadGlb('assets/models/lamp.glb')),
        track(loadGlb('assets/models/threewheelcar.glb')),
        track(loadGlb('assets/models/upgrades.glb')),
      ]);
    const carGlb = carGltf?.scene ?? null;
    if (carGlb && carGltf && carGltf.animations.length > 0) {
      this.carMixer = new THREE.AnimationMixer(carGlb);
      for (const clip of carGltf.animations) {
        this.carMixer.clipAction(clip).play();
      }
    }

    const boothTemplate = boothGlb ? prepareBoothTemplate(boothGlb) : null;
    const buildingTemplate = buildingGlb ? prepareBuildingTemplate(buildingGlb) : null;
    const towerTemplate = towerGlb ? prepareTowerTemplate(towerGlb) : null;
    const treeTemplate = treeGlb ? prepareTreeTemplate(treeGlb) : null;
    const lampTemplate = lampGlb ? prepareLampTemplate(lampGlb) : null;
    this.road = new EndlessRoadSystem(roadTex, walkTex, brickTex, boothTemplate, buildingTemplate, towerTemplate, treeTemplate, lampTemplate);
    this.scene.add(this.road.group);

    this.entities = new EntityManager(busGlb, pigeonGlb, threeWheelGlb);
    this.scene.add(this.entities.group);
    this.entities.reset();
    await this.physics.init();
    if (loadingScreen) {
      loadingScreen.style.opacity = '0';
      setTimeout(() => loadingScreen.remove(), 360);
    }

    // Setup teal hatchback hero model
    if (carGlb) {
      applyComicStyle(carGlb, 0.028, true);
      carGlb.rotation.y = Math.PI;
      carGlb.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(carGlb);
      const rawSize = new THREE.Vector3();
      rawBox.getSize(rawSize);
      const maxHoriz = Math.max(rawSize.x, rawSize.z, 0.001);
      carGlb.scale.multiplyScalar(5.8 / maxHoriz);
      carGlb.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(carGlb);
      carGlb.position.y -= box.min.y - 0.18;
      this.carVisual.add(carGlb);

      for (const name of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) {
        const w = carGlb.getObjectByName(name);
        if (w) this.wheels.push(w);
      }
      this.rooftopChair = carGlb.getObjectByName('RooftopChair') ?? null;
    } else {
      const fallback = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 1.3, 3.2),
        makeToonMaterial(0x1ca89e),
      );
      fallback.position.y = 0.75;
      fallback.castShadow = true;
      this.carVisual.add(fallback);
    }

    // Attach rooftop upgrade models onto the car's roof rack
    if (upgradesGlb) {
      applyComicStyle(upgradesGlb, 0.024, true);
      const map: [UpgradeId, string][] = [
        ['lamp', 'Upgrade_Lamp'],
        ['table', 'Upgrade_Table'],
        ['cushion', 'Upgrade_Cushion'],
      ];
      for (const [id, name] of map) {
        const obj = upgradesGlb.getObjectByName(name);
        if (obj) {
          this.carVisual.add(obj);
          this.upgradeMeshes[id] = obj;
        }
      }
    }

    this.syncUpgradeVisuals();
    this.ui.renderGarage(this.save.bankCoins, this.save.ownedUpgrades);
    this.ui.setScreen('title');
    this.ready = true;

    this.positionCarOnRoad();
    this.updateCamera(0.016);
    this.renderer.render(this.scene, this.camera);

    requestAnimationFrame((t) => this.loop(t));
  }

  private setupEvents(): void {
    const onKey = (e: KeyboardEvent, down: boolean) => {
      if (down) this.audio.unlock();
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        this.input.left = down;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        this.input.right = down;
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        this.input.gas = down;
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        this.input.brake = down;
      } else if (down && (e.code === 'Escape' || e.code === 'KeyP')) {
        if (this.screen === 'playing') this.pause();
        else if (this.screen === 'paused') this.resume();
      } else if (down && (e.code === 'Enter' || e.code === 'Space')) {
        if (this.screen === 'title' || this.screen === 'gameover') {
          this.startRun();
        }
      }
    };

    window.addEventListener('keydown', (e) => onKey(e, true));
    window.addEventListener('keyup', (e) => onKey(e, false));
    window.addEventListener('blur', () => {
      this.input.left = false;
      this.input.right = false;
      this.input.gas = false;
      this.input.brake = false;
    });

    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    });

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });
  }

  private pollGamepad(): void {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[0];
    if (!pad) {
      this.padSteer = 0;
      this.padGas = false;
      this.padBrake = false;
      return;
    }
    const axisX = pad.axes[0] ?? 0;
    let steer = Math.abs(axisX) > 0.15 ? THREE.MathUtils.clamp(axisX, -1, 1) : 0;
    if (pad.buttons[14]?.pressed) steer = -1;
    if (pad.buttons[15]?.pressed) steer = 1;
    this.padSteer = steer;

    this.padGas = Boolean(pad.buttons[0]?.pressed) || Boolean(pad.buttons[7]?.pressed) || Boolean(pad.buttons[12]?.pressed);
    this.padBrake = Boolean(pad.buttons[1]?.pressed) || Boolean(pad.buttons[6]?.pressed) || Boolean(pad.buttons[13]?.pressed);
  }

  private hasUpgrade(id: UpgradeId): boolean {
    return this.save.ownedUpgrades.includes(id);
  }

  private syncUpgradeVisuals(): void {
    for (const id of ['lamp', 'table', 'cushion'] as UpgradeId[]) {
      const m = this.upgradeMeshes[id];
      if (m) m.visible = this.hasUpgrade(id);
    }
    this.lampLight.intensity = this.hasUpgrade('lamp') ? 2.4 : 0;
  }

  private buyUpgrade(id: UpgradeId): boolean {
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    if (this.hasUpgrade(id) || this.save.bankCoins < def.cost) return false;

    this.save.bankCoins -= def.cost;
    this.save.ownedUpgrades.push(id);
    persistSave(this.save);
    this.syncUpgradeVisuals();
    this.ui.renderGarage(this.save.bankCoins, this.save.ownedUpgrades);
    this.audio.play('upgrade');
    this.syncSnapshot();
    return true;
  }

  public startRun(): void {
    this.audio.unlock();
    this.screen = 'playing';
    this.lane = 0;
    this.carX = LANE_X[0];
    this.carVx = 0;
    this.carZ = 0;
    this.carY = getRoadHeight(0);
    this.carVy = 0;
    this.speed = 18;
    this.airborne = false;
    this.airTime = 0;

    this.maxLives = this.hasUpgrade('table') ? 4 : 3;
    this.lives = this.maxLives;
    this.shieldActive = this.hasUpgrade('table');
    this.runCoins = 0;
    this.distance = 0;
    this.invulnTimer = 0;
    this.spinTimer = 0;
    this.shakeTimer = 0;
    this.landSquash = 0;
    this.chairWobble = 0;
    this.chairWobbleVel = 0;

    this.weatherClock = 0;
    this.rainTarget = 0;
    this.rainIntensity = 0;
    this.rainForced = null;
    this.rainWarned = false;

    this.carVisual.rotation.set(0, 0, 0);
    this.carVisual.visible = true;

    if (this.road) this.road.reset();
    if (this.entities) this.entities.reset();

    this.ui.closeGarage();
    this.ui.setScreen('playing');
    this.syncSnapshot();
  }

  public pause(): void {
    if (this.screen !== 'playing') return;
    this.screen = 'paused';
    this.audio.setDrivingAudio(false, 0, 0);
    this.ui.setScreen('paused');
    this.syncSnapshot();
  }

  public resume(): void {
    if (this.screen !== 'paused') return;
    this.screen = 'playing';
    this.ui.setScreen('playing');
    this.syncSnapshot();
  }

  public goToTitle(): void {
    this.screen = 'title';
    this.audio.setDrivingAudio(false, 0, 0);
    this.carZ = 0;
    this.carX = LANE_X[0];
    this.carVx = 0;
    this.carY = getRoadHeight(0);
    this.carVisual.rotation.set(0, 0, 0);
    this.carVisual.visible = true;
    if (this.road) this.road.reset();
    if (this.entities) this.entities.reset();
    this.ui.renderGarage(this.save.bankCoins, this.save.ownedUpgrades);
    this.ui.setScreen('title');
    this.syncSnapshot();
  }

  private endRun(): void {
    this.screen = 'gameover';
    this.audio.setDrivingAudio(false, 0, 0);
    this.save.bankCoins += this.runCoins;
    if (this.distance > this.save.bestDistance) {
      this.save.bestDistance = this.distance;
    }
    persistSave(this.save);
    this.ui.renderGarage(this.save.bankCoins, this.save.ownedUpgrades);
    this.ui.setScreen('gameover');
    this.syncSnapshot();
  }

  private stepSimulation(dt: number): void {
    if (!this.ready) return;

    this.titleClock += dt;

    if (this.screen !== 'playing') {
      // Gentle scenic idle animation on Title / Garage
      if (this.screen === 'title') {
        this.carY = getRoadHeight(this.carZ);
        this.carRoot.position.set(this.carX, this.carY, this.carZ);
        this.carVisual.position.y = Math.sin(this.titleClock * 5) * 0.03;
        if (this.rooftopChair) {
          this.rooftopChair.rotation.z = Math.sin(this.titleClock * 2.4) * 0.04;
        }
        this.road.update(this.carZ, dt, 0);
      }
      this.updateCamera(dt);
      this.syncSnapshot();
      return;
    }

    this.pollGamepad();

    // 1. Passing Rainstorm Cycle
    if (this.rainForced !== null) {
      this.rainTarget = this.rainForced ? 1 : 0;
    } else {
      this.weatherClock += dt;
      const cycle = this.weatherClock % 34;
      const shouldRain = cycle >= 22 && cycle <= 33;
      this.rainTarget = shouldRain ? 1 : 0;
      if (shouldRain && !this.rainWarned) {
        this.rainWarned = true;
        this.ui.showPopup('RAINY! SLIPPERY SLOPES!');
      } else if (!shouldRain) {
        this.rainWarned = false;
      }
    }
    this.rainIntensity += (this.rainTarget - this.rainIntensity) * Math.min(1, dt * 1.8);

    // Update sky & fog color smoothly for rainstorms
    this.skyCurrent.copy(this.skyDry).lerp(this.skyRain, this.rainIntensity);
    (this.scene.background as THREE.Color).copy(this.skyCurrent);
    (this.scene.fog as THREE.Fog).color.copy(this.skyCurrent);
    const hasLamp = this.hasUpgrade('lamp');
    this.hemiLight.intensity = 1.55 - this.rainIntensity * (hasLamp ? 0.25 : 0.48);
    this.sunLight.intensity = 2.35 - this.rainIntensity * 0.95;

    // 2. Speed, Slope Gravity & Slippery Rain Traction
    const slope = getRoadSlope(this.carZ);
    const hasCushion = this.hasUpgrade('cushion');
    const gripFactor = 1.0 - this.rainIntensity * (hasCushion ? 0.22 : 0.44);
    const lateralGrip = 1.0 - this.rainIntensity * (hasCushion ? 0.16 : 0.34);
    const maxSpeed = 35 + Math.min(7, this.distance / 400);
    const minSpeed = 8.5;
    const cruiseSpeed = 19.5 + Math.min(5, this.distance / 500);

    // Slope gravity pulls back on steep climbs and pushes faster on steep drops!
    const slopeAccel = -slope * (hasCushion ? 16 : 24);

    const gasPressed = this.input.gas || this.padGas;
    const brakePressed = this.input.brake || this.padBrake;

    let pedalAccel = 0;
    if (gasPressed) {
      pedalAccel = 22 * gripFactor;
    } else if (brakePressed) {
      pedalAccel = -30 * gripFactor;
    } else {
      // Gently return toward lively cruise speed
      pedalAccel = (cruiseSpeed - this.speed) * 1.3;
    }

    if (this.spinTimer > 0) {
      this.speed = Math.max(6, this.speed - 16 * dt);
    } else {
      this.speed = THREE.MathUtils.clamp(
        this.speed + (pedalAccel + slopeAccel) * dt,
        minSpeed,
        maxSpeed,
      );
    }

    // 3. Advance Forward & Continuous Lateral Steering
    this.carZ -= this.speed * dt;
    this.distance = Math.max(this.distance, Math.floor(-this.carZ));

    let steerInput = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    if (steerInput === 0 && Math.abs(this.gyroSteer) > 0.01) {
      steerInput = this.gyroSteer;
    }
    if (steerInput === 0 && Math.abs(this.padSteer) > 0.12) {
      steerInput = this.padSteer;
    }

    const prevVx = this.carVx;
    const maxSteerSpeed = 12.8;
    const airFactor = this.airborne ? 0.42 : 1.0;
    const spinFactor = this.spinTimer > 0 ? 0.35 : 1.0;

    if (steerInput !== 0) {
      const counterSteerBoost = steerInput * this.carVx < 0 ? 1.35 : 1.0;
      const steerAccel = 48 * lateralGrip * airFactor * spinFactor * counterSteerBoost;
      this.carVx += steerInput * steerAccel * dt;
      this.carVx = THREE.MathUtils.clamp(this.carVx, -maxSteerSpeed, maxSteerSpeed);
    } else {
      const damp = (this.airborne ? 2.5 : 14.0) * lateralGrip;
      this.carVx -= this.carVx * Math.min(1, damp * dt);
      if (Math.abs(this.carVx) < 0.05) this.carVx = 0;
    }

    this.carX += this.carVx * dt;

    // Clamp cleanly within widened road curb boundaries with a gentle bounce
    if (this.carX < -CAR_MAX_X) {
      this.carX = -CAR_MAX_X;
      if (this.carVx < -1.5) {
        this.carVx = -this.carVx * 0.25;
        this.chairWobbleVel += 1.6;
      } else {
        this.carVx = 0;
      }
    } else if (this.carX > CAR_MAX_X) {
      this.carX = CAR_MAX_X;
      if (this.carVx > 1.5) {
        this.carVx = -this.carVx * 0.25;
        this.chairWobbleVel -= 1.6;
      } else {
        this.carVx = 0;
      }
    }

    // Feed lateral acceleration into the rooftop armchair wobble for comic feel
    const lateralAccel = (this.carVx - prevVx) / Math.max(0.001, dt);
    this.chairWobbleVel += THREE.MathUtils.clamp(lateralAccel * 0.012, -0.35, 0.35);

    this.lane = this.carX < 0 ? 0 : 1;
    const lateralVel = this.carVx;

    this.physics.syncPlayer(this.carX, this.carY, this.carZ);
    this.physics.step(dt);

    // 5. Vertical Physics, Ramps & Ground Following
    const groundY = getRoadHeight(this.carZ);

    // Check jump ramps
    if (!this.airborne) {
      for (const r of this.entities.ramps) {
        if (r.triggered) continue;
        const inZ = Math.abs(this.carZ - r.z) < r.length * 0.45;
        const inX = Math.abs(this.carX - r.x) < r.width * 0.52;
        if (inZ && inX) {
          r.triggered = true;
          this.airborne = true;
          this.airTime = 0;
          const boost = hasCushion ? 1.16 : 1.0;
          this.carVy = (10.5 + this.speed * 0.24) * boost;
          this.carY = groundY + 0.65;
          this.chairWobbleVel += (Math.random() - 0.5) * 4.5;
          this.audio.play('jump');
          this.ui.showPopup('AIRTIME! +5 ★');
          this.runCoins += 5;
          break;
        }
      }
    }

    if (this.airborne) {
      this.airTime += dt;
      this.carVy -= 26.5 * dt;
      this.carY += this.carVy * dt;
      if (this.carY <= groundY) {
        this.carY = groundY;
        this.carVy = 0;
        this.airborne = false;
        this.landSquash = 1.0;
        this.audio.play('land');
      }
    } else {
      this.carY = groundY;
    }

    // 6. Spin-Out, Invulnerability & Obstacle Collisions
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.spinTimer > 0) this.spinTimer = Math.max(0, this.spinTimer - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.landSquash > 0) this.landSquash = Math.max(0, this.landSquash - dt * 5.5);

    if (this.invulnTimer <= 0) {
      for (const o of this.entities.obstacles) {
        if (o.hit) continue;
        const dz = Math.abs(this.carZ - o.z);
        const dx = Math.abs(this.carX - o.x);
        const clearedAbove = this.carY > getRoadHeight(o.z) + o.height - 0.15;
        if (!clearedAbove && dz < o.halfL + 1.25 && dx < o.halfW + 0.65) {
          o.hit = true;
          this.handleCrash();
          break;
        }
      }
    }

    // 7. Update Car Visual Transform (Pitch, Roll, Spin, Wheels, Armchair Wobble)
    this.positionCarOnRoad(slope, lateralVel, dt);

    // 8. Update Road, Scenery, Entities & Audio
    this.carMixer?.update(dt);
    this.road.update(this.carZ, dt, this.rainIntensity);
    this.entities.update(
      dt,
      new THREE.Vector3(this.carX, this.carY, this.carZ),
      hasLamp,
      () => {
        this.runCoins += 1;
        this.audio.play('coin', 0.96 + Math.random() * 0.1);
      },
      () => {
        this.audio.play('pigeon', 0.9 + Math.random() * 0.2);
        this.ui.showPopup('PIGEON SCATTER!');
      },
    );

    const speedNorm = (this.speed - minSpeed) / (maxSpeed - minSpeed);
    this.audio.setDrivingAudio(true, speedNorm, this.rainIntensity);
    if (this.speed > 5) {
      this.entities.emitSmoke(getRoadCenterX(this.carZ) + this.carX, this.carY + 0.35, this.carZ + 2.4, dt);
    }

    // 9. Update Camera & HUD
    this.updateCamera(dt);
    this.syncSnapshot();
    const slopeInfo = getSlopeLabel(slope);
    this.ui.updateHUD(this.stateSnapshot, slopeInfo.kind);
  }

  private handleCrash(): void {
    this.audio.play('crash');
    this.entities.spawnCrashVfx(getRoadCenterX(this.carZ) + this.carX, this.carY + 1.0, this.carZ);
    this.shakeTimer = 0.45;
    this.invulnTimer = 2.1;

    if (this.shieldActive) {
      this.shieldActive = false;
      this.ui.showPopup('OAK TABLE SHIELD SAVED YOU!');
      return;
    }

    this.lives -= 1;
    this.spinTimer = 1.05;
    this.speed = Math.max(9, this.speed * 0.55);
    this.chairWobbleVel += 6.5;

    if (this.lives <= 0) {
      this.ui.showPopup('FENDER BENDER!');
      this.endRun();
    } else {
      this.ui.showPopup('SPIN OUT! -1 HEART');
    }
  }

  private positionCarOnRoad(slope = 0, lateralVel = 0, dt = 0.016): void {
    const roadCenterX = getRoadCenterX(this.carZ);
    const roadYaw = getRoadYaw(this.carZ);
    this.carRoot.position.set(roadCenterX + this.carX, this.carY, this.carZ);
    this.carRoot.rotation.y = roadYaw;

    // Pitch along road slope or airborne trajectory
    const targetPitch = this.airborne
      ? THREE.MathUtils.clamp(this.carVy * 0.032, -0.35, 0.42)
      : Math.atan(slope);
    this.carVisual.rotation.x += (targetPitch - this.carVisual.rotation.x) * Math.min(1, dt * 10);

    // Body banking/roll into continuous turns
    const targetRoll = THREE.MathUtils.clamp(-lateralVel * 0.024, -0.24, 0.24);
    this.carVisual.rotation.z += (targetRoll - this.carVisual.rotation.z) * Math.min(1, dt * 11);

    // Comic 360 spin-out on crash, or subtle nose yaw turn-in during steering
    if (this.spinTimer > 0) {
      this.carVisual.rotation.y = (this.spinTimer / 1.05) * Math.PI * 2;
    } else {
      const targetYaw = THREE.MathUtils.clamp(-lateralVel * 0.018, -0.22, 0.22);
      this.carVisual.rotation.y += (targetYaw - this.carVisual.rotation.y) * Math.min(1, dt * 12);
    }

    // Squash & stretch on landing
    const sq = this.landSquash * 0.16;
    this.carVisual.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.35);

    // Blink during recovery invulnerability
    if (this.invulnTimer > 0) {
      this.carVisual.visible = Math.floor(this.invulnTimer * 14) % 2 === 0;
    } else {
      this.carVisual.visible = true;
    }

    // Spin wheels proportionally to forward distance
    const wheelSpin = (this.speed * dt) / 0.34;
    for (const w of this.wheels) {
      w.rotation.x -= wheelSpin;
    }

    // Springy rooftop armchair wobble
    const springForce = -this.chairWobble * 28 - this.chairWobbleVel * 4.2;
    this.chairWobbleVel += springForce * dt;
    this.chairWobble += this.chairWobbleVel * dt;
    if (this.rooftopChair) {
      this.rooftopChair.rotation.z = THREE.MathUtils.clamp(this.chairWobble, -0.32, 0.32);
    }

    // Move shadow-casting directional light to follow the car tightly
    const camRoadCenterX = getRoadCenterX(this.carZ);
    const worldCarX = camRoadCenterX + this.carX;
    this.sunLight.position.set(worldCarX + 18, this.carY + 34, this.carZ + 16);
    this.sunLight.target.position.set(worldCarX, this.carY, this.carZ - 14);
    this.sunLight.target.updateMatrixWorld();
  }

  private updateCamera(dt: number): void {
    if (this.screen === 'title') {
      // Heroic comic 3/4 rear-side showcase angle on the live London street!
      const sway = Math.sin(this.titleClock * 0.6) * 0.9;
      this.camera.position.set(this.carX + 4.8 + sway, this.carY + 3.4, this.carZ + 8.0);
      this.camera.lookAt(this.carX + 0.8, this.carY + 1.4, this.carZ - 12);
      return;
    }

    // Dynamic third-person chase camera framed for the wide two-lane road
    const slope = getRoadSlope(this.carZ);
    const speedRatio = THREE.MathUtils.clamp((this.speed - 12) / 26, 0, 1);
    const desiredFov = 60 + speedRatio * 10;
    if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
      this.camera.fov += (desiredFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      const amp = this.shakeTimer * 0.65;
      shakeX = (Math.random() - 0.5) * amp;
      shakeY = (Math.random() - 0.5) * amp;
    }

    const camTargetX = getRoadCenterX(this.carZ) + this.carX * 0.65 + shakeX;
    const camTargetY = this.carY + 4.85 - slope * 2.2 + (this.airborne ? 0.7 : 0) + shakeY;
    const camTargetZ = this.carZ + 10.2 + speedRatio * 1.1;

    this.camera.position.x += (camTargetX - this.camera.position.x) * Math.min(1, dt * 8);
    this.camera.position.y += (camTargetY - this.camera.position.y) * Math.min(1, dt * 7);
    this.camera.position.z = camTargetZ;

    const lookAheadZ = this.carZ - 16;
    const lookAheadX = getRoadCenterX(lookAheadZ) + this.carX * 0.45;
    const lookAheadY = getRoadHeight(lookAheadZ) + 1.8;
    this.camera.lookAt(lookAheadX, lookAheadY, lookAheadZ);
  }

  private buildSnapshot(): GameStateSnapshot {
    const slope = getRoadSlope(this.carZ);
    return {
      screen: this.screen,
      score: this.distance + this.runCoins * 5,
      coins: this.runCoins,
      bankCoins: this.save.bankCoins,
      distance: this.distance,
      bestDistance: Math.max(this.save.bestDistance, this.distance),
      lives: this.lives,
      maxLives: this.maxLives,
      shieldActive: this.shieldActive,
      speedMph: this.screen === 'playing' ? Math.round(this.speed * 2.25) : 0,
      lane: this.lane,
      raining: this.rainIntensity > 0.35,
      slopeLabel: getSlopeLabel(slope).label,
      airborne: this.airborne,
      player: {
        x: Math.round(this.carX * 100) / 100,
        y: Math.round(this.carY * 100) / 100,
        z: Math.round(this.carZ * 100) / 100,
      },
      ownedUpgrades: [...this.save.ownedUpgrades],
    };
  }

  private syncSnapshot(): void {
    Object.assign(this.stateSnapshot, this.buildSnapshot());
  }

  private registerWindowHandle(): void {
    window.game = {
      state: this.stateSnapshot,
      sim: (seconds: number) => {
        const step = 1 / 60;
        const count = Math.max(1, Math.round(seconds / step));
        for (let i = 0; i < count; i++) {
          this.stepSimulation(step);
        }
        this.renderer.render(this.scene, this.camera);
      },
      pause: () => this.pause(),
      resume: () => this.resume(),
      startRun: () => this.startRun(),
      triggerRain: (active: boolean) => {
        this.rainForced = active;
        this.rainIntensity = active ? 1 : 0;
        this.rainTarget = active ? 1 : 0;
      },
      grantCoins: (amount: number) => {
        this.save.bankCoins += amount;
        persistSave(this.save);
        this.ui.renderGarage(this.save.bankCoins, this.save.ownedUpgrades);
        this.syncSnapshot();
      },
    };
  }

  private loop(time: number): void {
    this.timer.update(time);
    const dt = Math.min(0.05, this.timer.getDelta());
    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame((t) => this.loop(t));
  }
}

new RooftopRushGame();
