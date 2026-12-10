// src/main.ts
import * as THREE4 from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// src/audio.ts
import { Howl, Howler } from "howler";
var AudioManager = class {
  unlocked = false;
  muted = false;
  bgm;
  engine;
  rain;
  engineId = null;
  rainId = null;
  sfx;
  constructor(initialMuted = false) {
    this.muted = initialMuted;
    Howler.mute(this.muted);
    this.bgm = new Howl({
      src: ["assets/audio/bgm_chase.mp3"],
      loop: true,
      volume: 0.34,
      preload: true
    });
    this.engine = new Howl({
      src: ["assets/audio/sfx_engine.wav"],
      loop: true,
      volume: 0.16,
      preload: true
    });
    this.rain = new Howl({
      src: ["assets/audio/sfx_rain.wav"],
      loop: true,
      volume: 0,
      preload: true
    });
    this.sfx = {
      coin: new Howl({ src: ["assets/audio/sfx_coin.wav"], volume: 0.45 }),
      jump: new Howl({ src: ["assets/audio/sfx_jump.wav"], volume: 0.5 }),
      land: new Howl({ src: ["assets/audio/sfx_land.wav"], volume: 0.48 }),
      crash: new Howl({ src: ["assets/audio/sfx_crash.wav"], volume: 0.58 }),
      pigeon: new Howl({ src: ["assets/audio/sfx_pigeon.wav"], volume: 0.42 }),
      upgrade: new Howl({ src: ["assets/audio/sfx_upgrade.wav"], volume: 0.55 }),
      click: new Howl({ src: ["assets/audio/sfx_click.wav"], volume: 0.4 })
    };
  }
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    if (!this.bgm.playing()) {
      this.bgm.play();
    }
  }
  isMuted() {
    return this.muted;
  }
  setMuted(m) {
    this.muted = m;
    Howler.mute(this.muted);
  }
  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }
  play(name, rate = 1) {
    if (!this.unlocked || this.muted) return;
    const h = this.sfx[name];
    const id = h.play();
    if (rate !== 1) {
      h.rate(rate, id);
    }
  }
  setDrivingAudio(active, speedNorm, rainLevel) {
    if (!this.unlocked) return;
    if (active && !this.muted) {
      if (this.engineId === null || !this.engine.playing(this.engineId)) {
        this.engineId = this.engine.play();
      }
      const targetRate = 0.72 + Math.min(1.2, Math.max(0, speedNorm)) * 0.88;
      this.engine.rate(targetRate, this.engineId);
      this.engine.volume(0.11 + Math.min(1, speedNorm) * 0.11, this.engineId);
    } else if (this.engineId !== null && this.engine.playing(this.engineId)) {
      this.engine.stop(this.engineId);
      this.engineId = null;
    }
    if (active && rainLevel > 0.02 && !this.muted) {
      if (this.rainId === null || !this.rain.playing(this.rainId)) {
        this.rainId = this.rain.play();
      }
      this.rain.volume(rainLevel * 0.28, this.rainId);
    } else if (this.rainId !== null && this.rain.playing(this.rainId)) {
      this.rain.stop(this.rainId);
      this.rainId = null;
    }
  }
};

// src/entities.ts
import * as THREE3 from "three";

// src/road.ts
import * as THREE2 from "three";

