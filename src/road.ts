import * as THREE from 'three';
import { addOutlineMesh, applyComicStyle, makeToonMaterial } from './toon';

export const ROAD_WIDTH = 13.6;
export const ROAD_HALF_WIDTH = ROAD_WIDTH * 0.5;
export const LANE_X = [-ROAD_WIDTH * 0.25, ROAD_WIDTH * 0.25] as const;
export const CAR_MAX_X = ROAD_HALF_WIDTH - 1.15;
export const SIDEWALK_WIDTH = 4.6;

/**
 * Continuous procedural height function for the endless road along -Z.
 * Combines rolling hills, flat valleys, and steep uphill/downhill slopes.
 * Forward motion decreases z (0 -> -infinity).
 */
export function getRoadHeight(z: number): number {
  const d = Math.max(0, -z);
  // Smooth ease-in over first 28m so the starting view is clean & scenic
  const intro = Math.min(1, d / 28);
  const smoothIntro = intro * intro * (3 - 2 * intro);

  // Rolling London hills
  const rolling = Math.sin(d * 0.032) * 3.4 + Math.cos(d * 0.0145) * 4.2 - 4.2;

  // Periodic steep hill / dramatic slope sections
  const steepZone = Math.max(0, Math.sin(d * 0.0085 - 0.6));
  const steepWave = Math.sin(d * 0.062) * 5.8 * steepZone;

  return smoothIntro * (rolling + steepWave);
}

/**
 * Continuous procedural horizontal centerline X(z) for smooth left/right turns and S-curves.
 */
export function getRoadCenterX(z: number): number {
  const d = Math.max(0, -z);
  const intro = Math.min(1, d / 32);
  const smoothIntro = intro * intro * (3 - 2 * intro);
  const sCurve = Math.sin(d * 0.018) * 14.0 + Math.sin(d * 0.0075 + 0.9) * 18.0;
  return smoothIntro * sCurve;
}

/**
 * Returns the road yaw angle (radians around Y) at z so objects align with the curve tangent.
 */
export function getRoadYaw(z: number): number {
  const eps = 0.5;
  const dx = getRoadCenterX(z - eps) - getRoadCenterX(z + eps);
  const dz = -2 * eps;
  return Math.atan2(-dx, -dz);
}

/**
 * Returns dy / d(distance), where positive = uphill climb, negative = downhill drop.
 */
export function getRoadSlope(z: number): number {
  const eps = 0.25;
  const hAhead = getRoadHeight(z - eps);
  const hBehind = getRoadHeight(z + eps);
  return (hAhead - hBehind) / (2 * eps);
}

export function getSlopeLabel(slope: number): { label: string; kind: 'uphill' | 'downhill' | 'flat' } {
  if (slope > 0.14) return { label: 'STEEP CLIMB!', kind: 'uphill' };
  if (slope > 0.055) return { label: 'UPHILL', kind: 'uphill' };
  if (slope < -0.14) return { label: 'STEEP DROP!', kind: 'downhill' };
  if (slope < -0.055) return { label: 'DOWNHILL', kind: 'downhill' };
  return { label: 'ROLLING', kind: 'flat' };
}

interface SceneryRow {
  z: number;
  group: THREE.Group;
}

export class EndlessRoadSystem {
  public readonly group = new THREE.Group();
  private roadMesh!: THREE.Mesh;
  private roadMat!: THREE.MeshToonMaterial;
  private leftWalkMesh!: THREE.Mesh;
  private rightWalkMesh!: THREE.Mesh;
  private leftVergeMesh!: THREE.Mesh;
  private rightVergeMesh!: THREE.Mesh;
  private leftCurbMesh!: THREE.Mesh;
  private rightCurbMesh!: THREE.Mesh;

  private readonly segCount = 96;
  private readonly backLen = 22;
  private readonly aheadLen = 170;

  private sceneryRows: SceneryRow[] = [];
  private nextRowZ = -10;
  private rowSpacing = 14;
  private rowIndex = 0;

  private horizonGroup = new THREE.Group();
  private rainLines!: THREE.LineSegments;
  private rainPositions!: Float32Array;
  private readonly rainCount = 420;

  private brickTex: THREE.Texture;
  private boothTemplate: THREE.Object3D | null = null;
  private buildingTemplate: THREE.Object3D | null = null;
  private towerTemplate: THREE.Object3D | null = null;
  private roadsideTowerTemplate: THREE.Object3D | null = null;
  private treeTemplate: THREE.Object3D | null = null;
  private lampTemplate: THREE.Object3D | null = null;

