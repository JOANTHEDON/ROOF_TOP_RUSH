import * as THREE from 'three';

let sharedGradientMap: THREE.DataTexture | null = null;
const outlineMaterials = new Map<number, THREE.ShaderMaterial>();

export function getToonGradientMap(): THREE.DataTexture {
  if (sharedGradientMap) return sharedGradientMap;
  // 4-step vibrant comic cel-shading bands
  const data = new Uint8Array([
    105, 105, 105, 255,
    168, 168, 168, 255,
    222, 222, 222, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedGradientMap = tex;
  return tex;
}

export function getOutlineMaterial(thickness = 0.032): THREE.ShaderMaterial {
  const key = Math.round(thickness * 1000);
  const existing = outlineMaterials.get(key);
  if (existing) return existing;

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(0x141418) },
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
    `,
  });
  outlineMaterials.set(key, mat);
  return mat;
}

export function makeToonMaterial(
  color: THREE.ColorRepresentation,
  options?: {
    map?: THREE.Texture | null;
    emissive?: THREE.ColorRepresentation;
    emissiveIntensity?: number;
  },
): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradientMap(),
    map: options?.map ?? null,
    emissive: options?.emissive ? new THREE.Color(options.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: options?.emissiveIntensity ?? 0,
  });
  return mat;
}

export function addOutlineMesh(mesh: THREE.Mesh, thickness = 0.032): THREE.Mesh {
  const outline = new THREE.Mesh(mesh.geometry, getOutlineMaterial(thickness));
  outline.name = `${mesh.name}_outline`;
  outline.castShadow = false;
  outline.receiveShadow = false;
  mesh.add(outline);
  return outline;
}

export function applyComicStyle(
  root: THREE.Object3D,
  outlineThickness = 0.03,
  castShadow = true,
): void {
  const meshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      meshes.push(obj as THREE.Mesh);
    }
  });

  for (const mesh of meshes) {
    if (mesh.name.endsWith('_outline')) continue;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;

    const convertMat = (m: THREE.Material): THREE.Material => {
      const std = m as THREE.MeshStandardMaterial;
      const color = std.color ? std.color.clone() : new THREE.Color(0xffffff);
      const hsl = { h: 0, s: 0, l: 0 };
      color.getHSL(hsl);
      color.setHSL(hsl.h, Math.min(1, hsl.s * 1.12), Math.min(0.92, hsl.l * 1.04));

      const toon = new THREE.MeshToonMaterial({
        color,
        map: std.map ?? null,
        gradientMap: getToonGradientMap(),
      });
      if (m.name && (m.name.includes('Headlight') || m.name.includes('LampShade') || m.name.includes('BusLight'))) {
        toon.emissive = new THREE.Color(0xffe066);
        toon.emissiveIntensity = 0.45;
      }
      if (m.name && m.name.includes('Taillight')) {
        toon.emissive = new THREE.Color(0xff2a36);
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

export function createChevronRampTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffd93b';
  ctx.fillRect(0, 0, 256, 512);

  // Bold comic chevron arrows pointing forward (up on texture)
  ctx.fillStyle = '#141418';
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

  // Thick comic ink border
  ctx.strokeStyle = '#141418';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 238, 494);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createBarrierStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffd93b';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#141418';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 24, 64);
    ctx.lineTo(x + 48, 0);
    ctx.lineTo(x + 24, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#141418';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 56);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