// src/toon.ts
import * as THREE from "three";
var sharedGradientMap = null;
var outlineMaterials = /* @__PURE__ */ new Map();
function getToonGradientMap() {
  if (sharedGradientMap) return sharedGradientMap;
  const data = new Uint8Array([
    105,
    105,
    105,
    255,
    168,
    168,
    168,
    255,
    222,
    222,
    222,
    255,
    255,
    255,
    255,
    255
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedGradientMap = tex;
  return tex;
}
function getOutlineMaterial(thickness = 0.032) {
  const key = Math.round(thickness * 1e3);
  const existing = outlineMaterials.get(key);
  if (existing) return existing;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(1315864) }
    },
    vertexShader: `
      uniform float uThickness;
      void main() {
        vec3 displaced = position + normal * uThickness;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `
  });
  outlineMaterials.set(key, mat);
  return mat;
}
function makeToonMaterial(color, options) {
  const mat = new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradientMap(),
    map: options?.map ?? null,
    emissive: options?.emissive ? new THREE.Color(options.emissive) : new THREE.Color(0),
    emissiveIntensity: options?.emissiveIntensity ?? 0
  });
  return mat;
}
function addOutlineMesh(mesh, thickness = 0.032) {
  const outline = new THREE.Mesh(mesh.geometry, getOutlineMaterial(thickness));
  outline.name = `${mesh.name}_outline`;
  outline.castShadow = false;
  outline.receiveShadow = false;
  mesh.add(outline);
  return outline;
}
function applyComicStyle(root, outlineThickness = 0.03, castShadow = true) {
  const meshes = [];
  root.traverse((obj) => {
    if (obj.isMesh) {
      meshes.push(obj);
    }
  });
  for (const mesh of meshes) {
    if (mesh.name.endsWith("_outline")) continue;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    const convertMat = (m) => {
      const std = m;
      const color = std.color ? std.color.clone() : new THREE.Color(16777215);
      const hsl = { h: 0, s: 0, l: 0 };
      color.getHSL(hsl);
      color.setHSL(hsl.h, Math.min(1, hsl.s * 1.12), Math.min(0.92, hsl.l * 1.04));
      const toon = new THREE.MeshToonMaterial({
        color,
        map: std.map ?? null,
        gradientMap: getToonGradientMap()
      });
      if (m.name && (m.name.includes("Headlight") || m.name.includes("LampShade") || m.name.includes("BusLight"))) {
        toon.emissive = new THREE.Color(16769126);
        toon.emissiveIntensity = 0.45;
      }
      if (m.name && m.name.includes("Taillight")) {
        toon.emissive = new THREE.Color(16722486);
        toon.emissiveIntensity = 0.35;
      }
      return toon;
    };
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(convertMat);
    } else if (mesh.material) {
      mesh.material = convertMat(mesh.material);
    }
    if (outlineThickness > 0) {
      addOutlineMesh(mesh, outlineThickness);
    }
  }
}
function createChevronRampTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffd93b";
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = "#141418";
  for (let y = 40; y < 500; y += 110) {
    ctx.beginPath();
    ctx.moveTo(28, y + 65);
    ctx.lineTo(128, y);
    ctx.lineTo(228, y + 65);
    ctx.lineTo(228, y + 102);
    ctx.lineTo(128, y + 38);
    ctx.lineTo(28, y + 102);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = "#141418";
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 238, 494);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function createBarrierStripeTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffd93b";
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = "#141418";
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 24, 64);
    ctx.lineTo(x + 48, 0);
    ctx.lineTo(x + 24, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = "#141418";
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 56);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// src/road.ts
var ROAD_WIDTH = 13.6;
var ROAD_HALF_WIDTH = ROAD_WIDTH * 0.5;
var LANE_X = [-ROAD_WIDTH * 0.25, ROAD_WIDTH * 0.25];
var CAR_MAX_X = ROAD_HALF_WIDTH - 1.15;
var SIDEWALK_WIDTH = 4.6;
function getRoadHeight(z) {
  const d = Math.max(0, -z);
  const intro = Math.min(1, d / 28);
  const smoothIntro = intro * intro * (3 - 2 * intro);
  const rolling = Math.sin(d * 0.032) * 3.4 + Math.cos(d * 0.0145) * 4.2 - 4.2;
  const steepZone = Math.max(0, Math.sin(d * 85e-4 - 0.6));
  const steepWave = Math.sin(d * 0.062) * 5.8 * steepZone;
  return smoothIntro * (rolling + steepWave);
}
function getRoadCenterX(z) {
  const d = Math.max(0, -z);
  const intro = Math.min(1, d / 32);
  const smoothIntro = intro * intro * (3 - 2 * intro);
  const sCurve = Math.sin(d * 0.018) * 14 + Math.sin(d * 75e-4 + 0.9) * 18;
  return smoothIntro * sCurve;
}
function getRoadYaw(z) {
  const eps = 0.5;
  const dx = getRoadCenterX(z - eps) - getRoadCenterX(z + eps);
  const dz = -2 * eps;
  return Math.atan2(-dx, -dz);
}
function getRoadSlope(z) {
  const eps = 0.25;
  const hAhead = getRoadHeight(z - eps);
  const hBehind = getRoadHeight(z + eps);
  return (hAhead - hBehind) / (2 * eps);
}
function getSlopeLabel(slope) {
  if (slope > 0.14) return { label: "STEEP CLIMB!", kind: "uphill" };
  if (slope > 0.055) return { label: "UPHILL", kind: "uphill" };
  if (slope < -0.14) return { label: "STEEP DROP!", kind: "downhill" };
  if (slope < -0.055) return { label: "DOWNHILL", kind: "downhill" };
  return { label: "ROLLING", kind: "flat" };
}
var EndlessRoadSystem = class {
  group = new THREE2.Group();
  roadMesh;
  roadMat;
  leftWalkMesh;
  rightWalkMesh;
  leftVergeMesh;
  rightVergeMesh;
  leftCurbMesh;
  rightCurbMesh;
  segCount = 96;
  backLen = 22;
  aheadLen = 170;
  sceneryRows = [];
  nextRowZ = -10;
  rowSpacing = 14;
  rowIndex = 0;
  horizonGroup = new THREE2.Group();
  rainLines;
  rainPositions;
  rainCount = 420;
  brickTex;
  boothTemplate = null;
  buildingTemplate = null;
  towerTemplate = null;
  roadsideTowerTemplate = null;
  treeTemplate = null;
  lampTemplate = null;
  constructor(roadTex, sidewalkTex, brickTex, boothTemplate, buildingTemplate = null, towerTemplate = null, treeTemplate = null, lampTemplate = null) {
    this.brickTex = brickTex;
    this.boothTemplate = boothTemplate;
    this.buildingTemplate = buildingTemplate;
    this.towerTemplate = towerTemplate;
    this.treeTemplate = treeTemplate;
    this.lampTemplate = lampTemplate;
    if (towerTemplate) {
      const rt = towerTemplate.clone(true);
      rt.scale.multiplyScalar(22 / 70);
      this.roadsideTowerTemplate = rt;
    }
    roadTex.wrapS = THREE2.RepeatWrapping;
    roadTex.wrapT = THREE2.RepeatWrapping;
    roadTex.anisotropy = 8;
    sidewalkTex.wrapS = THREE2.RepeatWrapping;
    sidewalkTex.wrapT = THREE2.RepeatWrapping;
    sidewalkTex.anisotropy = 4;
    brickTex.wrapS = THREE2.RepeatWrapping;
    brickTex.wrapT = THREE2.RepeatWrapping;
    this.roadMat = makeToonMaterial(16777215, { map: roadTex });
    const walkMat = makeToonMaterial(16777215, { map: sidewalkTex });
    const grassTex = createGrassTexture();
    const vergeMat = makeToonMaterial(16777215, { map: grassTex });
    const curbMat = makeToonMaterial(14604748);
    this.roadMesh = this.createRibbonMesh(ROAD_WIDTH, this.roadMat, true);
    this.leftWalkMesh = this.createRibbonMesh(SIDEWALK_WIDTH, walkMat, true);
    this.rightWalkMesh = this.createRibbonMesh(SIDEWALK_WIDTH, walkMat, true);
    this.leftVergeMesh = this.createRibbonMesh(32, vergeMat, false);
    this.rightVergeMesh = this.createRibbonMesh(32, vergeMat, false);
    this.leftCurbMesh = this.createRibbonMesh(0.45, curbMat, false);
    this.rightCurbMesh = this.createRibbonMesh(0.45, curbMat, false);
    this.group.add(
      this.roadMesh,
      this.leftWalkMesh,
      this.rightWalkMesh,
      this.leftVergeMesh,
      this.rightVergeMesh,
      this.leftCurbMesh,
      this.rightCurbMesh
    );
    this.buildHorizonBackdrop();
    this.buildRainParticles();
    for (let i = 0; i < 16; i++) {
      this.spawnSceneryRow(this.nextRowZ);
      this.nextRowZ -= this.rowSpacing;
    }
    this.update(0, 0, 0);
  }
  createRibbonMesh(width, mat, receiveShadow) {
    const geom = new THREE2.PlaneGeometry(width, 1, 1, this.segCount);
    const mesh = new THREE2.Mesh(geom, mat);
    mesh.receiveShadow = receiveShadow;
    mesh.castShadow = false;
    mesh.frustumCulled = false;
    return mesh;
  }
  updateRibbon(mesh, centerX, width, yOffset, zStart, zEnd, uvScaleZ, uvRepeatX = 1) {
    const geom = mesh.geometry;
    const pos = geom.attributes.position;
    const uv = geom.attributes.uv;
    const halfW = width * 0.5;
    const totalLen = zStart - zEnd;
    for (let i = 0; i <= this.segCount; i++) {
      const t = i / this.segCount;
      const z = zEnd + t * totalLen;
      const cx = getRoadCenterX(z);
      const y = getRoadHeight(z) + yOffset;
      const yaw = getRoadYaw(z);
      const nx = Math.cos(yaw);
      const nz = -Math.sin(yaw);
      const vCoord = -z * uvScaleZ;
      const idx0 = i * 2;
      const idx1 = idx0 + 1;
      const leftOff = centerX - halfW;
      const rightOff = centerX + halfW;
      pos.setXYZ(idx0, cx + nx * leftOff, y, z + nz * leftOff);
      pos.setXYZ(idx1, cx + nx * rightOff, y, z + nz * rightOff);
      uv.setXY(idx0, 0, vCoord);
      uv.setXY(idx1, uvRepeatX, vCoord);
    }
    pos.needsUpdate = true;
    uv.needsUpdate = true;
    geom.computeVertexNormals();
  }
  buildHorizonBackdrop() {
    const stoneMat = makeToonMaterial(15255434);
    const roofMat = makeToonMaterial(3820126);
    const faceMat = makeToonMaterial(16775132, { emissive: 16771230, emissiveIntensity: 0.35 });
    const handMat = makeToonMaterial(1315864);
    const skylineMat = makeToonMaterial(8956104);
    const tower = new THREE2.Group();
    const shaft = new THREE2.Mesh(new THREE2.BoxGeometry(9, 46, 9), stoneMat);
    shaft.position.y = 23;
    addOutlineMesh(shaft, 0.22);
    tower.add(shaft);
    const belfry = new THREE2.Mesh(new THREE2.BoxGeometry(10.2, 11, 10.2), stoneMat);
    belfry.position.y = 48;
    addOutlineMesh(belfry, 0.22);
    tower.add(belfry);
    const clockFace = new THREE2.Mesh(new THREE2.CircleGeometry(3.8, 20), faceMat);
    clockFace.position.set(0, 48, 5.2);
    tower.add(clockFace);
    const handH = new THREE2.Mesh(new THREE2.BoxGeometry(0.45, 2.2, 0.2), handMat);
    handH.position.set(0, 48.8, 5.3);
    tower.add(handH);
    const handM = new THREE2.Mesh(new THREE2.BoxGeometry(2.6, 0.4, 0.2), handMat);
    handM.position.set(1.1, 48, 5.3);
    tower.add(handM);
    const spire = new THREE2.Mesh(new THREE2.ConeGeometry(6.8, 19, 4), roofMat);
    spire.position.y = 62.5;
    spire.rotation.y = Math.PI / 4;
    addOutlineMesh(spire, 0.22);
    tower.add(spire);
    tower.position.set(22, -6, 0);
    this.horizonGroup.add(tower);
    const blocks = [
      [-65, 16, 18],
      [-44, 24, 14],
      [-26, 18, 16],
      [-8, 14, 14],
      [44, 20, 16],
      [64, 15, 18],
      [84, 22, 16]
    ];
    for (const [bx, bh, bw] of blocks) {
      const b = new THREE2.Mesh(new THREE2.BoxGeometry(bw, bh, 10), skylineMat);
      b.position.set(bx, bh * 0.5 - 8, 6);
      this.horizonGroup.add(b);
    }
    const cloudMat = makeToonMaterial(16777215);
    const cloudPositions = [
      [-54, 48, -10],
      [-14, 58, -16],
      [38, 54, -8],
      [68, 44, -14]
    ];
    for (const [cx, cy, cz] of cloudPositions) {
      const c = new THREE2.Group();
      const s1 = new THREE2.Mesh(new THREE2.SphereGeometry(6.2, 12, 10), cloudMat);
      const s2 = new THREE2.Mesh(new THREE2.SphereGeometry(4.6, 12, 10), cloudMat);
      s2.position.set(-5.2, -1, 0);
      const s3 = new THREE2.Mesh(new THREE2.SphereGeometry(4.8, 12, 10), cloudMat);
      s3.position.set(5.4, -0.8, 0);
      c.add(s1, s2, s3);
      c.position.set(cx, cy, cz);
      this.horizonGroup.add(c);
    }
    this.group.add(this.horizonGroup);
  }
  buildRainParticles() {
    const geom = new THREE2.BufferGeometry();
    this.rainPositions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const x = (Math.random() - 0.5) * 34;
      const y = Math.random() * 20;
      const z = (Math.random() - 0.5) * 52;
      const idx = i * 6;
      this.rainPositions[idx] = x;
      this.rainPositions[idx + 1] = y;
      this.rainPositions[idx + 2] = z;
      this.rainPositions[idx + 3] = x - 0.16;
      this.rainPositions[idx + 4] = y - 1.15;
      this.rainPositions[idx + 5] = z;
    }
    geom.setAttribute("position", new THREE2.BufferAttribute(this.rainPositions, 3));
    const mat = new THREE2.LineBasicMaterial({
      color: 14217471,
      transparent: true,
      opacity: 0
    });
    this.rainLines = new THREE2.LineSegments(geom, mat);
    this.rainLines.frustumCulled = false;
    this.group.add(this.rainLines);
  }
  buildTownhouse(seed) {
    const g = new THREE2.Group();
    const w = 8.4 + seed % 3 * 1.4;
    const h = 9.5 + seed % 4 * 2.8;
    const d = 9;
    const tints = [16777215, 16772829, 15914965, 14676202, 16445642];
    const tint = tints[seed % tints.length];
    const facadeMat = makeToonMaterial(tint, { map: this.brickTex });
    const body = new THREE2.Mesh(new THREE2.BoxGeometry(w, h, d), facadeMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    addOutlineMesh(body, 0.09);
    g.add(body);
    const roofColors = [4016214, 6044732, 2968147];
    const roofMat = makeToonMaterial(roofColors[seed % roofColors.length]);
    const roof = new THREE2.Mesh(new THREE2.BoxGeometry(w + 0.5, 1, d + 0.5), roofMat);
    roof.position.y = h + 0.5;
    addOutlineMesh(roof, 0.07);
    g.add(roof);
    const chim = new THREE2.Mesh(new THREE2.BoxGeometry(1.1, 1.8, 1.1), makeToonMaterial(12077625));
    chim.position.set(w * 0.22, h + 1.6, 0);
    addOutlineMesh(chim, 0.05);
    g.add(chim);
    return g;
  }
  buildStreetLamp() {
    const g = new THREE2.Group();
    const ironMat = makeToonMaterial(2040876);
    const glowMat = makeToonMaterial(16773273, { emissive: 16767322, emissiveIntensity: 0.7 });
    const pole = new THREE2.Mesh(new THREE2.CylinderGeometry(0.09, 0.14, 4.8, 8), ironMat);
    pole.position.y = 2.4;
    pole.castShadow = true;
    addOutlineMesh(pole, 0.025);
    g.add(pole);
    const lantern = new THREE2.Mesh(new THREE2.BoxGeometry(0.42, 0.56, 0.42), glowMat);
    lantern.position.y = 5.05;
    addOutlineMesh(lantern, 0.03);
    g.add(lantern);
    const cap = new THREE2.Mesh(new THREE2.ConeGeometry(0.38, 0.32, 4), ironMat);
    cap.position.y = 5.48;
    cap.rotation.y = Math.PI / 4;
    g.add(cap);
    return g;
  }
  buildTree() {
    const g = new THREE2.Group();
    const trunkMat = makeToonMaterial(7226150);
    const leafMat = makeToonMaterial(3126613);
    const trunk = new THREE2.Mesh(new THREE2.CylinderGeometry(0.24, 0.34, 2.2, 8), trunkMat);
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    addOutlineMesh(trunk, 0.03);
    g.add(trunk);
    const foliage1 = new THREE2.Mesh(new THREE2.SphereGeometry(1.45, 10, 8), leafMat);
    foliage1.position.y = 3;
    foliage1.castShadow = true;
    addOutlineMesh(foliage1, 0.05);
    g.add(foliage1);
    const foliage2 = new THREE2.Mesh(new THREE2.SphereGeometry(1.05, 10, 8), leafMat);
    foliage2.position.set(0.65, 3.8, 0.2);
    addOutlineMesh(foliage2, 0.045);
    g.add(foliage2);
    return g;
  }
  spawnSceneryRow(z) {
    const idx = this.rowIndex++;
    const y = getRoadHeight(z);
    const rowGroup = new THREE2.Group();
    rowGroup.position.set(getRoadCenterX(z), y, z);
    rowGroup.rotation.y = getRoadYaw(z);
    const houseX = ROAD_HALF_WIDTH + SIDEWALK_WIDTH + 5.2;
    if (this.buildingTemplate || this.roadsideTowerTemplate) {
      const pickModel = () => {
        if (this.buildingTemplate && this.roadsideTowerTemplate) {
          return (Math.random() < 0.3 ? this.roadsideTowerTemplate : this.buildingTemplate).clone(true);
        }
        return (this.buildingTemplate ?? this.roadsideTowerTemplate).clone(true);
      };
      const leftHouse = pickModel();
      leftHouse.position.set(-houseX, 0, 0);
      leftHouse.rotation.y = Math.PI / 2;
      rowGroup.add(leftHouse);
      const rightHouse = pickModel();
      rightHouse.position.set(houseX, 0, 0);
      rightHouse.rotation.y = -Math.PI / 2;
      rowGroup.add(rightHouse);
      if (this.treeTemplate) {
        if (Math.random() < 0.5) {
          const tL = this.treeTemplate.clone(true);
          tL.position.set(-(houseX - 2.6), 0, 4.5);
          rowGroup.add(tL);
        }
        if (Math.random() < 0.5) {
          const tR = this.treeTemplate.clone(true);
          tR.position.set(houseX - 2.6, 0, -4.5);
          rowGroup.add(tR);
        }
      }
    } else {
      const leftHouse = this.buildTownhouse(idx * 3 + 1);
      leftHouse.position.set(-houseX, 0, 0);
      rowGroup.add(leftHouse);
      const rightHouse = this.buildTownhouse(idx * 5 + 2);
      rightHouse.position.set(houseX, 0, 0);
      rowGroup.add(rightHouse);
    }
    const side = idx % 2 === 0 ? -1 : 1;
    const lamp = this.lampTemplate ? this.lampTemplate.clone(true) : this.buildStreetLamp();
    lamp.position.set(side * (ROAD_HALF_WIDTH + 0.95), 0.14, -2);
    rowGroup.add(lamp);
    if (idx % 3 === 0 && this.boothTemplate) {
      const booth = this.boothTemplate.clone(true);
      booth.position.set(-side * (ROAD_HALF_WIDTH + 2.2), 0.14, 1.5);
      booth.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      rowGroup.add(booth);
    } else {
      const tree = this.buildTree();
      tree.position.set(-side * (ROAD_HALF_WIDTH + 2.65), 0.14, 1);
      rowGroup.add(tree);
    }
    this.group.add(rowGroup);
    this.sceneryRows.push({ z, group: rowGroup });
  }
  update(playerZ, dt, rainIntensity) {
    const zStart = playerZ + this.backLen;
    const zEnd = playerZ - this.aheadLen;
    this.updateRibbon(this.roadMesh, 0, ROAD_WIDTH + 0.6, 0, zStart, zEnd, 0.075, 1);
    this.updateRibbon(this.leftCurbMesh, -(ROAD_HALF_WIDTH + 0.22), 0.55, 0.12, zStart, zEnd, 0.2, 1);
    this.updateRibbon(this.rightCurbMesh, ROAD_HALF_WIDTH + 0.22, 0.55, 0.12, zStart, zEnd, 0.2, 1);
    this.updateRibbon(this.leftWalkMesh, -(ROAD_HALF_WIDTH + 0.45 + SIDEWALK_WIDTH * 0.5), SIDEWALK_WIDTH, 0.14, zStart, zEnd, 0.22, 1.3);
    this.updateRibbon(this.rightWalkMesh, ROAD_HALF_WIDTH + 0.45 + SIDEWALK_WIDTH * 0.5, SIDEWALK_WIDTH, 0.14, zStart, zEnd, 0.22, 1.3);
    this.updateRibbon(this.leftVergeMesh, -(ROAD_HALF_WIDTH + SIDEWALK_WIDTH + 16), 32, 0.08, zStart, zEnd, 0.1, 4);
    this.updateRibbon(this.rightVergeMesh, ROAD_HALF_WIDTH + SIDEWALK_WIDTH + 16, 32, 0.08, zStart, zEnd, 0.1, 4);
    this.roadMat.color.setHex(rainIntensity > 0.1 ? 13294576 : 16777215);
    while (this.sceneryRows.length > 0 && this.sceneryRows[0].z > playerZ + 28) {
      const old = this.sceneryRows.shift();
      this.group.remove(old.group);
    }
    while (this.nextRowZ > playerZ - 175) {
      this.spawnSceneryRow(this.nextRowZ);
      this.nextRowZ -= this.rowSpacing;
    }
    const baseY = getRoadHeight(playerZ);
    this.horizonGroup.position.set(getRoadCenterX(playerZ), baseY - 4, playerZ - 165);
    this.horizonGroup.rotation.y = getRoadYaw(playerZ) * 0.35;
    const rainMat = this.rainLines.material;
    rainMat.opacity = rainIntensity * 0.72;
    this.rainLines.visible = rainIntensity > 0.02;
    if (this.rainLines.visible) {
      this.rainLines.position.set(0, baseY, playerZ - 12);
      const fall = 36 * dt;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        let y = this.rainPositions[idx + 1] - fall;
        if (y < -2) {
          y = 18 + Math.random() * 4;
          const x = (Math.random() - 0.5) * 42;
          const z = (Math.random() - 0.5) * 48;
          this.rainPositions[idx] = x;
          this.rainPositions[idx + 2] = z;
          this.rainPositions[idx + 3] = x - 0.18;
          this.rainPositions[idx + 5] = z;
        }
        this.rainPositions[idx + 1] = y;
        this.rainPositions[idx + 4] = y - 1.15;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }
  }
  reset() {
    for (const r of this.sceneryRows) {
      this.group.remove(r.group);
    }
    this.sceneryRows = [];
    this.nextRowZ = -10;
    this.rowIndex = 0;
    for (let i = 0; i < 16; i++) {
      this.spawnSceneryRow(this.nextRowZ);
      this.nextRowZ -= this.rowSpacing;
    }
    this.update(0, 0, 0);
  }
};
function prepareNormalizedTemplate(scene, targetHeight, _outlineScale, castShadow = false) {
  scene.traverse((obj) => {
    if (obj.isPoints || obj.isLine || obj.isSprite) {
      obj.visible = false;
    } else if (obj.isMesh) {
      obj.castShadow = castShadow;
      obj.receiveShadow = false;
    }
  });
  const rawBox = new THREE2.Box3().setFromObject(scene);
  const rawSize = new THREE2.Vector3();
  rawBox.getSize(rawSize);
  const h = Math.max(rawSize.y, 1e-3);
  scene.scale.multiplyScalar(targetHeight / h);
  const box = new THREE2.Box3().setFromObject(scene);
  scene.position.y -= box.min.y;
  const wrap = new THREE2.Group();
  wrap.add(scene);
  return wrap;
}
function prepareBoothTemplate(scene) {
  return prepareNormalizedTemplate(scene, 2.8, 0.032, false);
}
function prepareBuildingTemplate(scene) {
  return prepareNormalizedTemplate(scene, 13.5, 0.032, false);
}
function prepareTowerTemplate(scene) {
  return prepareNormalizedTemplate(scene, 70, 0.12, false);
}
function prepareTreeTemplate(scene) {
  return prepareNormalizedTemplate(scene, 6.5, 0.032, false);
}
function prepareLampTemplate(scene) {
  return prepareNormalizedTemplate(scene, 4.8, 0.032, false);
}
function createGrassTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#4fb848";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#44a83e" : "#5ec755";
    const x = i * 53 % 256;
    const y = i * 97 % 256;
    ctx.beginPath();
    ctx.arc(x, y, 14 + i % 10, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "#2f7d2b";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  for (let i = 0; i < 90; i++) {
    const x = (i * 37 + 11) % 256;
    const y = (i * 71 + 19) % 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3, y - 7);
    ctx.moveTo(x, y);
    ctx.lineTo(x + 2, y - 8);
    ctx.stroke();
  }
  const tex = new THREE2.CanvasTexture(canvas);
  tex.wrapS = THREE2.RepeatWrapping;
  tex.wrapT = THREE2.RepeatWrapping;
  tex.colorSpace = THREE2.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// src/entities.ts
