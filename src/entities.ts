import * as THREE from 'three';
import { LANE_X, ROAD_HALF_WIDTH, getRoadCenterX, getRoadHeight, getRoadSlope, getRoadYaw } from './road';
import {
  addOutlineMesh,
  applyComicStyle,
  createBarrierStripeTexture,
  createChevronRampTexture,
  makeToonMaterial,
} from './toon';

export interface CoinEntity {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  phase: number;
}

export interface RampEntity {
  mesh: THREE.Group;
  lane: number; // 0, 1, or 2 (both lanes)
  x: number;
  z: number;
  length: number;
  width: number;
  triggered: boolean;
}

export interface ObstacleEntity {
  mesh: THREE.Group;
  kind: 'cones' | 'barrier' | 'bus' | 'sedan' | 'threewheel';
  lane: number;
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  height: number;
  speed: number;
  hit: boolean;
  dodged?: boolean;
  crashDir?: number;
  crashTimer?: number;
}

export interface PigeonEntity {
  mesh: THREE.Group;
  wingL: THREE.Object3D | null;
  wingR: THREE.Object3D | null;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  wanderDir: number;
  scattered: boolean;
  phase: number;
}

export interface FeatherBurst {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

export class EntityManager {
  public readonly group = new THREE.Group();
  public coins: CoinEntity[] = [];
  public ramps: RampEntity[] = [];
  public obstacles: ObstacleEntity[] = [];
  public pigeons: PigeonEntity[] = [];
  private feathers: FeatherBurst[] = [];

  private nextSpawnZ = -26;
  private patternIndex = 0;

  private busTemplate: THREE.Object3D | null = null;
  private pigeonTemplate: THREE.Object3D | null = null;
  private threeWheelTemplate: THREE.Object3D | null = null;

  private coinGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.14, 16);
  private coinMat = makeToonMaterial(0xffd426, { emissive: 0xffa800, emissiveIntensity: 0.25 });
  private rampTex = createChevronRampTexture();
  private barrierTex = createBarrierStripeTexture();

