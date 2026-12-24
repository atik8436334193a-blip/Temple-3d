import * as THREE from 'three';
import { CharacterArchetypeId, CharacterGender } from '../types/game';

export type FaceStyle =
  | 'muscular_scar'
  | 'elder_wrinkles'
  | 'youth_sprinter'
  | 'martial_sensei'
  | 'acrobat_gold'
  | 'freckled_scout'
  | 'aristocrat_mature'
  | 'anime_hero'
  | 'comic_heroine'
  | 'cartoon_chibi';

export type HairStyleId =
  | 'spiked_fade'
  | 'elder_sidepart_beard'
  | 'curly_fade'
  | 'samurai_topknot'
  | 'braided_ponytail'
  | 'sleek_bob'
  | 'silver_chignon'
  | 'anime_spikes'
  | 'comic_twintails'
  | 'cartoon_aviator';

export type OutfitSilhouetteId =
  | 'heavy_vest'
  | 'safari_trench'
  | 'hoodie_vest'
  | 'martial_gi'
  | 'warrior_tunic'
  | 'cropped_bomber'
  | 'aristocrat_tailcoat'
  | 'anime_tech_scarf'
  | 'comic_flight'
  | 'cartoon_explorer';

export interface ArchetypeProfile {
  id: CharacterArchetypeId;
  gender: CharacterGender;
  is2DStyle: boolean;
  bodyScale: [number, number, number];
  headScale: number;
  eyeScale: number;
  sculpt: {
    chestBulk: number;
    waistPinch: number;
    armBulk: number;
    legBulk: number;
    jawWidth: number;
  };
  skinTintHex: number;
  faceStyle: FaceStyle;
  irisColors: { outer: string; inner: string; glow?: string };
  hairStyle: HairStyleId;
  hairColors: { main: number; tip?: number; streak?: number };
  outfitStyle: OutfitSilhouetteId;
  hideBuiltInBeard: boolean;
  outlineWidth: number;
  outlineColor: number;
}