var EntityManager = class {
  group = new THREE3.Group();
  coins = [];
  ramps = [];
  obstacles = [];
  pigeons = [];
  feathers = [];
  nextSpawnZ = -26;
  patternIndex = 0;
  busTemplate = null;
  pigeonTemplate = null;
  threeWheelTemplate = null;
  coinGeo = new THREE3.CylinderGeometry(0.46, 0.46, 0.14, 16);
  coinMat = makeToonMaterial(16765990, { emissive: 16754688, emissiveIntensity: 0.25 });
  rampTex = createChevronRampTexture();
  barrierTex = createBarrierStripeTexture();
  constructor(busTemplate, pigeonTemplate, threeWheelTemplate = null) {
    this.busTemplate = busTemplate;
    this.pigeonTemplate = pigeonTemplate;
    this.threeWheelTemplate = threeWheelTemplate;
    if (this.busTemplate) {
      this.busTemplate.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = false;
          obj.receiveShadow = false;
        }
      });
      const rawBox = new THREE3.Box3();
      this.busTemplate.traverse((obj) => {
        if (obj.isMesh) rawBox.expandByObject(obj);
      });
      const rawSize = new THREE3.Vector3();
      rawBox.getSize(rawSize);
      const maxHoriz = Math.max(rawSize.x, rawSize.z, 1e-3);
      this.busTemplate.scale.multiplyScalar(7.5 / maxHoriz);
      this.busTemplate.updateMatrixWorld(true);
      const box = new THREE3.Box3();
      this.busTemplate.traverse((obj) => {
        if (obj.isMesh) box.expandByObject(obj);
      });
      this.busTemplate.position.y -= box.min.y;
    }
    if (this.pigeonTemplate) {
      applyComicStyle(this.pigeonTemplate, 0.018, false);
      const box = new THREE3.Box3().setFromObject(this.pigeonTemplate);
      this.pigeonTemplate.position.y -= box.min.y;
    }
    if (this.threeWheelTemplate) {
      this.threeWheelTemplate.rotation.y = Math.PI;
      this.threeWheelTemplate.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = false;
          obj.receiveShadow = false;
        }
      });
      const rawBox = new THREE3.Box3().setFromObject(this.threeWheelTemplate);
      const rawSize = new THREE3.Vector3();
      rawBox.getSize(rawSize);
      const maxHoriz = Math.max(rawSize.x, rawSize.z, 1e-3);
      this.threeWheelTemplate.scale.multiplyScalar(4.6 / maxHoriz);
      this.threeWheelTemplate.updateMatrixWorld(true);
      const box = new THREE3.Box3().setFromObject(this.threeWheelTemplate);
      this.threeWheelTemplate.position.y -= box.min.y;
    }
  }
  reset() {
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
  populateAhead(playerZ) {
    while (this.nextSpawnZ > playerZ - 165) {
      this.spawnPattern(this.nextSpawnZ);
      this.nextSpawnZ -= 24 + this.patternIndex % 3 * 4;
    }
  }
  spawnPattern(z) {
    const idx = this.patternIndex++;
    const lane = idx % 2;
    const otherLane = 1 - lane;
    if (idx % 4 === 1) {
      const rampLane = idx % 8 === 1 ? 2 : lane;
      this.spawnRamp(z, rampLane);
      const arcX = rampLane === 2 ? LANE_X[lane] : LANE_X[rampLane];
      for (let i = 0; i < 6; i++) {
        const cz = z - 4 - i * 3.2;
        const arcY = 1 + Math.sin(i / 5 * Math.PI) * 3.8;
        this.spawnCoin(arcX, cz, arcY);
      }
      if (rampLane !== 2) {
        this.spawnCones(z - 12, rampLane);
      }
      return;
    }
    if (idx % 4 === 2) {
      this.spawnPigeonFlock(z - 3, lane);
      for (let i = 0; i < 5; i++) {
        this.spawnCoin(LANE_X[lane], z + 4 - i * 2.8, 0.9);
      }
      this.spawnBarrier(z - 11, otherLane);
      return;
    }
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
    this.spawnCones(z - 4, lane);
    for (let i = 0; i < 4; i++) {
      this.spawnCoin(LANE_X[otherLane], z + 1 - i * 3, 0.9);
    }
    if (idx > 2) {
      this.spawnPigeonFlock(z - 13, otherLane);
    }
  }
  spawnCoin(x, z, heightOffset) {
    const wrap = new THREE3.Group();
    const coin = new THREE3.Mesh(this.coinGeo, this.coinMat);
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
      phase: Math.random() * Math.PI * 2
    });
  }
  spawnRamp(z, lane) {
    const width = lane === 2 ? 11.4 : 5;
    const length = 6.4;
    const height = 1.45;
    const x = lane === 2 ? 0 : LANE_X[lane];
    const wrap = new THREE3.Group();
    const shape = new THREE3.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(length, 0);
    shape.lineTo(length, height);
    shape.closePath();
    const sideMat = makeToonMaterial(15227434);
    const topMat = makeToonMaterial(16777215, { map: this.rampTex });
    const deckLen = Math.hypot(length, height);
    const angle = Math.atan2(height, length);
    const deck = new THREE3.Mesh(new THREE3.BoxGeometry(width, 0.22, deckLen), topMat);
    deck.position.set(0, height * 0.5, 0);
    deck.rotation.x = angle;
    deck.castShadow = true;
    deck.receiveShadow = true;
    addOutlineMesh(deck, 0.045);
    wrap.add(deck);
    const support = new THREE3.Mesh(new THREE3.BoxGeometry(width - 0.16, height * 0.42, length * 0.44), sideMat);
    support.position.set(0, height * 0.21, -length * 0.24);
    addOutlineMesh(support, 0.04);
    wrap.add(support);
    const y = getRoadHeight(z);
    const slope = getRoadSlope(z);
    wrap.position.set(getRoadCenterX(z) + x, y, z);
    wrap.rotation.order = "YXZ";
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
      triggered: false
    });
  }
  spawnCones(z, lane) {
    const x = LANE_X[lane];
    const wrap = new THREE3.Group();
    const coneMat = makeToonMaterial(16739115);
    const stripeMat = makeToonMaterial(16777215);
    const baseMat = makeToonMaterial(2236968);
    for (const ox of [-1.2, 0, 1.2]) {
      const c = new THREE3.Group();
      const base = new THREE3.Mesh(new THREE3.BoxGeometry(0.62, 0.1, 0.62), baseMat);
      base.position.y = 0.05;
      const body = new THREE3.Mesh(new THREE3.ConeGeometry(0.26, 0.85, 10), coneMat);
      body.position.y = 0.5;
      body.castShadow = true;
      addOutlineMesh(body, 0.03);
      const band = new THREE3.Mesh(new THREE3.CylinderGeometry(0.14, 0.19, 0.18, 10), stripeMat);
      band.position.y = 0.55;
      c.add(base, body, band);
      c.position.set(ox, 0, Math.abs(ox) > 0 ? 0.25 : 0);
      wrap.add(c);
    }
    wrap.position.set(getRoadCenterX(z) + x, getRoadHeight(z), z);
    wrap.rotation.y = getRoadYaw(z);
    this.group.add(wrap);
    this.obstacles.push({
      mesh: wrap,
      kind: "cones",
      lane,
      x,
      z,
      halfW: 1.55,
      halfL: 0.7,
      height: 0.95,
      speed: 0,
      hit: false
    });
  }
  spawnBarrier(z, lane) {
    const x = LANE_X[lane];
    const wrap = new THREE3.Group();
    const boardMat = makeToonMaterial(16777215, { map: this.barrierTex });
    const legMat = makeToonMaterial(2895928);
    const board = new THREE3.Mesh(new THREE3.BoxGeometry(3.8, 0.72, 0.24), boardMat);
    board.position.y = 1.05;
    board.castShadow = true;
    addOutlineMesh(board, 0.04);
    wrap.add(board);
    for (const lx of [-1.45, 1.45]) {
      const leg = new THREE3.Mesh(new THREE3.BoxGeometry(0.18, 1.15, 0.45), legMat);
      leg.position.set(lx, 0.58, 0);
      addOutlineMesh(leg, 0.025);
      wrap.add(leg);
    }
    wrap.position.set(getRoadCenterX(z) + x, getRoadHeight(z), z);
    wrap.rotation.y = getRoadYaw(z);
    this.group.add(wrap);
    this.obstacles.push({
      mesh: wrap,
      kind: "barrier",
      lane,
      x,
      z,
      halfW: 1.9,
      halfL: 0.5,
      height: 1.4,
      speed: 0,
      hit: false
    });
  }
  spawnBus(z, lane) {
    const laneJitter = (this.patternIndex % 3 - 1) * 0.55;
    const x = LANE_X[lane] + laneJitter;
    const wrap = new THREE3.Group();
    if (this.busTemplate) {
      const bus = this.busTemplate.clone(true);
      bus.rotation.y = Math.PI;
      wrap.add(bus);
    } else {
      const fallback = new THREE3.Mesh(new THREE3.BoxGeometry(2.2, 3.6, 5.8), makeToonMaterial(14232363));
      fallback.position.y = 1.8;
      addOutlineMesh(fallback, 0.05);
      wrap.add(fallback);
    }
    wrap.position.set(getRoadCenterX(z) + x, getRoadHeight(z), z);
    wrap.rotation.y = getRoadYaw(z);
    this.group.add(wrap);
    this.obstacles.push({
      mesh: wrap,
      kind: "bus",
      lane,
      x,
      z,
      halfW: 1.2,
      halfL: 3.1,
      height: 3.6,
      speed: 4.5,
      // Moves steadily along road (-Z)
      hit: false
    });
  }
  spawnSedan(z, lane) {
    if (this.threeWheelTemplate) {
      const x2 = LANE_X[lane];
      const wrap2 = new THREE3.Group();
      wrap2.add(this.threeWheelTemplate.clone(true));
      wrap2.position.set(getRoadCenterX(z) + x2, getRoadHeight(z), z);
      wrap2.rotation.y = getRoadYaw(z);
      this.group.add(wrap2);
      this.obstacles.push({
        mesh: wrap2,
        kind: "threewheel",
        lane,
        x: x2,
        z,
        halfW: 0.85,
        halfL: 1.6,
        height: 1.4,
        speed: 6.5,
        hit: false
      });
      return;
    }
    const laneJitter = (this.patternIndex % 3 - 1) * 0.7;
    const x = LANE_X[lane] + laneJitter;
    const wrap = new THREE3.Group();
    const colors = [16234289, 4946924, 15416154];
    const bodyMat = makeToonMaterial(colors[this.patternIndex % colors.length]);
    const glassMat = makeToonMaterial(3096142);
    const tireMat = makeToonMaterial(1579036);
    const chassis = new THREE3.Mesh(new THREE3.BoxGeometry(1.85, 0.72, 3.5), bodyMat);
    chassis.position.y = 0.62;
    chassis.castShadow = true;
    addOutlineMesh(chassis, 0.04);
    wrap.add(chassis);
    const cabin = new THREE3.Mesh(new THREE3.BoxGeometry(1.58, 0.62, 1.8), bodyMat);
    cabin.position.set(0, 1.24, 0.1);
    addOutlineMesh(cabin, 0.04);
    wrap.add(cabin);
    const win = new THREE3.Mesh(new THREE3.BoxGeometry(1.62, 0.42, 1.45), glassMat);
    win.position.set(0, 1.26, 0.1);
    wrap.add(win);
    for (const wx of [-0.9, 0.9]) {
      for (const wz of [-1.05, 1.05]) {
        const wheel = new THREE3.Mesh(new THREE3.CylinderGeometry(0.35, 0.35, 0.24, 12), tireMat);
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
      kind: "sedan",
      lane,
      x,
      z,
      halfW: 1,
      halfL: 1.85,
      height: 1.6,
      speed: 6.5,
      hit: false
    });
  }
  spawnPigeonFlock(z, lane) {
    const baseX = LANE_X[lane];
    const count = 3;
    for (let i = 0; i < count; i++) {
      const wrap = new THREE3.Group();
      let wingL = null;
      let wingR = null;
      if (this.pigeonTemplate) {
        const clone = this.pigeonTemplate.clone(true);
        clone.scale.setScalar(1.05);
        wingL = clone.getObjectByName("Wing_L") ?? null;
        wingR = clone.getObjectByName("Wing_R") ?? null;
        wrap.add(clone);
      } else {
        const body = new THREE3.Mesh(new THREE3.SphereGeometry(0.32, 10, 8), makeToonMaterial(8950432));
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
        phase: Math.random() * Math.PI * 2
      });
    }
  }
  spawnFeatherBurst(x, y, z) {
    const mat = makeToonMaterial(15659767);
    const geo = new THREE3.PlaneGeometry(0.28, 0.14);
    for (let i = 0; i < 8; i++) {
      const m = new THREE3.Mesh(geo, mat);
      m.position.set(getRoadCenterX(z) + x, y + 0.5, z);
      m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.group.add(m);
      this.feathers.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 6,
        vy: 3.5 + Math.random() * 4.5,
        vz: (Math.random() - 0.5) * 4,
        life: 0.9
      });
    }
  }
  smokeAccum = 0;
  emitSmoke(worldX, y, z, dt) {
    this.smokeAccum += dt;
    if (this.smokeAccum < 0.022) return;
    this.smokeAccum = 0;
    const mat = makeToonMaterial(14410474);
    for (let i = 0; i < 2; i++) {
      const geo = new THREE3.SphereGeometry(0.32 + Math.random() * 0.22, 8, 6);
      const m = new THREE3.Mesh(geo, mat);
      m.position.set(worldX + (Math.random() - 0.5) * 0.55, y + Math.random() * 0.15, z + (Math.random() - 0.5) * 0.25);
      addOutlineMesh(m, 0.028);
      this.group.add(m);
      this.feathers.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 1.1,
        vy: 0.9 + Math.random() * 1,
        vz: 2.2 + Math.random() * 1.2,
        life: 0.65
      });
    }
  }
  spawnCrashVfx(worldX, y, z) {
    const colors = [16767291, 16743209, 15220552];
    const geo = new THREE3.OctahedronGeometry(0.32, 0);
    for (let i = 0; i < 16; i++) {
      const mat = makeToonMaterial(colors[i % colors.length], {
        emissive: colors[i % colors.length],
        emissiveIntensity: 0.5
      });
      const m = new THREE3.Mesh(geo, mat);
      m.position.set(worldX, y, z);
      addOutlineMesh(m, 0.03);
      this.group.add(m);
      const angle = i / 16 * Math.PI * 2;
      const spd = 6 + Math.random() * 6;
      this.feathers.push({
        mesh: m,
        vx: Math.cos(angle) * spd,
        vy: 3.5 + Math.random() * 5,
        vz: Math.sin(angle) * spd,
        life: 0.75
      });
    }
  }
  update(dt, playerPos, hasMagnet, onCoin, onPigeonScatter) {
    this.populateAhead(playerPos.z);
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
      const dy = playerPos.y + 1 - c.y;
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
    for (let i = this.ramps.length - 1; i >= 0; i--) {
      if (this.ramps[i].z > playerPos.z + 20) {
        this.group.remove(this.ramps[i].mesh);
        this.ramps.splice(i, 1);
      }
    }
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (o.kind === "threewheel" && !o.hit && !o.dodged) {
        if (Math.abs(o.z - playerPos.z) < 5.5 && Math.abs(o.x - playerPos.x) < 3.6) {
          o.dodged = true;
          o.crashDir = o.x < 0 ? -1 : 1;
          o.crashTimer = 0;
        }
      }
      if (o.dodged) {
        o.crashTimer = (o.crashTimer ?? 0) + dt;
        const dir = o.crashDir ?? 1;
        if (Math.abs(o.x) < 10.5) {
          o.x += dir * 9.5 * dt;
          o.z -= Math.max(0, o.speed - o.crashTimer * 3.5) * dt;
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
    const pigeonBound = ROAD_HALF_WIDTH - 1.1;
    let scatteredThisFrame = false;
    for (let i = this.pigeons.length - 1; i >= 0; i--) {
      const p = this.pigeons[i];
      p.phase += dt * (p.scattered ? 26 : 9);
      if (!p.scattered) {
        p.x += p.wanderDir * 1.45 * dt;
        if (p.x > pigeonBound) p.wanderDir = -1;
        if (p.x < -pigeonBound) p.wanderDir = 1;
        p.y = getRoadHeight(p.z);
        p.mesh.position.set(getRoadCenterX(p.z) + p.x, p.y, p.z);
        p.mesh.rotation.x = Math.max(0, Math.sin(p.phase)) * 0.32;
        p.mesh.rotation.y = p.wanderDir > 0 ? Math.PI / 2 : -Math.PI / 2;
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
};

// src/physics.ts
import RAPIER from "@dimforge/rapier3d-compat";
var PhysicsWorld = class {
  world = null;
  carBody = null;
  leftCurbBody = null;
  rightCurbBody = null;
  accumulator = 0;
  fixedDt = 1 / 60;
  async init() {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const carDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.7, 0);
    this.carBody = this.world.createRigidBody(carDesc);
    const carCol = RAPIER.ColliderDesc.cuboid(0.95, 0.7, 1.9);
    this.world.createCollider(carCol, this.carBody);
    const leftDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(-ROAD_HALF_WIDTH - 0.5, 0.5, 0);
    this.leftCurbBody = this.world.createRigidBody(leftDesc);
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 1, 20), this.leftCurbBody);
    const rightDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(ROAD_HALF_WIDTH + 0.5, 0.5, 0);
    this.rightCurbBody = this.world.createRigidBody(rightDesc);
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 1, 20), this.rightCurbBody);
  }
  syncPlayer(localX, y, z) {
    if (!this.carBody || !this.leftCurbBody || !this.rightCurbBody) return;
    this.carBody.setNextKinematicTranslation({ x: localX, y: y + 0.7, z });
    this.leftCurbBody.setNextKinematicTranslation({ x: -ROAD_HALF_WIDTH - 0.5, y: y + 0.5, z });
    this.rightCurbBody.setNextKinematicTranslation({ x: ROAD_HALF_WIDTH + 0.5, y: y + 0.5, z });
  }
  step(dt) {
    if (!this.world) return;
    this.accumulator += Math.min(dt, 0.1);
    while (this.accumulator >= this.fixedDt) {
      this.world.step();
      this.accumulator -= this.fixedDt;
    }
  }
  dispose() {
    if (this.world) {
      this.world.free();
      this.world = null;
    }
  }
};