  constructor(
    busTemplate: THREE.Object3D | null,
    pigeonTemplate: THREE.Object3D | null,
    threeWheelTemplate: THREE.Object3D | null = null,
  ) {
    this.busTemplate = busTemplate;
    this.pigeonTemplate = pigeonTemplate;
    this.threeWheelTemplate = threeWheelTemplate;
    if (this.busTemplate) {
      this.busTemplate.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = false;
          obj.receiveShadow = false;
        }
      });
      const rawBox = new THREE.Box3();
      this.busTemplate.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) rawBox.expandByObject(obj);
      });
      const rawSize = new THREE.Vector3();
      rawBox.getSize(rawSize);
      const maxHoriz = Math.max(rawSize.x, rawSize.z, 0.001);
      this.busTemplate.scale.multiplyScalar(7.5 / maxHoriz);
      this.busTemplate.updateMatrixWorld(true);
      const box = new THREE.Box3();
      this.busTemplate.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) box.expandByObject(obj);
      });
      this.busTemplate.position.y -= box.min.y;
    }
    if (this.pigeonTemplate) {
      applyComicStyle(this.pigeonTemplate, 0.018, false);
      const box = new THREE.Box3().setFromObject(this.pigeonTemplate);
      this.pigeonTemplate.position.y -= box.min.y;
    }
    if (this.threeWheelTemplate) {
      this.threeWheelTemplate.rotation.y = Math.PI;
      this.threeWheelTemplate.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = false;
          obj.receiveShadow = false;
        }
      });
      const rawBox = new THREE.Box3().setFromObject(this.threeWheelTemplate);
      const rawSize = new THREE.Vector3();
      rawBox.getSize(rawSize);
      const maxHoriz = Math.max(rawSize.x, rawSize.z, 0.001);
      this.threeWheelTemplate.scale.multiplyScalar(4.6 / maxHoriz);
      this.threeWheelTemplate.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(this.threeWheelTemplate);
      this.threeWheelTemplate.position.y -= box.min.y;
    }
  }

  public reset(): void {
    for (const c of this.coins) this.group.remove(c.mesh);
    for (const r of this.ramps) this.group.remove(r.mesh);
    for (const o of this.obstacles) this.group.remove(o.mesh);
    for (const p of this.pigeons) this.group.remove(p.mesh);
    for (const f of this.feathers) this.group.remove(f.mesh);
    this.coins = [];
    this.ramps = [];
    this.obstacles = [];
    this.pigeons = [];
    this.feathers = [];
    this.nextSpawnZ = -26;
    this.patternIndex = 0;
    this.populateAhead(0);
  }

  public populateAhead(playerZ: number): void {
    while (this.nextSpawnZ > playerZ - 165) {
      this.spawnPattern(this.nextSpawnZ);
      this.nextSpawnZ -= 24 + (this.patternIndex % 3) * 4;
    }
  }

  private spawnPattern(z: number): void {
    const idx = this.patternIndex++;
    const lane = idx % 2;
    const otherLane = 1 - lane;

    // Pattern 0 & 3: Jump ramp with parabolic coin arc + obstacle right after ramp!
    if (idx % 4 === 1) {
      const rampLane = idx % 8 === 1 ? 2 : lane;
      this.spawnRamp(z, rampLane);
      const arcX = rampLane === 2 ? LANE_X[lane] : LANE_X[rampLane];
      for (let i = 0; i < 6; i++) {
        const cz = z - 4 - i * 3.2;
        const arcY = 1.0 + Math.sin((i / 5) * Math.PI) * 3.8;
        this.spawnCoin(arcX, cz, arcY);
      }
      // Place cones or barrier under the jump arc so jumping clears it cleanly!
      if (rampLane !== 2) {
        this.spawnCones(z - 12, rampLane);
      }
      return;
    }

    // Pattern 1: Flock of confused city pigeons pecking at coins in a lane!
    if (idx % 4 === 2) {
      this.spawnPigeonFlock(z - 3, lane);
      for (let i = 0; i < 5; i++) {
        this.spawnCoin(LANE_X[lane], z + 4 - i * 2.8, 0.9);
      }
      // Safe obstacle in the other lane slightly further down
      this.spawnBarrier(z - 11, otherLane);
      return;
    }

    // Pattern 2: Classic Red Double-Decker Bus or Three-Wheel Car in either lane, coins in the clear lane!
    if (idx % 4 === 3) {
      const vehicleLane = Math.random() < 0.5 ? 0 : 1;
      const coinLane = vehicleLane === 0 ? 1 : 0;
      if (idx % 8 === 3) {
        this.spawnBus(z - 6, vehicleLane);
      } else {
        this.spawnSedan(z - 6, vehicleLane);
      }
      for (let i = 0; i < 5; i++) {
        this.spawnCoin(LANE_X[coinLane], z + 2 - i * 3.2, 0.9);
      }
      return;
    }

    // Pattern 3: Alternating cones/barriers with coins
    this.spawnCones(z - 4, lane);
    for (let i = 0; i < 4; i++) {
      this.spawnCoin(LANE_X[otherLane], z + 1 - i * 3.0, 0.9);
    }
    if (idx > 2) {
      this.spawnPigeonFlock(z - 13, otherLane);
    }
  }

  private spawnCoin(x: number, z: number, heightOffset: number): void {
    const wrap = new THREE.Group();
    const coin = new THREE.Mesh(this.coinGeo, this.coinMat);
    coin.rotation.z = Math.PI / 2;
    coin.castShadow = true;
    addOutlineMesh(coin, 0.04);
    wrap.add(coin);

    const y = getRoadHeight(z) + heightOffset;
    wrap.position.set(getRoadCenterX(z) + x, y, z);
    this.group.add(wrap);
    this.coins.push({
      mesh: wrap,
      x,
      y,
      z,
      collected: false,
      phase: Math.random() * Math.PI * 2,
    });
  }

  private spawnRamp(z: number, lane: number): void {
    const width = lane === 2 ? 11.4 : 5.0;
    const length = 6.4;
    const height = 1.45;
    const x = lane === 2 ? 0 : LANE_X[lane];

    const wrap = new THREE.Group();
    // Wedge shape using ExtrudeGeometry for crisp comic launch ramp
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(length, 0);
    shape.lineTo(length, height);
    shape.closePath();

    const sideMat = makeToonMaterial(0xe85a2a);
    const topMat = makeToonMaterial(0xffffff, { map: this.rampTex });

    // Build simple sloped box deck + wedge sides
    const deckLen = Math.hypot(length, height);
    const angle = Math.atan2(height, length);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.22, deckLen), topMat);
    deck.position.set(0, height * 0.5, 0);
    deck.rotation.x = angle;
    deck.castShadow = true;
    deck.receiveShadow = true;
    addOutlineMesh(deck, 0.045);
    wrap.add(deck);

    // Side support base tucked cleanly under the sloped deck
    const support = new THREE.Mesh(new THREE.BoxGeometry(width - 0.16, height * 0.42, length * 0.44), sideMat);
    support.position.set(0, height * 0.21, -length * 0.24);
    addOutlineMesh(support, 0.04);
    wrap.add(support);

    const y = getRoadHeight(z);
    const slope = getRoadSlope(z);
    wrap.position.set(getRoadCenterX(z) + x, y, z);
    wrap.rotation.order = 'YXZ';
    wrap.rotation.y = getRoadYaw(z);
    wrap.rotation.x = Math.atan(slope);
    this.group.add(wrap);

    this.ramps.push({
      mesh: wrap,
      lane,
      x,
      z,
      length,
      width,
      triggered: false,
    });
  }

  private spawnCones(z: number, lane: number): void {
    const x = LANE_X[lane];
    const wrap = new THREE.Group();
    const coneMat = makeToonMaterial(0xff6b2b);
    const stripeMat = makeToonMaterial(0xffffff);
    const baseMat = makeToonMaterial(0x222228);

    for (const ox of [-1.2, 0, 1.2]) {
      const c = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.62), baseMat);
      base.position.y = 0.05;
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.85, 10), coneMat);
      body.position.y = 0.5;
      body.castShadow = true;
      addOutlineMesh(body, 0.03);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.18, 10), stripeMat);
      band.position.y = 0.55;
      c.add(base, body, band);
      c.position.set(ox, 0, (Math.abs(ox) > 0 ? 0.25 : 0));
      wrap.add(c);
    }

    wrap.position.set(getRoadCenterX(z) + x, getRoadHeight(z), z);
    wrap.rotation.y = getRoadYaw(z);
    this.group.add(wrap);
    this.obstacles.push({
      mesh: wrap,
      kind: 'cones',
      lane,
      x,
      z,
      halfW: 1.55,
      halfL: 0.7,
      height: 0.95,
      speed: 0,
      hit: false,
    });
  }

  private spawnBarrier(z: number, lane: number): void {
    const x = LANE_X[lane];
    const wrap = new THREE.Group();
    const boardMat = makeToonMaterial(0xffffff, { map: this.barrierTex });
    const legMat = makeToonMaterial(0x2c3038);

    const board = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.72, 0.24), boardMat);
    board.position.y = 1.05;
    board.castShadow = true;
    addOutlineMesh(board, 0.04);
    wrap.add(board);

    for (const lx of [-1.45, 1.45]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.15, 0.45), legMat);
      leg.position.set(lx, 0.58, 0);
      addOutlineMesh(leg, 0.025);
      wrap.add(leg);
    }

    wrap.position.set(getRoadCenterX(z) + x, getRoadHeight(z), z);
    wrap.rotation.y = getRoadYaw(z);
    this.group.add(wrap);
    this.obstacles.push({
      mesh: wrap,
      kind: 'barrier',
      lane,
      x,
      z,
      halfW: 1.9,
      halfL: 0.5,
      height: 1.4,
      speed: 0,
      hit: false,
    });
  }

  private spawnBus(z: number, lane: number): void {
    const laneJitter = ((this.patternIndex % 3) - 1) * 0.55;
    const x = LANE_X[lane] + laneJitter;
    const wrap = new THREE.Group();
    if (this.busTemplate) {
      const bus = this.busTemplate.clone(true);
      // Bus drives slightly slower in the same direction (-Z) or oncoming
      bus.rotation.y = Math.PI;
      wrap.add(bus);
    } else {
      const fallback = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.6, 5.8), makeToonMaterial(0xd92b2b));
      fallback.position.y = 1.8;
      addOutlineMesh(fallback, 0.05);
      wrap.add(fallback);
    }

    wrap.position.set(getRoadCenterX(z) + x, getRoadHeight(z), z);
    wrap.rotation.y = getRoadYaw(z);
    this.group.add(wrap);
    this.obstacles.push({
      mesh: wrap,
      kind: 'bus',
      lane,
      x,
      z,
      halfW: 1.2,
      halfL: 3.1,
      height: 3.6,
      speed: 4.5, // Moves steadily along road (-Z)
      hit: false,
    });
  }

  private spawnSedan(z: number, lane: number): void {
    if (this.threeWheelTemplate) {
      const x = LANE_X[lane];
      const wrap = new THREE.Group();
      wrap.add(this.threeWheelTemplate.clone(true));
      wrap.position.set(getRoadCenterX(z) + x, getRoadHeight(z), z);
    wrap.rotation.y = getRoadYaw(z);
      this.group.add(wrap);
      this.obstacles.push({
        mesh: wrap,
        kind: 'threewheel',
        lane,
        x,
        z,
        halfW: 0.85,
        halfL: 1.6,
        height: 1.4,
        speed: 6.5,
        hit: false,
      });
      return;
    }
    const laneJitter = ((this.patternIndex % 3) - 1) * 0.7;
    const x = LANE_X[lane] + laneJitter;
    const wrap = new THREE.Group();
    const colors = [0xf7b731, 0x4b7bec, 0xeb3b5a];
    const bodyMat = makeToonMaterial(colors[this.patternIndex % colors.length]);
    const glassMat = makeToonMaterial(0x2f3e4e);
    const tireMat = makeToonMaterial(0x18181c);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.72, 3.5), bodyMat);
    chassis.position.y = 0.62;
    chassis.castShadow = true;
    addOutlineMesh(chassis, 0.04);
    wrap.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.62, 1.8), bodyMat);
    cabin.position.set(0, 1.24, 0.1);
    addOutlineMesh(cabin, 0.04);
    wrap.add(cabin);

    const win = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.42, 1.45), glassMat);
    win.position.set(0, 1.26, 0.1);
    wrap.add(win);

    for (const wx of [-0.9, 0.9]) {
      for (const wz of [-1.05, 1.05]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.24, 12), tireMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.35, wz);
        wrap.add(wheel);
      }
    }

    wrap.position.set(getRoadCenterX(z) + x, getRoadHeight(z), z);
    wrap.rotation.y = getRoadYaw(z);
    this.group.add(wrap);
    this.obstacles.push({
      mesh: wrap,
      kind: 'sedan',
      lane,
      x,
      z,
      halfW: 1.0,
      halfL: 1.85,
      height: 1.6,
      speed: 6.5,
      hit: false,
    });
  }

  private spawnPigeonFlock(z: number, lane: number): void {
    const baseX = LANE_X[lane];
    const count = 3;
    for (let i = 0; i < count; i++) {
      const wrap = new THREE.Group();
      let wingL: THREE.Object3D | null = null;
      let wingR: THREE.Object3D | null = null;
      if (this.pigeonTemplate) {
        const clone = this.pigeonTemplate.clone(true);
        clone.scale.setScalar(1.05);
        wingL = clone.getObjectByName('Wing_L') ?? null;
        wingR = clone.getObjectByName('Wing_R') ?? null;
        wrap.add(clone);
      } else {
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), makeToonMaterial(0x8892a0));
        body.position.y = 0.32;
        addOutlineMesh(body, 0.025);
        wrap.add(body);
      }
      const px = baseX + (i - 1) * 1.25;
      const pz = z + (i % 2 === 0 ? -0.6 : 0.6);
      const py = getRoadHeight(pz);
      wrap.position.set(getRoadCenterX(pz) + px, py, pz);
      wrap.rotation.y = Math.random() * Math.PI * 2;
      this.group.add(wrap);

      this.pigeons.push({
        mesh: wrap,
        wingL,
        wingR,
        x: px,
        y: py,
        z: pz,
        vx: 0,
        vy: 0,
        vz: 0,
        wanderDir: i % 2 === 0 ? 1 : -1,
        scattered: false,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public spawnFeatherBurst(x: number, y: number, z: number): void {
    const mat = makeToonMaterial(0xeef2f7);
    const geo = new THREE.PlaneGeometry(0.28, 0.14);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(getRoadCenterX(z) + x, y + 0.5, z);
      m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.group.add(m);
      this.feathers.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 6,
        vy: 3.5 + Math.random() * 4.5,
        vz: (Math.random() - 0.5) * 4,
        life: 0.9,
      });
    }
  }

  private smokeAccum = 0;

  public emitSmoke(worldX: number, y: number, z: number, dt: number): void {
    this.smokeAccum += dt;
    if (this.smokeAccum < 0.022) return;
    this.smokeAccum = 0;

    const mat = makeToonMaterial(0xdbe2ea);
    for (let i = 0; i < 2; i++) {
      const geo = new THREE.SphereGeometry(0.32 + Math.random() * 0.22, 8, 6);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(worldX + (Math.random() - 0.5) * 0.55, y + Math.random() * 0.15, z + (Math.random() - 0.5) * 0.25);
      addOutlineMesh(m, 0.028);
      this.group.add(m);
      this.feathers.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 1.1,
        vy: 0.9 + Math.random() * 1.0,
        vz: 2.2 + Math.random() * 1.2,
        life: 0.65,
      });
    }
  }

  public spawnCrashVfx(worldX: number, y: number, z: number): void {
    const colors = [0xffd93b, 0xff7b29, 0xe83f48];
    const geo = new THREE.OctahedronGeometry(0.32, 0);
    for (let i = 0; i < 16; i++) {
      const mat = makeToonMaterial(colors[i % colors.length], {
        emissive: colors[i % colors.length],
        emissiveIntensity: 0.5,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(worldX, y, z);
      addOutlineMesh(m, 0.03);
      this.group.add(m);
      const angle = (i / 16) * Math.PI * 2;
      const spd = 6 + Math.random() * 6;
      this.feathers.push({
        mesh: m,
        vx: Math.cos(angle) * spd,
        vy: 3.5 + Math.random() * 5.0,
        vz: Math.sin(angle) * spd,
        life: 0.75,
      });
    }
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    hasMagnet: boolean,
    onCoin: () => void,
    onPigeonScatter: () => void,
  ): void {
    this.populateAhead(playerPos.z);

    // Update coins (spin, magnet pull, pickup)
    const magnetRange = hasMagnet ? 9.5 : 0;
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      if (c.collected || c.z > playerPos.z + 18) {
        this.group.remove(c.mesh);
        this.coins.splice(i, 1);
        continue;
      }
      c.phase += dt * 4.2;
      c.mesh.rotation.y = c.phase;

      const dx = playerPos.x - c.x;
      const dy = playerPos.y + 1.0 - c.y;
      const dz = playerPos.z - c.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (hasMagnet && distSq < magnetRange * magnetRange && c.z < playerPos.z + 2) {
        const pull = Math.min(1, dt * 9.5);
        c.x += dx * pull;
        c.y += dy * pull;
        c.z += dz * pull;
        c.mesh.position.set(getRoadCenterX(c.z) + c.x, c.y, c.z);
      } else {
        c.mesh.position.y = c.y + Math.sin(c.phase * 1.3) * 0.14;
      }

      if (distSq < 2.9) {
        c.collected = true;
        onCoin();
      }
    }

    // Cleanup passed ramps
    for (let i = this.ramps.length - 1; i >= 0; i--) {
      if (this.ramps[i].z > playerPos.z + 20) {
        this.group.remove(this.ramps[i].mesh);
        this.ramps.splice(i, 1);
      }
    }

    // Update moving obstacles (buses/sedans/threewheel follow road elevation & slope)
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (o.kind === 'threewheel' && !o.hit && !o.dodged) {
        if (Math.abs(o.z - playerPos.z) < 5.5 && Math.abs(o.x - playerPos.x) < 3.6) {
          o.dodged = true;
          o.crashDir = o.x < 0 ? -1 : 1;
          o.crashTimer = 0;
        }
      }
      if (o.dodged) {
        o.crashTimer = (o.crashTimer ?? 0) + dt;
        const dir = o.crashDir ?? 1;
        // Swerve off the road until hitting the roadside buildings/trees (~10.5m)
        if (Math.abs(o.x) < 10.5) {
          o.x += dir * 9.5 * dt;
          o.z -= Math.max(0, o.speed - o.crashTimer * 3.5) * dt;
          // Tip over onto its side (Mr. Bean style)
          const targetRoll = dir * (Math.PI / 2);
          o.mesh.rotation.z += (targetRoll - o.mesh.rotation.z) * Math.min(1, dt * 6.5);
          o.mesh.rotation.y += dir * 1.8 * dt;
        }
        const y = getRoadHeight(o.z);
        o.mesh.position.set(getRoadCenterX(o.z) + o.x, y, o.z);
        o.mesh.rotation.y = getRoadYaw(o.z);
      } else if (o.speed > 0) {
        o.z -= o.speed * dt;
        const y = getRoadHeight(o.z);
        const slope = getRoadSlope(o.z);
        o.mesh.position.set(getRoadCenterX(o.z) + o.x, y, o.z);
        o.mesh.rotation.y = getRoadYaw(o.z);
        o.mesh.rotation.x = Math.atan(slope);
      }
      if (o.z > playerPos.z + 22) {
        this.group.remove(o.mesh);
        this.obstacles.splice(i, 1);
      }
    }

    // Update wandering & scattering pigeons
    const pigeonBound = ROAD_HALF_WIDTH - 1.1;
    let scatteredThisFrame = false;
    for (let i = this.pigeons.length - 1; i >= 0; i--) {
      const p = this.pigeons[i];
      p.phase += dt * (p.scattered ? 26 : 9);

      if (!p.scattered) {
        // Wander gently across lanes pecking at the ground
        p.x += p.wanderDir * 1.45 * dt;
        if (p.x > pigeonBound) p.wanderDir = -1;
        if (p.x < -pigeonBound) p.wanderDir = 1;
        p.y = getRoadHeight(p.z);
        p.mesh.position.set(getRoadCenterX(p.z) + p.x, p.y, p.z);
        // Cute pecking nod
        p.mesh.rotation.x = Math.max(0, Math.sin(p.phase)) * 0.32;
        p.mesh.rotation.y = p.wanderDir > 0 ? Math.PI / 2 : -Math.PI / 2;

        // Scatter when car approaches!
        const distZ = playerPos.z - p.z;
        const distX = Math.abs(playerPos.x - p.x);
        if (distZ > -2 && distZ < 15 && distX < 4.8) {
          p.scattered = true;
          p.vx = (p.x >= playerPos.x ? 1 : -1) * (4.5 + Math.random() * 4);
          p.vy = 7.5 + Math.random() * 3.5;
          p.vz = -4 - Math.random() * 4;
          this.spawnFeatherBurst(p.x, p.y, p.z);
          scatteredThisFrame = true;
        }
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.mesh.position.set(getRoadCenterX(p.z) + p.x, p.y, p.z);
        p.mesh.rotation.x = -0.35;
        const flap = Math.sin(p.phase) * 0.9;
        if (p.wingL) p.wingL.rotation.z = flap;
        if (p.wingR) p.wingR.rotation.z = -flap;
      }

      if (p.z > playerPos.z + 18 || p.y > getRoadHeight(p.z) + 26) {
        this.group.remove(p.mesh);
        this.pigeons.splice(i, 1);
      }
    }

    if (scatteredThisFrame) {
      onPigeonScatter();
    }

    // Update feather bursts
    for (let i = this.feathers.length - 1; i >= 0; i--) {
      const f = this.feathers[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.group.remove(f.mesh);
        this.feathers.splice(i, 1);
        continue;
      }
      f.vy -= 5.5 * dt;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.position.z += f.vz * dt;
      f.mesh.rotation.x += dt * 6;
      f.mesh.rotation.y += dt * 5;
      f.mesh.scale.setScalar(Math.max(0.01, f.life));
    }
  }
}