export const ARCHETYPE_PROFILES: Record<CharacterArchetypeId, ArchetypeProfile> = {
  atlas_muscular: {
    id: 'atlas_muscular',
    gender: 'male',
    is2DStyle: false,
    bodyScale: [1.1, 1.06, 1.09],
    headScale: 1.0,
    eyeScale: 1.0,
    sculpt: {
      chestBulk: 0.017,
      waistPinch: -0.005,
      armBulk: 0.013,
      legBulk: 0.012,
      jawWidth: 0.007,
    },
    skinTintHex: 0xc98b63,
    faceStyle: 'muscular_scar',
    irisColors: { outer: '#3a2210', inner: '#8a5824' },
    hairStyle: 'spiked_fade',
    hairColors: { main: 0x1a1512 },
    outfitStyle: 'heavy_vest',
    hideBuiltInBeard: false,
    outlineWidth: 0,
    outlineColor: 0x000000,
  },
  elder_harlan: {
    id: 'elder_harlan',
    gender: 'male',
    is2DStyle: false,
    bodyScale: [1.03, 0.99, 1.03],
    headScale: 1.01,
    eyeScale: 1.0,
    sculpt: {
      chestBulk: 0.007,
      waistPinch: -0.008,
      armBulk: 0.004,
      legBulk: 0.004,
      jawWidth: 0.004,
    },
    skinTintHex: 0xe3b494,
    faceStyle: 'elder_wrinkles',
    irisColors: { outer: '#355166', inner: '#6c95b0' },
    hairStyle: 'elder_sidepart_beard',
    hairColors: { main: 0xc9ccd1, streak: 0xeff2f6 },
    outfitStyle: 'safari_trench',
    hideBuiltInBeard: true,
    outlineWidth: 0,
    outlineColor: 0x000000,
  },
  zephyr_sprinter: {
    id: 'zephyr_sprinter',
    gender: 'male',
    is2DStyle: false,
    bodyScale: [0.94, 1.02, 0.94],
    headScale: 0.98,
    eyeScale: 1.0,
    sculpt: {
      chestBulk: -0.003,
      waistPinch: 0.008,
      armBulk: -0.004,
      legBulk: 0.003,
      jawWidth: -0.003,
    },
    skinTintHex: 0xd19870,
    faceStyle: 'youth_sprinter',
    irisColors: { outer: '#2d3b1e', inner: '#7a8f3a' },
    hairStyle: 'curly_fade',
    hairColors: { main: 0x1b1411, tip: 0x3b261c },
    outfitStyle: 'hoodie_vest',
    hideBuiltInBeard: true,
    outlineWidth: 0,
    outlineColor: 0x000000,
  },
  kenji_martial: {
    id: 'kenji_martial',
    gender: 'male',
    is2DStyle: false,
    bodyScale: [1.0, 0.99, 1.0],
    headScale: 1.0,
    eyeScale: 1.0,
    sculpt: {
      chestBulk: 0.008,
      waistPinch: 0.006,
      armBulk: 0.005,
      legBulk: 0.007,
      jawWidth: 0.002,
    },
    skinTintHex: 0xe5b994,
    faceStyle: 'martial_sensei',
    irisColors: { outer: '#1e1612', inner: '#4a3525' },
    hairStyle: 'samurai_topknot',
    hairColors: { main: 0x191a20, streak: 0x8e96a0 },
    outfitStyle: 'martial_gi',
    hideBuiltInBeard: true,
    outlineWidth: 0,
    outlineColor: 0x000000,
  },
  zara_acrobat: {
    id: 'zara_acrobat',
    gender: 'female',
    is2DStyle: false,
    bodyScale: [0.99, 1.05, 0.99],
    headScale: 1.0,
    eyeScale: 1.0,
    sculpt: {
      chestBulk: 0.004,
      waistPinch: 0.009,
      armBulk: 0.002,
      legBulk: 0.005,
      jawWidth: -0.002,
    },
    skinTintHex: 0x6f432c,
    faceStyle: 'acrobat_gold',
    irisColors: { outer: '#3a210d', inner: '#b87a28' },
    hairStyle: 'braided_ponytail',
    hairColors: { main: 0x141010, tip: 0x382419 },
    outfitStyle: 'warrior_tunic',
    hideBuiltInBeard: true,
    outlineWidth: 0,
    outlineColor: 0x000000,
  },
  lily_scout: {
    id: 'lily_scout',
    gender: 'female',
    is2DStyle: false,
    bodyScale: [0.92, 0.91, 0.92],
    headScale: 1.04,
    eyeScale: 1.04,
    sculpt: {
      chestBulk: -0.004,
      waistPinch: 0.005,
      armBulk: -0.004,
      legBulk: -0.003,
      jawWidth: -0.004,
    },
    skinTintHex: 0xf4cfb6,
    faceStyle: 'freckled_scout',
    irisColors: { outer: '#1c1816', inner: '#5a4236' },
    hairStyle: 'sleek_bob',
    hairColors: { main: 0x1f1922, tip: 0xd94b76 },
    outfitStyle: 'cropped_bomber',
    hideBuiltInBeard: true,
    outlineWidth: 0,
    outlineColor: 0x000000,
  },
  miriam_commander: {
    id: 'miriam_commander',
    gender: 'female',
    is2DStyle: false,
    bodyScale: [0.98, 1.01, 0.98],
    headScale: 1.0,
    eyeScale: 1.0,
    sculpt: {
      chestBulk: 0.003,
      waistPinch: 0.006,
      armBulk: 0.0,
      legBulk: 0.002,
      jawWidth: 0.0,
    },
    skinTintHex: 0xdbb08e,
    faceStyle: 'aristocrat_mature',
    irisColors: { outer: '#1d4d3e', inner: '#4ca683' },
    hairStyle: 'silver_chignon',
    hairColors: { main: 0x3b3335, streak: 0xd2d6dc },
    outfitStyle: 'aristocrat_tailcoat',
    hideBuiltInBeard: true,
    outlineWidth: 0,
    outlineColor: 0x000000,
  },
  anime_ren: {
    id: 'anime_ren',
    gender: 'male',
    is2DStyle: true,
    bodyScale: [0.96, 0.98, 0.96],
    headScale: 1.15,
    eyeScale: 1.24,
    sculpt: {
      chestBulk: 0.002,
      waistPinch: 0.007,
      armBulk: -0.002,
      legBulk: 0.002,
      jawWidth: -0.006,
    },
    skinTintHex: 0xfce0cb,
    faceStyle: 'anime_hero',
    irisColors: { outer: '#0f2d7a', inner: '#38bdf8', glow: '#bae6fd' },
    hairStyle: 'anime_spikes',
    hairColors: { main: 0x141724, tip: 0xe63946 },
    outfitStyle: 'anime_tech_scarf',
    hideBuiltInBeard: true,
    outlineWidth: 0.0042,
    outlineColor: 0x12101a,
  },
  comic_nova: {
    id: 'comic_nova',
    gender: 'female',
    is2DStyle: true,
    bodyScale: [0.96, 1.0, 0.96],
    headScale: 1.13,
    eyeScale: 1.24,
    sculpt: {
      chestBulk: 0.002,
      waistPinch: 0.009,
      armBulk: -0.002,
      legBulk: 0.003,
      jawWidth: -0.005,
    },
    skinTintHex: 0xf6d5be,
    faceStyle: 'comic_heroine',
    irisColors: { outer: '#4a148c', inner: '#e040fb', glow: '#f8bbd0' },
    hairStyle: 'comic_twintails',
    hairColors: { main: 0x06b6d4, tip: 0xf43f5e },
    outfitStyle: 'comic_flight',
    hideBuiltInBeard: true,
    outlineWidth: 0.0044,
    outlineColor: 0x0e0c14,
  },
  cartoon_pip: {
    id: 'cartoon_pip',
    gender: 'male',
    is2DStyle: true,
    bodyScale: [0.95, 0.87, 0.95],
    headScale: 1.26,
    eyeScale: 1.32,
    sculpt: {
      chestBulk: 0.004,
      waistPinch: -0.003,
      armBulk: 0.004,
      legBulk: 0.005,
      jawWidth: 0.003,
    },
    skinTintHex: 0xf7caa7,
    faceStyle: 'cartoon_chibi',
    irisColors: { outer: '#59330c', inner: '#f59e0b', glow: '#fef08a' },
    hairStyle: 'cartoon_aviator',
    hairColors: { main: 0x6b3a1e, tip: 0xa15c34 },
    outfitStyle: 'cartoon_explorer',
    hideBuiltInBeard: true,
    outlineWidth: 0.0048,
    outlineColor: 0x1b120e,
  },
};