// src/platform.ts
var SAVE_KEY = "rooftop_rush_save_v1";
var VALID_UPGRADES = /* @__PURE__ */ new Set(["lamp", "table", "cushion"]);
var DEFAULT_SAVE = {
  schemaVersion: 1,
  bankCoins: 0,
  bestDistance: 0,
  ownedUpgrades: [],
  muted: false
};
var memStore = /* @__PURE__ */ new Map();
function readFallback(key) {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch {
  }
  return memStore.get(key) ?? null;
}
function writeFallback(key, val) {
  memStore.set(key, val);
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {
  }
}
function sanitizeSave(raw) {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_SAVE, ownedUpgrades: [] };
  }
  const obj = raw;
  const rawUpgrades = Array.isArray(obj.ownedUpgrades) ? obj.ownedUpgrades : [];
  const ownedUpgrades = [];
  for (const item of rawUpgrades) {
    if (typeof item === "string" && VALID_UPGRADES.has(item)) {
      if (!ownedUpgrades.includes(item)) {
        ownedUpgrades.push(item);
      }
    }
  }
  return {
    schemaVersion: 1,
    bankCoins: typeof obj.bankCoins === "number" && Number.isFinite(obj.bankCoins) ? Math.max(0, Math.floor(obj.bankCoins)) : 0,
    bestDistance: typeof obj.bestDistance === "number" && Number.isFinite(obj.bestDistance) ? Math.max(0, Math.floor(obj.bestDistance)) : 0,
    ownedUpgrades,
    muted: Boolean(obj.muted)
  };
}
async function loadSave() {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const res = await Promise.race([
        storage.get(SAVE_KEY, void 0),
        new Promise((resolve) => setTimeout(() => resolve(null), 600))
      ]);
      if (res) return sanitizeSave(res);
    } catch {
    }
  }
  return sanitizeSave(readFallback(SAVE_KEY));
}
function persistSave(data) {
  const clean = sanitizeSave(data);
  const storage = window.pillowfort?.storage;
  if (storage) {
    storage.set(SAVE_KEY, clean).catch(() => {
      writeFallback(SAVE_KEY, clean);
    });
  } else {
    writeFallback(SAVE_KEY, clean);
  }
}
function registerAutoSave(getSave) {
  const storage = window.pillowfort?.storage;
  if (storage?.onAutoSave) {
    return storage.onAutoSave(
      () => ({ [SAVE_KEY]: sanitizeSave(getSave()) }),
      { intervalMs: 1e4 }
    );
  }
  return () => {
  };
}