  constructor(
    roadTex: THREE.Texture,
    sidewalkTex: THREE.Texture,
    brickTex: THREE.Texture,
    boothTemplate: THREE.Object3D | null,
    buildingTemplate: THREE.Object3D | null = null,
    towerTemplate: THREE.Object3D | null = null,
    treeTemplate: THREE.Object3D | null = null,
    lampTemplate: THREE.Object3D | null = null,
  ) {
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

    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.anisotropy = 8;

    sidewalkTex.wrapS = THREE.RepeatWrapping;
    sidewalkTex.wrapT = THREE.RepeatWrapping;
    sidewalkTex.anisotropy = 4;

    brickTex.wrapS = THREE.RepeatWrapping;
    brickTex.wrapT = THREE.RepeatWrapping;

    this.roadMat = makeToonMaterial(0xffffff, { map: roadTex });
    const walkMat = makeToonMaterial(0xffffff, { map: sidewalkTex });
    const grassTex = createGrassTexture();
    const vergeMat = makeToonMaterial(0xffffff, { map: grassTex });
    const curbMat = makeToonMaterial(0xded9cc);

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
      this.rightCurbMesh,
    );

    this.buildHorizonBackdrop();
    this.buildRainParticles();

    // Pre-populate initial London streetscape
    for (let i = 0; i < 16; i++) {
      this.spawnSceneryRow(this.nextRowZ);
      this.nextRowZ -= this.rowSpacing;
    }