let cachedToonGradient: THREE.DataTexture | null = null;

/**
 * Crisp 4-band cel-shading ramp for 2D-inspired characters recreated in 3D.
 */
export function getToonGradientMap(): THREE.DataTexture {
  if (cachedToonGradient) return cachedToonGradient;
  // 4-step RGBA cel shading bands
  const data = new Uint8Array([
    82, 82, 92, 255,
    148, 148, 158, 255,
    218, 218, 224, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonGradient = tex;
  return tex;
}

/**
 * Inverted-hull ink outline material that extrudes along vertex normals BEFORE skinning,
 * keeping 2D-inspired black comic/anime outlines crisp through every running/jumping pose.
 */
export function createInkOutlineMaterial(
  outlineWidth: number,
  outlineColor: number
): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    color: 0x000000,
    emissive: new THREE.Color(outlineColor),
    emissiveIntensity: 1.0,
    side: THREE.BackSide,
  });
  mat.customProgramCacheKey = () => `ink_outline_${outlineWidth.toFixed(4)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uInkOutlineWidth = { value: outlineWidth };
    shader.vertexShader =
      `uniform float uInkOutlineWidth;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed += normalize( objectNormal ) * uInkOutlineWidth;`
      );
  };
  mat.needsUpdate = true;
  return mat;
}

export function attachOutlineClone(
  mesh: THREE.Mesh,
  outlineMat: THREE.Material
): THREE.Mesh {
  let outline: THREE.Mesh;
  if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
    const sm = mesh as THREE.SkinnedMesh;
    const outSm = new THREE.SkinnedMesh(sm.geometry, outlineMat);
    outSm.bind(sm.skeleton, sm.bindMatrix);
    outline = outSm;
  } else {
    outline = new THREE.Mesh(mesh.geometry, outlineMat);
  }
  outline.name = `${mesh.name}_InkOutline`;
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.frustumCulled = false;
  outline.userData.sharedGltfGeometry = true;
  if (mesh.parent) {
    mesh.parent.add(outline);
    outline.position.copy(mesh.position);
    outline.rotation.copy(mesh.rotation);
    outline.scale.copy(mesh.scale);
  }
  return outline;
}

/**
 * Clones a GLB mesh's BufferGeometry and sculpts bind-pose body/face/limb/head proportions
 * cleanly while leaving skeleton bone pivots intact for artifact-free mocap animation.
 */
export function sculptArchetypeGeometry(
  mesh: THREE.Mesh,
  profile: ArchetypeProfile,
  headPivotY: number
): void {
  const geo = mesh.geometry.clone();
  mesh.geometry = geo;
  mesh.userData.sharedGltfGeometry = false;

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute | undefined;
  if (!pos) return;

  const isMale = profile.gender === 'male';
  const torsoNeckY = isMale ? 1.53 : 1.44;
  const waistLowY = isMale ? 0.96 : 0.94;
  const chestLowY = isMale ? 1.18 : 1.16;
  const headEyeY = isMale ? 1.726 : 1.633;

  const name = mesh.name;
  const isEye = name === 'EyeLeft' || name === 'EyeRight';
  const isHeadGroup = name === 'Wolf3D_Head' || name === 'Wolf3D_Teeth' || isEye;

  // Compute local eye center if scaling eye orbs for 2D characters
  let eyeCx = 0;
  let eyeCy = 0;
  let eyeCz = 0;
  if (isEye && profile.eyeScale !== 1.0) {
    for (let i = 0; i < pos.count; i++) {
      eyeCx += pos.getX(i);
      eyeCy += pos.getY(i);
      eyeCz += pos.getZ(i);
    }
    eyeCx /= Math.max(1, pos.count);
    eyeCy /= Math.max(1, pos.count);
    eyeCz /= Math.max(1, pos.count);
  }

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = norm ? norm.getX(i) : 0;
    const ny = norm ? norm.getY(i) : 0;
    const nz = norm ? norm.getZ(i) : 0;

    // 1. Body thickness / silhouette sculpting along surface normals
    if (!isHeadGroup) {
      if (y >= chestLowY && y <= torsoNeckY && Math.abs(x) < 0.23) {
        const b = profile.sculpt.chestBulk;
        if (b !== 0) {
          x += nx * b;
          y += ny * b * 0.14;
          z += nz * b * 0.92;
        }
      } else if (y >= waistLowY && y < chestLowY && Math.abs(x) < 0.21) {
        const w = profile.sculpt.waistPinch;
        if (w !== 0) {
          const factor = 1 - w * 2.8;
          x *= factor;
          z *= 1 - w * 1.9;
        }
      } else if (Math.abs(x) >= 0.21 && y > 1.0) {
        const a = profile.sculpt.armBulk;
        if (a !== 0) {
          x += nx * a * 0.55;
          y += ny * a * 0.85;
          z += nz * a * 0.85;
        }
      } else if (y < waistLowY && y > 0.14) {
        const l = profile.sculpt.legBulk;
        if (l !== 0) {
          x += nx * l;
          z += nz * l;
        }
      }
    }

    // 2. Jawline definition on Wolf3D_Head
    if (name === 'Wolf3D_Head' && profile.sculpt.jawWidth !== 0) {
      if (y < headEyeY - 0.03 && y > headPivotY - 0.05) {
        const jw = profile.sculpt.jawWidth;
        x += Math.sign(x) * Math.min(1, Math.abs(x) * 14) * jw;
      }
    }

    // 3. Expressive oversized 2D eye geometry scaling before head scaling
    if (isEye && profile.eyeScale !== 1.0) {
      x = eyeCx + (x - eyeCx) * profile.eyeScale;
      y = eyeCy + (y - eyeCy) * profile.eyeScale;
      z = eyeCz + (z - eyeCz) * (0.98 + (profile.eyeScale - 1) * 0.45);
    }

    // 4. Head-to-body proportion scaling (smoothly blended at neck base)
    if (isHeadGroup && profile.headScale !== 1.0) {
      const blend = name === 'Wolf3D_Head'
        ? THREE.MathUtils.smoothstep(y, torsoNeckY - 0.04, torsoNeckY + 0.055)
        : 1.0;
      const s = THREE.MathUtils.lerp(1.0, profile.headScale, blend);
      x = x * s;
      y = headPivotY + (y - headPivotY) * s;
      z = 0.02 + (z - 0.02) * s;
    }

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

function hexToRgbCss(hex: number): string {
  const c = new THREE.Color(hex);
  const r = Math.round(c.r * 255);
  const g = Math.round(c.g * 255);
  const b = Math.round(c.b * 255);
  return `rgb(${r},${g},${b})`;
}

/**
 * Composites high-resolution procedural facial details (age lines, scars, stubble,
 * tribal markings, freckles, or crisp 2D anime/comic/cartoon facial shading) onto Wolf3D_Head UVs.
 */
export function buildCustomFaceTexture(
  sourceMap: THREE.Texture | null,
  profile: ArchetypeProfile,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const sz = 512;
  const canvas = document.createElement('canvas');
  canvas.width = sz;
  canvas.height = sz;
  const ctx = canvas.getContext('2d')!;

  const srcImg = sourceMap?.image as CanvasImageSource | undefined;
  if (!profile.is2DStyle && srcImg) {
    ctx.drawImage(srcImg, 0, 0, sz, sz);
    // Modulate complexion smoothly while retaining realistic skin pores/AO
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = hexToRgbCss(new THREE.Color(profile.skinTintHex).lerp(new THREE.Color(0xffffff), 0.35).getHex());
    ctx.fillRect(0, 0, sz, sz);
    ctx.globalCompositeOperation = 'source-over';
  } else {
    // Clean stylized 2D cel-shaded skin base
    ctx.fillStyle = hexToRgbCss(profile.skinTintHex);
    ctx.fillRect(0, 0, sz, sz);

    // Subtle neck/under-chin cel shadow band (v > 0.56)
    ctx.fillStyle = 'rgba(135, 65, 58, 0.22)';
    ctx.fillRect(0, sz * 0.58, sz, sz * 0.42);
  }

  const ux = (u: number) => u * sz;
  const vy = (v: number) => v * sz; // flipY = false on GLTF textures

  switch (profile.faceStyle) {
    case 'muscular_scar': {
      // Heavy jawline 5-o'clock stubble shadow + rugged diagonal scar across left cheek/brow
      const g = ctx.createRadialGradient(ux(0.5), vy(0.52), 18, ux(0.5), vy(0.52), 95);
      g.addColorStop(0, 'rgba(32,22,16,0.34)');
      g.addColorStop(1, 'rgba(32,22,16,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(ux(0.5), vy(0.54), 95, 52, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(128,64,54,0.8)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ux(0.61), vy(0.27));
      ctx.lineTo(ux(0.66), vy(0.39));
      ctx.stroke();
      ctx.strokeStyle = 'rgba(245,208,185,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ux(0.613), vy(0.27));
      ctx.lineTo(ux(0.663), vy(0.39));
      ctx.stroke();
      break;
    }

    case 'elder_wrinkles': {
      // Silver eyebrows, forehead wrinkles, crow's feet, laugh lines
      ctx.strokeStyle = 'rgba(226,230,236,0.92)';
      ctx.lineWidth = 6;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(ux(0.5 + s * 0.045), vy(0.292));
        ctx.quadraticCurveTo(ux(0.5 + s * 0.095), vy(0.278), ux(0.5 + s * 0.145), vy(0.298));
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(112,72,54,0.36)';
      ctx.lineWidth = 2;
      for (let r = 0; r < 3; r++) {
        ctx.beginPath();
        ctx.moveTo(ux(0.41), vy(0.215 + r * 0.02));
        ctx.quadraticCurveTo(ux(0.5), vy(0.208 + r * 0.02), ux(0.59), vy(0.215 + r * 0.02));
        ctx.stroke();
      }
      // Crow's feet & laugh lines
      for (const s of [-1, 1]) {
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          ctx.moveTo(ux(0.5 + s * 0.14), vy(0.328));
          ctx.lineTo(ux(0.5 + s * 0.175), vy(0.328 + k * 0.012));
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(ux(0.5 + s * 0.045), vy(0.40));
        ctx.quadraticCurveTo(ux(0.5 + s * 0.072), vy(0.44), ux(0.5 + s * 0.068), vy(0.48));
        ctx.stroke();
      }
      break;
    }

    case 'youth_sprinter': {
      // Warm healthy cheek glow & crisp dark youthful brows
      for (const cu of [0.35, 0.65]) {
        const g = ctx.createRadialGradient(ux(cu), vy(0.37), 4, ux(cu), vy(0.37), 34);
        g.addColorStop(0, 'rgba(218,98,74,0.18)');
        g.addColorStop(1, 'rgba(218,98,74,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ux(cu), vy(0.37), 34, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'martial_sensei': {
      // Determined angled brows + light cheekbone lines
      ctx.strokeStyle = 'rgba(28,24,24,0.85)';
      ctx.lineWidth = 5;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(ux(0.5 + s * 0.04), vy(0.295));
        ctx.lineTo(ux(0.5 + s * 0.14), vy(0.275));
        ctx.stroke();
      }
      break;
    }

    case 'acrobat_gold': {
      // Luminous gold warrior cheek & forehead sun markings on rich ebony skin
      ctx.fillStyle = '#f5c249';
      ctx.strokeStyle = '#f5c249';
      ctx.lineWidth = 3;
      // Forehead diamond
      ctx.beginPath();
      ctx.moveTo(ux(0.5), vy(0.22));
      ctx.lineTo(ux(0.514), vy(0.242));
      ctx.lineTo(ux(0.5), vy(0.264));
      ctx.lineTo(ux(0.486), vy(0.242));
      ctx.closePath();
      ctx.fill();
      // Twin gold cheek stripes
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(ux(0.5 + s * 0.105), vy(0.37));
        ctx.lineTo(ux(0.5 + s * 0.175), vy(0.362));
        ctx.moveTo(ux(0.5 + s * 0.11), vy(0.386));
        ctx.lineTo(ux(0.5 + s * 0.172), vy(0.38));
        ctx.stroke();
      }
      break;
    }

    case 'freckled_scout': {
      // Warm rosy cheeks & cute freckles across nose bridge & cheeks
      for (const cu of [0.35, 0.65]) {
        const g = ctx.createRadialGradient(ux(cu), vy(0.37), 4, ux(cu), vy(0.37), 36);
        g.addColorStop(0, 'rgba(235,96,112,0.34)');
        g.addColorStop(1, 'rgba(235,96,112,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ux(cu), vy(0.37), 36, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(135,74,50,0.52)';
      const dots = [
        [0.47, 0.37], [0.53, 0.37], [0.49, 0.382], [0.515, 0.378],
        [0.37, 0.365], [0.39, 0.375], [0.355, 0.382],
        [0.63, 0.365], [0.61, 0.375], [0.645, 0.382],
      ];
      for (const [du, dv] of dots) {
        ctx.beginPath();
        ctx.arc(ux(du), vy(dv), 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'aristocrat_mature': {
      // Subtle mature poise lines, silver-tinted brows, soft rose lips & cheekbone contour
      ctx.strokeStyle = 'rgba(110,74,64,0.28)';
      ctx.lineWidth = 2;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(ux(0.5 + s * 0.048), vy(0.405));
        ctx.quadraticCurveTo(ux(0.5 + s * 0.068), vy(0.44), ux(0.5 + s * 0.064), vy(0.475));
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(185,188,196,0.68)';
      ctx.lineWidth = 4;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(ux(0.5 + s * 0.045), vy(0.288));
        ctx.quadraticCurveTo(ux(0.5 + s * 0.095), vy(0.272), ux(0.5 + s * 0.145), vy(0.29));
        ctx.stroke();
      }
      break;
    }

    case 'anime_hero':
    case 'comic_heroine':
    case 'cartoon_chibi': {
      // Crisp 2D inked anime/comic upper eye-lashes, sharp inked brows, cel cheek blush & stylized nose wedge
      const isComic = profile.faceStyle === 'comic_heroine';
      const isCartoon = profile.faceStyle === 'cartoon_chibi';
      const browColor = isComic ? '#0891b2' : isCartoon ? '#542d16' : '#141724';

      ctx.strokeStyle = '#12101a';
      ctx.lineWidth = 6.5;
      for (const s of [-1, 1]) {
        // Bold inked upper lash arc around eye sockets
        ctx.beginPath();
        ctx.arc(ux(0.5 + s * 0.108), vy(0.33), 26, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      }

      // Expressive inked brows
      ctx.strokeStyle = browColor;
      ctx.lineWidth = 5;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(ux(0.5 + s * 0.045), vy(0.286));
        ctx.quadraticCurveTo(ux(0.5 + s * 0.095), vy(0.268), ux(0.5 + s * 0.148), vy(0.282));
        ctx.stroke();
      }

      // Stylized nose cel-shadow wedge
      ctx.fillStyle = 'rgba(176, 98, 86, 0.34)';
      ctx.beginPath();
      ctx.moveTo(ux(0.5), vy(0.35));
      ctx.lineTo(ux(0.522), vy(0.402));
      ctx.lineTo(ux(0.495), vy(0.405));
      ctx.closePath();
      ctx.fill();

      // Anime / comic blush ovals + diagonal ink hash strokes
      for (const s of [-1, 1]) {
        const cx = ux(0.5 + s * 0.135);
        const cy = vy(0.378);
        const bg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 28);
        bg.addColorStop(0, isCartoon ? 'rgba(244, 92, 92, 0.45)' : 'rgba(244, 108, 128, 0.34)');
        bg.addColorStop(1, 'rgba(244, 108, 128, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(cx, cy, 28, 0, Math.PI * 2);
        ctx.fill();

        if (!isCartoon) {
          ctx.strokeStyle = 'rgba(232, 82, 108, 0.55)';
          ctx.lineWidth = 2;
          for (let h = -1; h <= 1; h++) {
            ctx.beginPath();
            ctx.moveTo(cx + h * 7 - 3, cy + 5);
            ctx.lineTo(cx + h * 7 + 3, cy - 5);
            ctx.stroke();
          }
        }
      }

      // Cartoon freckles for Pip
      if (isCartoon) {
        ctx.fillStyle = '#9c5228';
        for (const [du, dv] of [
          [0.37, 0.372], [0.39, 0.382], [0.355, 0.384],
          [0.63, 0.372], [0.61, 0.382], [0.645, 0.384],
        ]) {
          ctx.beginPath();
          ctx.arc(ux(du), vy(dv), 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates centered 256x256 iris textures (realistic radial fibers or luminous 2D anime/comic irises).
 */
export function buildCustomEyeTexture(
  profile: ArchetypeProfile,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const sz = 256;
  const canvas = document.createElement('canvas');
  canvas.width = sz;
  canvas.height = sz;
  const ctx = canvas.getContext('2d')!;
  const cx = sz * 0.5;
  const cy = sz * 0.5;

  // Clean bright sclera
  ctx.fillStyle = profile.is2DStyle ? '#ffffff' : '#f4f0e8';
  ctx.fillRect(0, 0, sz, sz);

  const irisRadius = profile.is2DStyle ? sz * 0.33 : sz * 0.24;
  const pupilRadius = profile.is2DStyle ? sz * 0.14 : sz * 0.1;

  // Iris gradient
  const grad = ctx.createRadialGradient(cx, cy, pupilRadius * 0.8, cx, cy, irisRadius);
  grad.addColorStop(0.0, profile.irisColors.inner);
  grad.addColorStop(0.65, profile.irisColors.outer);
  grad.addColorStop(1.0, '#100c14');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, irisRadius, 0, Math.PI * 2);
  ctx.fill();

  if (profile.is2DStyle && profile.irisColors.glow) {
    // Stylized lower anime iris crescent reflection
    ctx.fillStyle = profile.irisColors.glow;
    ctx.beginPath();
    ctx.ellipse(cx, cy + irisRadius * 0.42, irisRadius * 0.55, irisRadius * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dark pupil
  ctx.fillStyle = '#090910';
  ctx.beginPath();
  ctx.arc(cx, cy, pupilRadius, 0, Math.PI * 2);
  ctx.fill();

  // Crisp upper catchlight(s)
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - irisRadius * 0.38, cy - irisRadius * 0.38, irisRadius * (profile.is2DStyle ? 0.26 : 0.15), 0, Math.PI * 2);
  ctx.fill();
  if (profile.is2DStyle) {
    ctx.beginPath();
    ctx.arc(cx + irisRadius * 0.32, cy + irisRadius * 0.25, irisRadius * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates custom patterned/styled garment textures for Wolf3D_Outfit_Top & Bottom
 * (halftone comic shading, cel anime color-blocking, quilted armor, tweed, kimono weave).
 */
export function buildCustomOutfitTopTexture(
  sourceMap: THREE.Texture | null,
  profile: ArchetypeProfile,
  jacketColor: number,
  accentColor: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const sz = 512;
  const canvas = document.createElement('canvas');
  canvas.width = sz;
  canvas.height = sz;
  const ctx = canvas.getContext('2d')!;

  const primaryCss = hexToRgbCss(jacketColor);
  const accentCss = hexToRgbCss(accentColor);
  const srcImg = sourceMap?.image as CanvasImageSource | undefined;

  if (!profile.is2DStyle && srcImg) {
    ctx.drawImage(srcImg, 0, 0, sz, sz);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = hexToRgbCss(new THREE.Color(jacketColor).lerp(new THREE.Color(0xffffff), 0.28).getHex());
    ctx.fillRect(0, 0, sz, sz);
    ctx.globalCompositeOperation = 'source-over';
  } else {
    // Crisp flat 2D cel garment color block
    ctx.fillStyle = primaryCss;
    ctx.fillRect(0, 0, sz, sz);
  }

  // Distinct surface styling per character archetype
  if (profile.id === 'comic_nova') {
    // Pop-art comic halftone dots + crisp inked seam lines + accent stripes
    ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
    for (let y = 12; y < sz; y += 22) {
      for (let x = (y % 44 === 12 ? 10 : 21); x < sz; x += 22) {
        ctx.beginPath();
        ctx.arc(x, y, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = accentCss;
    ctx.fillRect(0, sz * 0.42, sz, 22);
    ctx.strokeStyle = '#0e0c14';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, sz * 0.42, sz, 22);
  } else if (profile.id === 'anime_ren') {
    // Sleek anime tech-jacket bold diagonal white/crimson accent stripes + ink seams
    ctx.fillStyle = accentCss;
    ctx.beginPath();
    ctx.moveTo(0, sz * 0.34);
    ctx.lineTo(sz, sz * 0.28);
    ctx.lineTo(sz, sz * 0.36);
    ctx.lineTo(0, sz * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#12101a';
    ctx.lineWidth = 5;
    ctx.stroke();
  } else if (profile.id === 'cartoon_pip') {
    // Bright cartoon patches & bold stitched pockets
    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 6;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(18, 18, sz - 36, sz - 36);
    ctx.setLineDash([]);
  } else if (profile.id === 'atlas_muscular') {
    // Heavyweight tactical armor ribbing
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 24; y < sz; y += 44) {
      ctx.fillRect(0, y, sz, 14);
    }
    ctx.fillStyle = accentCss;
    ctx.fillRect(0, sz * 0.46, sz, 8);
  } else if (profile.id === 'zephyr_sprinter') {
    // Sleek athletic neon racing stripes
    ctx.fillStyle = accentCss;
    ctx.fillRect(0, sz * 0.32, sz, 18);
    ctx.fillRect(0, sz * 0.68, sz, 10);
  } else if (profile.id === 'kenji_martial' || profile.id === 'zara_acrobat') {
    // Embroidered geometric trim bands
    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 5;
    for (let y = 40; y < sz; y += 120) {
      ctx.strokeRect(12, y, sz - 24, 34);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}