// src/types.ts
var UPGRADES = [
  {
    id: "lamp",
    name: "Brass Floor Lamp",
    cost: 30,
    desc: "Warm vintage glow pulls nearby coins into your lane and brightens rainstorms."
  },
  {
    id: "table",
    name: "Oak Side Table",
    cost: 60,
    desc: "Sturdy oak craftsmanship grants +1 Max Heart (4 total) and a Start Shield."
  },
  {
    id: "cushion",
    name: "Velvet Ottoman",
    cost: 90,
    desc: "Weighted plush grip gives +45% slope traction in rain and higher ramp boosts."
  }
];

// src/ui.ts
var GameUI = class {
  hudTop = document.getElementById("hud-top");
  hudBottom = document.getElementById("hud-bottom");
  hudHearts = document.getElementById("hud-hearts");
  hudShield = document.getElementById("hud-shield");
  hudCoins = document.getElementById("hud-coins");
  hudDist = document.getElementById("hud-dist");
  hudSlope = document.getElementById("hud-slope");
  hudRain = document.getElementById("hud-rain");
  hudSpeed = document.getElementById("hud-speed");
  popupEl = document.getElementById("comic-popup");
  screenTitle = document.getElementById("screen-title");
  screenGarage = document.getElementById("screen-garage");
  screenPause = document.getElementById("screen-pause");
  screenGameOver = document.getElementById("screen-gameover");
  titleBank = document.getElementById("title-bank");
  garageBank = document.getElementById("garage-bank");
  garageGrid = document.getElementById("garage-grid");
  goDist = document.getElementById("go-dist");
  goCoins = document.getElementById("go-coins");
  goBest = document.getElementById("go-best");
  btnMute = document.getElementById("btn-mute");
  btnLeft = document.getElementById("btn-left");
  btnRight = document.getElementById("btn-right");
  btnBrake = document.getElementById("btn-brake");
  btnGas = document.getElementById("btn-gas");
  popupTimer = null;
  garageReturnTo = "title";
  lastScreen = "title";
  callbacks;
  constructor(input, callbacks) {
    this.callbacks = callbacks;
    document.getElementById("btn-start").addEventListener("click", () => {
      callbacks.onAnyInteraction();
      callbacks.onStart();
    });
    document.getElementById("btn-title-garage").addEventListener("click", () => {
      callbacks.onAnyInteraction();
      this.openGarage("title");
    });
    document.getElementById("btn-garage-drive").addEventListener("click", () => {
      callbacks.onAnyInteraction();
      this.closeGarage();
      callbacks.onStart();
    });
    document.getElementById("btn-garage-back").addEventListener("click", () => {
      callbacks.onAnyInteraction();
      this.closeGarage();
      this.setScreen(this.garageReturnTo);
    });
    document.getElementById("btn-pause").addEventListener("click", () => {
      callbacks.onAnyInteraction();
      callbacks.onPause();
    });
    document.getElementById("btn-resume").addEventListener("click", () => {
      callbacks.onAnyInteraction();
      callbacks.onResume();
    });
    document.getElementById("btn-pause-restart").addEventListener("click", () => {
      callbacks.onAnyInteraction();
      callbacks.onRetry();
    });
    document.getElementById("btn-pause-title").addEventListener("click", () => {
      callbacks.onAnyInteraction();
      callbacks.onTitle();
    });
    document.getElementById("btn-retry").addEventListener("click", () => {
      callbacks.onAnyInteraction();
      callbacks.onRetry();
    });
    document.getElementById("btn-go-garage").addEventListener("click", () => {
      callbacks.onAnyInteraction();
      this.openGarage("gameover");
    });
    document.getElementById("btn-go-title").addEventListener("click", () => {
      callbacks.onAnyInteraction();
      callbacks.onTitle();
    });
    this.btnMute.addEventListener("click", () => {
      callbacks.onAnyInteraction();
      const muted = callbacks.onToggleMute();
      this.setMuteLabel(muted);
    });
    this.bindHoldButton(this.btnLeft, (down) => {
      input.left = down;
    });
    this.bindHoldButton(this.btnRight, (down) => {
      input.right = down;
    });
    this.bindHoldButton(this.btnBrake, (down) => {
      input.brake = down;
    });
    this.bindHoldButton(this.btnGas, (down) => {
      input.gas = down;
    });
  }
  bindHoldButton(btn, onChange) {
    const down = (e) => {
      e.preventDefault();
      this.callbacks.onAnyInteraction();
      btn.classList.add("pressed");
      onChange(true);
    };
    const up = (e) => {
      e.preventDefault();
      btn.classList.remove("pressed");
      onChange(false);
    };
    btn.addEventListener("pointerdown", down);
    btn.addEventListener("pointerup", up);
    btn.addEventListener("pointerleave", up);
    btn.addEventListener("pointercancel", up);
  }
  setMuteLabel(muted) {
    this.btnMute.textContent = muted ? "MUTED" : "SFX ON";
  }
  setScreen(screen) {
    this.lastScreen = screen;
    this.screenTitle.classList.toggle("visible", screen === "title");
    this.screenPause.classList.toggle("visible", screen === "paused");
    this.screenGameOver.classList.toggle("visible", screen === "gameover");
    this.screenGarage.classList.remove("visible");
    const inGame = screen === "playing" || screen === "paused";
    this.hudTop.classList.toggle("visible", inGame);
    this.hudBottom.classList.toggle("visible", screen === "playing");
  }
  openGarage(returnTo) {
    this.garageReturnTo = returnTo;
    this.screenTitle.classList.remove("visible");
    this.screenGameOver.classList.remove("visible");
    this.screenGarage.classList.add("visible");
  }
  closeGarage() {
    this.screenGarage.classList.remove("visible");
  }
  renderGarage(bankCoins, owned) {
    this.titleBank.textContent = String(bankCoins);
    this.garageBank.textContent = String(bankCoins);
    this.garageGrid.innerHTML = "";
    for (const u of UPGRADES) {
      const isOwned = owned.includes(u.id);
      const canAfford = bankCoins >= u.cost;
      const card = document.createElement("div");
      card.className = `upgrade-card${isOwned ? " owned" : ""}`;
      const name = document.createElement("h3");
      name.className = "upgrade-name";
      name.textContent = u.name;
      const desc = document.createElement("p");
      desc.className = "upgrade-desc";
      desc.textContent = u.desc;
      const footer = document.createElement("div");
      footer.className = "upgrade-footer";
      const price = document.createElement("span");
      price.className = "price-tag";
      price.textContent = isOwned ? "INSTALLED" : `${u.cost} \u2605`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `comic-btn small${isOwned ? "" : " primary"}`;
      btn.textContent = isOwned ? "ON ROOF" : "BUY";
      btn.disabled = isOwned || !canAfford;
      btn.addEventListener("click", () => {
        this.callbacks.onAnyInteraction();
        this.callbacks.onBuyUpgrade(u.id);
      });
      footer.append(price, btn);
      card.append(name, desc, footer);
      this.garageGrid.appendChild(card);
    }
  }
  updateHUD(state, slopeKind) {
    if (this.lastScreen !== state.screen) {
      this.setScreen(state.screen);
    }
    if (this.hudHearts.childElementCount !== state.maxLives) {
      this.hudHearts.innerHTML = "";
      for (let i = 0; i < state.maxLives; i++) {
        const span = document.createElement("span");
        span.className = "heart-icon";
        span.textContent = "\u2764\uFE0F";
        this.hudHearts.appendChild(span);
      }
    }
    for (let i = 0; i < state.maxLives; i++) {
      const el = this.hudHearts.children[i];
      if (el) el.classList.toggle("lost", i >= state.lives);
    }
    this.hudShield.classList.toggle("active", state.shieldActive);
    this.hudCoins.textContent = String(state.coins);
    this.hudDist.textContent = `${state.distance}m`;
    this.hudSpeed.textContent = String(state.speedMph);
    this.hudSlope.textContent = state.slopeLabel;
    this.hudSlope.classList.toggle("uphill", slopeKind === "uphill");
    this.hudSlope.classList.toggle("downhill", slopeKind === "downhill");
    this.hudRain.classList.toggle("active", state.raining);
    this.titleBank.textContent = String(state.bankCoins);
    if (state.screen === "gameover") {
      this.goDist.textContent = `${state.distance}m`;
      this.goCoins.textContent = String(state.coins);
      this.goBest.textContent = `${state.bestDistance}m`;
    }
  }
  showPopup(text) {
    this.popupEl.textContent = text;
    this.popupEl.classList.add("show");
    if (this.popupTimer !== null) {
      window.clearTimeout(this.popupTimer);
    }
    this.popupTimer = window.setTimeout(() => {
      this.popupEl.classList.remove("show");
      this.popupTimer = null;
    }, 1150);
  }
};