    this.update(0, 0, 0);
  }

  private createRibbonMesh(width: number, mat: THREE.Material, receiveShadow: boolean): THREE.Mesh {
    const geom = new THREE.PlaneGeometry(width, 1, 1, this.segCount);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.receiveShadow = receiveShadow;
    mesh.castShadow = false;
    mesh.frustumCulled = false;
    return mesh;
  }

  private updateRibbon(
    mesh: THREE.Mesh,
    centerX: number,
    width: number,
    yOffset: number,
    zStart: number,
    zEnd: number,
    uvScaleZ: number,
    uvRepeatX = 1,
  ): void {
    const geom = mesh.geometry as THREE.PlaneGeometry;
    const pos = geom.attributes.position as THREE.BufferAttribute;
    const uv = geom.attributes.uv as THREE.BufferAttribute;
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

  private buildHorizonBackdrop(): void {
    // Iconic Westminster-inspired comic Clock Tower + distant London skyline + clouds
    const stoneMat = makeToonMaterial(0xe8c78a);
    const roofMat = makeToonMaterial(0x3a4a5e);
    const faceMat = makeToonMaterial(0xfff7dc, { emissive: 0xffe89e, emissiveIntensity: 0.35 });
    const handMat = makeToonMaterial(0x141418);
    const skylineMat = makeToonMaterial(0x88a8c8);

    const tower = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(9, 46, 9), stoneMat);
    shaft.position.y = 23;
    addOutlineMesh(shaft, 0.22);
    tower.add(shaft);

    const belfry = new THREE.Mesh(new THREE.BoxGeometry(10.2, 11, 10.2), stoneMat);
    belfry.position.y = 48;
    addOutlineMesh(belfry, 0.22);
    tower.add(belfry);

    const clockFace = new THREE.Mesh(new THREE.CircleGeometry(3.8, 20), faceMat);
    clockFace.position.set(0, 48, 5.2);
    tower.add(clockFace);

    const handH = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, 0.2), handMat);
    handH.position.set(0, 48.8, 5.3);
    tower.add(handH);

    const handM = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.4, 0.2), handMat);
    handM.position.set(1.1, 48, 5.3);
    tower.add(handM);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(6.8, 19, 4), roofMat);
    spire.position.y = 62.5;
    spire.rotation.y = Math.PI / 4;
    addOutlineMesh(spire, 0.22);
    tower.add(spire);

    tower.position.set(22, -6, 0);
    this.horizonGroup.add(tower);

    // Distant stylized skyline silhouettes
    const blocks = [
      [-65, 16, 18], [-44, 24, 14], [-26, 18, 16], [-8, 14, 14],
      [44, 20, 16], [64, 15, 18], [84, 22, 16],
    ];
    for (const [bx, bh, bw] of blocks) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 10), skylineMat);
      b.position.set(bx, bh * 0.5 - 8, 6);
      this.horizonGroup.add(b);
    }

    // Fluffy comic clouds
    const cloudMat = makeToonMaterial(0xffffff);
    const cloudPositions = [
      [-54, 48, -10], [-14, 58, -16], [38, 54, -8], [68, 44, -14],
    ];
    for (const [cx, cy, cz] of cloudPositions) {
      const c = new THREE.Group();
      const s1 = new THREE.Mesh(new THREE.SphereGeometry(6.2, 12, 10), cloudMat);
      const s2 = new THREE.Mesh(new THREE.SphereGeometry(4.6, 12, 10), cloudMat);
      s2.position.set(-5.2, -1.0, 0);
      const s3 = new THREE.Mesh(new THREE.SphereGeometry(4.8, 12, 10), cloudMat);
      s3.position.set(5.4, -0.8, 0);
      c.add(s1, s2, s3);
      c.position.set(cx, cy, cz);
      this.horizonGroup.add(c);
    }

    this.group.add(this.horizonGroup);
  }

  private buildRainParticles(): void {
    const geom = new THREE.BufferGeometry();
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
    geom.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xd8f0ff,
      transparent: true,
      opacity: 0.0,
    });
    this.rainLines = new THREE.LineSegments(geom, mat);
    this.rainLines.frustumCulled = false;
    this.group.add(this.rainLines);
  }

  private buildTownhouse(seed: number): THREE.Group {
    const g = new THREE.Group();
    const w = 8.4 + (seed % 3) * 1.4;
    const h = 9.5 + (seed % 4) * 2.8;
    const d = 9.0;

    // Alternate warm brick & classic pastel London terrace facades
    const tints = [0xffffff, 0xffeedd, 0xf2d7d5, 0xdff0ea, 0xfaf0ca];
    const tint = tints[seed % tints.length];
    const facadeMat = makeToonMaterial(tint, { map: this.brickTex });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    addOutlineMesh(body, 0.09);
    g.add(body);

    // Slate roof cap
    const roofColors = [0x3d4856, 0x5c3c3c, 0x2d4a53];
    const roofMat = makeToonMaterial(roofColors[seed % roofColors.length]);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 1.0, d + 0.5), roofMat);
    roof.position.y = h + 0.5;
    addOutlineMesh(roof, 0.07);
    g.add(roof);

    // Chimney pot
    const chim = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.8, 1.1), makeToonMaterial(0xb84a39));
    chim.position.set(w * 0.22, h + 1.6, 0);
    addOutlineMesh(chim, 0.05);
    g.add(chim);

    return g;
  }

  private buildStreetLamp(): THREE.Group {
    const g = new THREE.Group();
    const ironMat = makeToonMaterial(0x1f242c);
    const glowMat = makeToonMaterial(0xfff099, { emissive: 0xffd95a, emissiveIntensity: 0.7 });

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 4.8, 8), ironMat);
    pole.position.y = 2.4;
    pole.castShadow = true;
    addOutlineMesh(pole, 0.025);
    g.add(pole);

    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.42), glowMat);
    lantern.position.y = 5.05;
    addOutlineMesh(lantern, 0.03);
    g.add(lantern);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.32, 4), ironMat);
    cap.position.y = 5.48;
    cap.rotation.y = Math.PI / 4;
    g.add(cap);

    return g;
  }

  private buildTree(): THREE.Group {
    const g = new THREE.Group();
    const trunkMat = makeToonMaterial(0x6e4326);
    const leafMat = makeToonMaterial(0x2fb555);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 2.2, 8), trunkMat);
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    addOutlineMesh(trunk, 0.03);
    g.add(trunk);

    const foliage1 = new THREE.Mesh(new THREE.SphereGeometry(1.45, 10, 8), leafMat);
    foliage1.position.y = 3.0;
    foliage1.castShadow = true;
    addOutlineMesh(foliage1, 0.05);
    g.add(foliage1);

    const foliage2 = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 8), leafMat);
    foliage2.position.set(0.65, 3.8, 0.2);
    addOutlineMesh(foliage2, 0.045);
    g.add(foliage2);

    return g;
  }

  private spawnSceneryRow(z: number): void {
    const idx = this.rowIndex++;
    const y = getRoadHeight(z);
    const rowGroup = new THREE.Group();
    rowGroup.position.set(getRoadCenterX(z), y, z);
    rowGroup.rotation.y = getRoadYaw(z);

    // Left & right buildings positioned cleanly along the outer sidewalk edge
    const houseX = ROAD_HALF_WIDTH + SIDEWALK_WIDTH + 5.2;
    if (this.buildingTemplate || this.roadsideTowerTemplate) {
      const pickModel = () => {
        if (this.buildingTemplate && this.roadsideTowerTemplate) {
          return (Math.random() < 0.3 ? this.roadsideTowerTemplate : this.buildingTemplate).clone(true);
        }
        return (this.buildingTemplate ?? this.roadsideTowerTemplate)!.clone(true);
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

    // Sidewalk props: alternate streetlamps, red telephone booths, and trees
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
      tree.position.set(-side * (ROAD_HALF_WIDTH + 2.65), 0.14, 1.0);
      rowGroup.add(tree);
    }

    this.group.add(rowGroup);
    this.sceneryRows.push({ z, group: rowGroup });
  }

  public update(playerZ: number, dt: number, rainIntensity: number): void {
    const zStart = playerZ + this.backLen;
    const zEnd = playerZ - this.aheadLen;

    this.updateRibbon(this.roadMesh, 0, ROAD_WIDTH + 0.6, 0, zStart, zEnd, 0.075, 1);
    this.updateRibbon(this.leftCurbMesh, -(ROAD_HALF_WIDTH + 0.22), 0.55, 0.12, zStart, zEnd, 0.2, 1);
    this.updateRibbon(this.rightCurbMesh, ROAD_HALF_WIDTH + 0.22, 0.55, 0.12, zStart, zEnd, 0.2, 1);
    this.updateRibbon(this.leftWalkMesh, -(ROAD_HALF_WIDTH + 0.45 + SIDEWALK_WIDTH * 0.5), SIDEWALK_WIDTH, 0.14, zStart, zEnd, 0.22, 1.3);
    this.updateRibbon(this.rightWalkMesh, ROAD_HALF_WIDTH + 0.45 + SIDEWALK_WIDTH * 0.5, SIDEWALK_WIDTH, 0.14, zStart, zEnd, 0.22, 1.3);
    this.updateRibbon(this.leftVergeMesh, -(ROAD_HALF_WIDTH + SIDEWALK_WIDTH + 16), 32, 0.08, zStart, zEnd, 0.1, 4);
    this.updateRibbon(this.rightVergeMesh, ROAD_HALF_WIDTH + SIDEWALK_WIDTH + 16, 32, 0.08, zStart, zEnd, 0.1, 4);

    // Wet road sheen during rainstorms
    this.roadMat.color.setHex(rainIntensity > 0.1 ? 0xcadbf0 : 0xffffff);

    // Recycle scenery rows behind player & spawn ahead
    while (this.sceneryRows.length > 0 && this.sceneryRows[0].z > playerZ + 28) {
      const old = this.sceneryRows.shift()!;
      this.group.remove(old.group);
    }
    while (this.nextRowZ > playerZ - 175) {
      this.spawnSceneryRow(this.nextRowZ);
      this.nextRowZ -= this.rowSpacing;
    }

    // Keep distant London horizon anchored ahead of player
    const baseY = getRoadHeight(playerZ);
    this.horizonGroup.position.set(getRoadCenterX(playerZ), baseY - 4, playerZ - 165);
    this.horizonGroup.rotation.y = getRoadYaw(playerZ) * 0.35;

    // Animate rain streaks around player
    const rainMat = this.rainLines.material as THREE.LineBasicMaterial;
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
      (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  public reset(): void {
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
}

function prepareNormalizedTemplate(
  scene: THREE.Object3D,
  targetHeight: number,
  _outlineScale: number,
  castShadow = false,
): THREE.Object3D {
  scene.traverse((obj) => {
    if ((obj as THREE.Points).isPoints || (obj as THREE.Line).isLine || (obj as THREE.Sprite).isSprite) {
      obj.visible = false;
    } else if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = castShadow;
      obj.receiveShadow = false;
    }
  });
  const rawBox = new THREE.Box3().setFromObject(scene);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);
  const h = Math.max(rawSize.y, 0.001);
  scene.scale.multiplyScalar(targetHeight / h);
  const box = new THREE.Box3().setFromObject(scene);
  scene.position.y -= box.min.y;
  const wrap = new THREE.Group();
  wrap.add(scene);
  return wrap;
}

export function prepareBoothTemplate(scene: THREE.Object3D): THREE.Object3D {
  return prepareNormalizedTemplate(scene, 2.8, 0.032, false);
}

export function prepareBuildingTemplate(scene: THREE.Object3D): THREE.Object3D {
  return prepareNormalizedTemplate(scene, 13.5, 0.032, false);
}

export function prepareTowerTemplate(scene: THREE.Object3D): THREE.Object3D {
  return prepareNormalizedTemplate(scene, 70, 0.12, false);
}

export function prepareTreeTemplate(scene: THREE.Object3D): THREE.Object3D {
  return prepareNormalizedTemplate(scene, 6.5, 0.032, false);
}

export function prepareLampTemplate(scene: THREE.Object3D): THREE.Object3D {
  return prepareNormalizedTemplate(scene, 4.8, 0.032, false);
}

function createGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4fb848';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#44a83e' : '#5ec755';
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    ctx.beginPath();
    ctx.arc(x, y, 14 + (i % 10), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#2f7d2b';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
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

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