// src/main.ts
var RooftopRushGame = class {
  canvas;
  renderer;
  scene;
  camera;
  sunLight;
  hemiLight;
  lampLight;
  audio;
  ui;
  road;
  entities;
  physics = new PhysicsWorld();
  // Player hatchback hierarchy
  carRoot = new THREE4.Group();
  carVisual = new THREE4.Group();
  wheels = [];
  rooftopChair = null;
  upgradeMeshes = {};
  // Simulation state
  save = { ...DEFAULT_SAVE, ownedUpgrades: [] };
  screen = "title";
  input = {
    left: false,
    right: false,
    gas: false,
    brake: false
  };
  lane = 0;
  // 0 = left half, 1 = right half
  carX = LANE_X[0];
  carVx = 0;
  carY = 0;
  carZ = 0;
  carVy = 0;
  speed = 18;
  airborne = false;
  airTime = 0;
  lives = 3;
  maxLives = 3;
  shieldActive = false;
  runCoins = 0;
  distance = 0;
  invulnTimer = 0;
  spinTimer = 0;
  shakeTimer = 0;
  landSquash = 0;
  chairWobble = 0;
  chairWobbleVel = 0;
  titleClock = 0;
  // Weather cycle
  weatherClock = 0;
  rainTarget = 0;
  rainIntensity = 0;
  rainForced = null;
  rainWarned = false;
  // Gamepad continuous inputs
  padSteer = 0;
  padGas = false;
  padBrake = false;
  gyroSteer = 0;
  carMixer = null;
  skyDry = new THREE4.Color(8178679);
  skyRain = new THREE4.Color(5401476);
  skyCurrent = new THREE4.Color(8178679);
  ready = false;
  timer = new THREE4.Timer();
  stateSnapshot;
  constructor() {
    this.canvas = document.getElementById("game-canvas");
    window.addEventListener("deviceorientation", (e) => {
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
      const doe = DeviceOrientationEvent;
      if (typeof doe?.requestPermission === "function") {
        doe.requestPermission().catch(() => {
        });
      }
      window.removeEventListener("touchstart", requestGyro);
    };
    window.addEventListener("touchstart", requestGyro, { passive: true });
    this.renderer = new THREE4.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance"
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE4.SRGBColorSpace;
    this.renderer.toneMapping = THREE4.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE4.PCFShadowMap;
    this.renderer.toneMapping = THREE4.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.scene = new THREE4.Scene();
    const pmrem = new THREE4.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.background = this.skyDry.clone();
    this.scene.fog = new THREE4.Fog(this.skyDry.getHex(), 105, 255);
    this.camera = new THREE4.PerspectiveCamera(
      58,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.2,
      260
    );
    this.hemiLight = new THREE4.HemisphereLight(16775654, 5077594, 1.55);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE4.DirectionalLight(16774614, 2.35);
    this.sunLight.position.set(18, 34, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 95;
    this.sunLight.shadow.camera.left = -24;
    this.sunLight.shadow.camera.right = 24;
    this.sunLight.shadow.camera.top = 28;
    this.sunLight.shadow.camera.bottom = -20;
    this.sunLight.shadow.bias = -5e-4;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
    this.lampLight = new THREE4.PointLight(16768888, 0, 14, 1.5);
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
        this.audio.play("click");
      }
    });
    this.setupEvents();
    this.registerWindowHandle();
    this.boot();
  }
  async boot() {
    loadSave().then((loaded) => {
      this.save = loaded;
      this.audio.setMuted(this.save.muted);
      this.ui.setMuteLabel(this.save.muted);
      this.syncUpgradeVisuals();
      this.ui.renderGarage(this.save.bankCoins, this.save.ownedUpgrades);
      this.syncSnapshot();
    });
    registerAutoSave(() => this.save);
    const texLoader = new THREE4.TextureLoader();
    const gltfLoader = new GLTFLoader();
    const loadTex = (url) => new Promise((resolve, reject) => {
      texLoader.load(
        url,
        (t) => {
          t.colorSpace = THREE4.SRGBColorSpace;
          resolve(t);
        },
        void 0,
        reject
      );
    });
    const loadGlb = (url) => gltfLoader.loadAsync(url).then((g) => g.scene).catch(() => null);
    const loadingBar = document.getElementById("loading-bar");
    const loadingPct = document.getElementById("loading-pct");
    const loadingScreen = document.getElementById("loading-screen");
    const totalAssets = 13;
    let loadedAssets = 0;
    const track = (p) => p.finally(() => {
      loadedAssets++;
      const pct = Math.round(loadedAssets / totalAssets * 100);
      if (loadingBar) loadingBar.style.width = `${pct}%`;
      if (loadingPct) loadingPct.textContent = `LOADING MODELS... ${pct}%`;
    });
    const [roadTex, walkTex, brickTex, carGltf, busGlb, pigeonGlb, boothGlb, buildingGlb, towerGlb, treeGlb, lampGlb, threeWheelGlb, upgradesGlb] = await Promise.all([
      track(loadTex("assets/textures/road_comic.png")),
      track(loadTex("assets/textures/sidewalk_comic.png")),
      track(loadTex("assets/textures/brick_comic.png")),
      track(gltfLoader.loadAsync("assets/models/CompleteCar.glb").catch(() => null)),
      track(loadGlb("assets/models/Custombus.glb")),
      track(loadGlb("assets/models/pigeon.glb")),
      track(loadGlb("assets/models/telephonebooth.glb")),
      track(loadGlb("assets/models/building.glb")),
      track(loadGlb("assets/models/tower.glb")),
      track(loadGlb("assets/models/tree.glb")),
      track(loadGlb("assets/models/lamp.glb")),
      track(loadGlb("assets/models/threewheelcar.glb")),
      track(loadGlb("assets/models/upgrades.glb"))
    ]);
    const carGlb = carGltf?.scene ?? null;
    if (carGlb && carGltf && carGltf.animations.length > 0) {
      this.carMixer = new THREE4.AnimationMixer(carGlb);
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
      loadingScreen.style.opacity = "0";
      setTimeout(() => loadingScreen.remove(), 360);
    }
    if (carGlb) {
      applyComicStyle(carGlb, 0.028, true);
      carGlb.rotation.y = Math.PI;
      carGlb.updateMatrixWorld(true);
      const rawBox = new THREE4.Box3().setFromObject(carGlb);
      const rawSize = new THREE4.Vector3();
      rawBox.getSize(rawSize);
      const maxHoriz = Math.max(rawSize.x, rawSize.z, 1e-3);
      carGlb.scale.multiplyScalar(5.8 / maxHoriz);
      carGlb.updateMatrixWorld(true);
      const box = new THREE4.Box3().setFromObject(carGlb);
      carGlb.position.y -= box.min.y - 0.18;
      this.carVisual.add(carGlb);
      for (const name of ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]) {
        const w = carGlb.getObjectByName(name);
        if (w) this.wheels.push(w);
      }
      this.rooftopChair = carGlb.getObjectByName("RooftopChair") ?? null;
    } else {
      const fallback = new THREE4.Mesh(
        new THREE4.BoxGeometry(1.7, 1.3, 3.2),
        makeToonMaterial(1878174)
      );
      fallback.position.y = 0.75;
      fallback.castShadow = true;
      this.carVisual.add(fallback);
    }
    if (upgradesGlb) {
      applyComicStyle(upgradesGlb, 0.024, true);
      const map = [
        ["lamp", "Upgrade_Lamp"],
        ["table", "Upgrade_Table"],
        ["cushion", "Upgrade_Cushion"]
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
    this.ui.setScreen("title");
    this.ready = true;
    this.positionCarOnRoad();
    this.updateCamera(0.016);
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame((t) => this.loop(t));
  }
  setupEvents() {
    const onKey = (e, down) => {
      if (down) this.audio.unlock();
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        this.input.left = down;
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        this.input.right = down;
      } else if (e.code === "ArrowUp" || e.code === "KeyW") {
        this.input.gas = down;
      } else if (e.code === "ArrowDown" || e.code === "KeyS") {
        this.input.brake = down;
      } else if (down && (e.code === "Escape" || e.code === "KeyP")) {
        if (this.screen === "playing") this.pause();
        else if (this.screen === "paused") this.resume();
      } else if (down && (e.code === "Enter" || e.code === "Space")) {
        if (this.screen === "title" || this.screen === "gameover") {
          this.startRun();
        }
      }
    };
    window.addEventListener("keydown", (e) => onKey(e, true));
    window.addEventListener("keyup", (e) => onKey(e, false));
    window.addEventListener("blur", () => {
      this.input.left = false;
      this.input.right = false;
      this.input.gas = false;
      this.input.brake = false;
    });
    window.addEventListener("resize", () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    });
    this.canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
    });
  }
  pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[0];
    if (!pad) {
      this.padSteer = 0;
      this.padGas = false;
      this.padBrake = false;
      return;
    }
    const axisX = pad.axes[0] ?? 0;
    let steer = Math.abs(axisX) > 0.15 ? THREE4.MathUtils.clamp(axisX, -1, 1) : 0;
    if (pad.buttons[14]?.pressed) steer = -1;
    if (pad.buttons[15]?.pressed) steer = 1;
    this.padSteer = steer;
    this.padGas = Boolean(pad.buttons[0]?.pressed) || Boolean(pad.buttons[7]?.pressed) || Boolean(pad.buttons[12]?.pressed);
    this.padBrake = Boolean(pad.buttons[1]?.pressed) || Boolean(pad.buttons[6]?.pressed) || Boolean(pad.buttons[13]?.pressed);
  }
  hasUpgrade(id) {
    return this.save.ownedUpgrades.includes(id);
  }
  syncUpgradeVisuals() {
    for (const id of ["lamp", "table", "cushion"]) {
      const m = this.upgradeMeshes[id];
      if (m) m.visible = this.hasUpgrade(id);
    }
    this.lampLight.intensity = this.hasUpgrade("lamp") ? 2.4 : 0;
  }
  buyUpgrade(id) {
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    if (this.hasUpgrade(id) || this.save.bankCoins < def.cost) return false;
    this.save.bankCoins -= def.cost;
    this.save.ownedUpgrades.push(id);
    persistSave(this.save);
    this.syncUpgradeVisuals();
    this.ui.renderGarage(this.save.bankCoins, this.save.ownedUpgrades);
    this.audio.play("upgrade");
    this.syncSnapshot();
    return true;
  }
  startRun() {
    this.audio.unlock();
    this.screen = "playing";
    this.lane = 0;
    this.carX = LANE_X[0];
    this.carVx = 0;
    this.carZ = 0;
    this.carY = getRoadHeight(0);
    this.carVy = 0;
    this.speed = 18;
    this.airborne = false;
    this.airTime = 0;
    this.maxLives = this.hasUpgrade("table") ? 4 : 3;
    this.lives = this.maxLives;
    this.shieldActive = this.hasUpgrade("table");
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
    this.ui.setScreen("playing");
    this.syncSnapshot();
  }
  pause() {
    if (this.screen !== "playing") return;
    this.screen = "paused";
    this.audio.setDrivingAudio(false, 0, 0);
    this.ui.setScreen("paused");
    this.syncSnapshot();
  }
  resume() {
    if (this.screen !== "paused") return;
    this.screen = "playing";
    this.ui.setScreen("playing");
    this.syncSnapshot();
  }
  goToTitle() {
    this.screen = "title";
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
    this.ui.setScreen("title");
    this.syncSnapshot();
  }
  endRun() {
    this.screen = "gameover";
    this.audio.setDrivingAudio(false, 0, 0);
    this.save.bankCoins += this.runCoins;
    if (this.distance > this.save.bestDistance) {
      this.save.bestDistance = this.distance;
    }
    persistSave(this.save);
    this.ui.renderGarage(this.save.bankCoins, this.save.ownedUpgrades);
    this.ui.setScreen("gameover");
    this.syncSnapshot();
  }
  stepSimulation(dt) {
    if (!this.ready) return;
    this.titleClock += dt;
    if (this.screen !== "playing") {
      if (this.screen === "title") {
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
    if (this.rainForced !== null) {
      this.rainTarget = this.rainForced ? 1 : 0;
    } else {
      this.weatherClock += dt;
      const cycle = this.weatherClock % 34;
      const shouldRain = cycle >= 22 && cycle <= 33;
      this.rainTarget = shouldRain ? 1 : 0;
      if (shouldRain && !this.rainWarned) {
        this.rainWarned = true;
        this.ui.showPopup("RAINY! SLIPPERY SLOPES!");
      } else if (!shouldRain) {
        this.rainWarned = false;
      }
    }
    this.rainIntensity += (this.rainTarget - this.rainIntensity) * Math.min(1, dt * 1.8);
    this.skyCurrent.copy(this.skyDry).lerp(this.skyRain, this.rainIntensity);
    this.scene.background.copy(this.skyCurrent);
    this.scene.fog.color.copy(this.skyCurrent);
    const hasLamp = this.hasUpgrade("lamp");
    this.hemiLight.intensity = 1.55 - this.rainIntensity * (hasLamp ? 0.25 : 0.48);
    this.sunLight.intensity = 2.35 - this.rainIntensity * 0.95;
    const slope = getRoadSlope(this.carZ);
    const hasCushion = this.hasUpgrade("cushion");
    const gripFactor = 1 - this.rainIntensity * (hasCushion ? 0.22 : 0.44);
    const lateralGrip = 1 - this.rainIntensity * (hasCushion ? 0.16 : 0.34);
    const maxSpeed = 35 + Math.min(7, this.distance / 400);
    const minSpeed = 8.5;
    const cruiseSpeed = 19.5 + Math.min(5, this.distance / 500);
    const slopeAccel = -slope * (hasCushion ? 16 : 24);
    const gasPressed = this.input.gas || this.padGas;
    const brakePressed = this.input.brake || this.padBrake;
    let pedalAccel = 0;
    if (gasPressed) {
      pedalAccel = 22 * gripFactor;
    } else if (brakePressed) {
      pedalAccel = -30 * gripFactor;
    } else {
      pedalAccel = (cruiseSpeed - this.speed) * 1.3;
    }
    if (this.spinTimer > 0) {
      this.speed = Math.max(6, this.speed - 16 * dt);
    } else {
      this.speed = THREE4.MathUtils.clamp(
        this.speed + (pedalAccel + slopeAccel) * dt,
        minSpeed,
        maxSpeed
      );
    }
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
    const airFactor = this.airborne ? 0.42 : 1;
    const spinFactor = this.spinTimer > 0 ? 0.35 : 1;
    if (steerInput !== 0) {
      const counterSteerBoost = steerInput * this.carVx < 0 ? 1.35 : 1;
      const steerAccel = 48 * lateralGrip * airFactor * spinFactor * counterSteerBoost;
      this.carVx += steerInput * steerAccel * dt;
      this.carVx = THREE4.MathUtils.clamp(this.carVx, -maxSteerSpeed, maxSteerSpeed);
    } else {
      const damp = (this.airborne ? 2.5 : 14) * lateralGrip;
      this.carVx -= this.carVx * Math.min(1, damp * dt);
      if (Math.abs(this.carVx) < 0.05) this.carVx = 0;
    }
    this.carX += this.carVx * dt;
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
    const lateralAccel = (this.carVx - prevVx) / Math.max(1e-3, dt);
    this.chairWobbleVel += THREE4.MathUtils.clamp(lateralAccel * 0.012, -0.35, 0.35);
    this.lane = this.carX < 0 ? 0 : 1;
    const lateralVel = this.carVx;
    this.physics.syncPlayer(this.carX, this.carY, this.carZ);
    this.physics.step(dt);
    const groundY = getRoadHeight(this.carZ);
    if (!this.airborne) {
      for (const r of this.entities.ramps) {
        if (r.triggered) continue;
        const inZ = Math.abs(this.carZ - r.z) < r.length * 0.45;
        const inX = Math.abs(this.carX - r.x) < r.width * 0.52;
        if (inZ && inX) {
          r.triggered = true;
          this.airborne = true;
          this.airTime = 0;
          const boost = hasCushion ? 1.16 : 1;
          this.carVy = (10.5 + this.speed * 0.24) * boost;
          this.carY = groundY + 0.65;
          this.chairWobbleVel += (Math.random() - 0.5) * 4.5;
          this.audio.play("jump");
          this.ui.showPopup("AIRTIME! +5 \u2605");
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
        this.landSquash = 1;
        this.audio.play("land");
      }
    } else {
      this.carY = groundY;
    }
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
    this.positionCarOnRoad(slope, lateralVel, dt);
    this.carMixer?.update(dt);
    this.road.update(this.carZ, dt, this.rainIntensity);
    this.entities.update(
      dt,
      new THREE4.Vector3(this.carX, this.carY, this.carZ),
      hasLamp,
      () => {
        this.runCoins += 1;
        this.audio.play("coin", 0.96 + Math.random() * 0.1);
      },
      () => {
        this.audio.play("pigeon", 0.9 + Math.random() * 0.2);
        this.ui.showPopup("PIGEON SCATTER!");
      }
    );
    const speedNorm = (this.speed - minSpeed) / (maxSpeed - minSpeed);
    this.audio.setDrivingAudio(true, speedNorm, this.rainIntensity);
    if (this.speed > 5) {
      this.entities.emitSmoke(getRoadCenterX(this.carZ) + this.carX, this.carY + 0.35, this.carZ + 2.4, dt);
    }
    this.updateCamera(dt);
    this.syncSnapshot();
    const slopeInfo = getSlopeLabel(slope);
    this.ui.updateHUD(this.stateSnapshot, slopeInfo.kind);
  }
  handleCrash() {
    this.audio.play("crash");
    this.entities.spawnCrashVfx(getRoadCenterX(this.carZ) + this.carX, this.carY + 1, this.carZ);
    this.shakeTimer = 0.45;
    this.invulnTimer = 2.1;
    if (this.shieldActive) {
      this.shieldActive = false;
      this.ui.showPopup("OAK TABLE SHIELD SAVED YOU!");
      return;
    }
    this.lives -= 1;
    this.spinTimer = 1.05;
    this.speed = Math.max(9, this.speed * 0.55);
    this.chairWobbleVel += 6.5;
    if (this.lives <= 0) {
      this.ui.showPopup("FENDER BENDER!");
      this.endRun();
    } else {
      this.ui.showPopup("SPIN OUT! -1 HEART");
    }
  }
  positionCarOnRoad(slope = 0, lateralVel = 0, dt = 0.016) {
    const roadCenterX = getRoadCenterX(this.carZ);
    const roadYaw = getRoadYaw(this.carZ);
    this.carRoot.position.set(roadCenterX + this.carX, this.carY, this.carZ);
    this.carRoot.rotation.y = roadYaw;
    const targetPitch = this.airborne ? THREE4.MathUtils.clamp(this.carVy * 0.032, -0.35, 0.42) : Math.atan(slope);
    this.carVisual.rotation.x += (targetPitch - this.carVisual.rotation.x) * Math.min(1, dt * 10);
    const targetRoll = THREE4.MathUtils.clamp(-lateralVel * 0.024, -0.24, 0.24);
    this.carVisual.rotation.z += (targetRoll - this.carVisual.rotation.z) * Math.min(1, dt * 11);
    if (this.spinTimer > 0) {
      this.carVisual.rotation.y = this.spinTimer / 1.05 * Math.PI * 2;
    } else {
      const targetYaw = THREE4.MathUtils.clamp(-lateralVel * 0.018, -0.22, 0.22);
      this.carVisual.rotation.y += (targetYaw - this.carVisual.rotation.y) * Math.min(1, dt * 12);
    }
    const sq = this.landSquash * 0.16;
    this.carVisual.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.35);
    if (this.invulnTimer > 0) {
      this.carVisual.visible = Math.floor(this.invulnTimer * 14) % 2 === 0;
    } else {
      this.carVisual.visible = true;
    }
    const wheelSpin = this.speed * dt / 0.34;
    for (const w of this.wheels) {
      w.rotation.x -= wheelSpin;
    }
    const springForce = -this.chairWobble * 28 - this.chairWobbleVel * 4.2;
    this.chairWobbleVel += springForce * dt;
    this.chairWobble += this.chairWobbleVel * dt;
    if (this.rooftopChair) {
      this.rooftopChair.rotation.z = THREE4.MathUtils.clamp(this.chairWobble, -0.32, 0.32);
    }
    const camRoadCenterX = getRoadCenterX(this.carZ);
    const worldCarX = camRoadCenterX + this.carX;
    this.sunLight.position.set(worldCarX + 18, this.carY + 34, this.carZ + 16);
    this.sunLight.target.position.set(worldCarX, this.carY, this.carZ - 14);
    this.sunLight.target.updateMatrixWorld();
  }
  updateCamera(dt) {
    if (this.screen === "title") {
      const sway = Math.sin(this.titleClock * 0.6) * 0.9;
      this.camera.position.set(this.carX + 4.8 + sway, this.carY + 3.4, this.carZ + 8);
      this.camera.lookAt(this.carX + 0.8, this.carY + 1.4, this.carZ - 12);
      return;
    }
    const slope = getRoadSlope(this.carZ);
    const speedRatio = THREE4.MathUtils.clamp((this.speed - 12) / 26, 0, 1);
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
  buildSnapshot() {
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
      speedMph: this.screen === "playing" ? Math.round(this.speed * 2.25) : 0,
      lane: this.lane,
      raining: this.rainIntensity > 0.35,
      slopeLabel: getSlopeLabel(slope).label,
      airborne: this.airborne,
      player: {
        x: Math.round(this.carX * 100) / 100,
        y: Math.round(this.carY * 100) / 100,
        z: Math.round(this.carZ * 100) / 100
      },
      ownedUpgrades: [...this.save.ownedUpgrades]
    };
  }
  syncSnapshot() {
    Object.assign(this.stateSnapshot, this.buildSnapshot());
  }
  registerWindowHandle() {
    window.game = {
      state: this.stateSnapshot,
      sim: (seconds) => {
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
      triggerRain: (active) => {
        this.rainForced = active;
        this.rainIntensity = active ? 1 : 0;
        this.rainTarget = active ? 1 : 0;
      },
      grantCoins: (amount) => {
        this.save.bankCoins += amount;
        persistSave(this.save);
        this.ui.renderGarage(this.save.bankCoins, this.save.ownedUpgrades);
        this.syncSnapshot();
      }
    };
  }
  loop(time) {
    this.timer.update(time);
    const dt = Math.min(0.05, this.timer.getDelta());
    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame((t) => this.loop(t));
  }
};
new RooftopRushGame();
