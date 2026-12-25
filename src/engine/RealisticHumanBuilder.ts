import * as THREE from 'three';
import { getCharacterById } from '../data/gameData';
import { CharacterId, CharacterSkin } from '../types/game';
import { JacketClothSim } from './JacketClothSim';
import { MaterialLibrary } from './MaterialLibrary';
import {
  HumanAnatomyGroups,
  PlayerRig,
  SkinShaderUniforms,
} from './PlayerAnimationController';

interface HumanTextureBundle {
  faceAlbedo: THREE.CanvasTexture;
  faceNormal: THREE.CanvasTexture;
  faceRoughness: THREE.CanvasTexture;
  irisAlbedo: THREE.CanvasTexture;
  skinAlbedo: THREE.CanvasTexture;
  skinNormal: THREE.CanvasTexture;
  skinRoughness: THREE.CanvasTexture;
  fabricAlbedo: THREE.CanvasTexture;
  fabricNormal: THREE.CanvasTexture;
  fabricRoughness: THREE.CanvasTexture;
  shirtAlbedo: THREE.CanvasTexture;
  shirtNormal: THREE.CanvasTexture;
  twillAlbedo: THREE.CanvasTexture;
  twillNormal: THREE.CanvasTexture;
  twillRoughness: THREE.CanvasTexture;
  leatherAlbedo: THREE.CanvasTexture;
  leatherNormal: THREE.CanvasTexture;
  leatherRoughness: THREE.CanvasTexture;
  hairAlbedo: THREE.CanvasTexture;
  hairNormal: THREE.CanvasTexture;
  hairRoughness: THREE.CanvasTexture;
}

interface LoftRing {
  cx: number;
  cy: number;
  cz: number;
  rx: number;
  rz: number;
  v: number;
  bones: [number, number, number, number];
  weights: [number, number, number, number];
  /** Anatomical contour modulation per radial angle (theta=0 +X right, PI/2 +Z back, PI -X left, 3PI/2 -Z front) */
  sculpt?: (theta: number) => { drx?: number; drz?: number; dy?: number; dz?: number };
}

// 31-Bone Standard Humanoid Skeleton Indices
const B = {
  Hips: 0,
  Spine: 1,
  Chest: 2,
  Neck: 3,
  Head: 4,
  LeftShoulder: 5,
  LeftUpperArm: 6,
  LeftLowerArm: 7,
  LeftHand: 8,
  LeftThumb: 9,
  LeftIndex: 10,
  LeftMiddle: 11,
  LeftRing: 12,
  LeftPinky: 13,
  RightShoulder: 14,
  RightUpperArm: 15,
  RightLowerArm: 16,
  RightHand: 17,
  RightThumb: 18,
  RightIndex: 19,
  RightMiddle: 20,
  RightRing: 21,
  RightPinky: 22,
  LeftUpperLeg: 23,
  LeftLowerLeg: 24,
  LeftFoot: 25,
  LeftToe: 26,
  RightUpperLeg: 27,
  RightLowerLeg: 28,
  RightFoot: 29,
  RightToe: 30,
} as const;

/**
 * Builds a continuous, smoothly vertex-weighted THREE.SkinnedMesh from ordered
 * parametric anatomical cross-sections with outward normals, UVs, and tangents.
 */
function buildLoftedSkinnedGeometry(
  rings: LoftRing[],
  radialSegments: number,
  capBottom = false,
  capTop = false
): THREE.BufferGeometry {
  const stride = radialSegments + 1;
  const ringCount = rings.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < ringCount; r++) {
    const ring = rings[r];
    for (let s = 0; s <= radialSegments; s++) {
      const u = s / radialSegments;
      const theta = u * Math.PI * 2;
      const mod = ring.sculpt ? ring.sculpt(theta) : null;
      const rx = Math.max(0.0005, ring.rx + (mod?.drx ?? 0));
      const rz = Math.max(0.0005, ring.rz + (mod?.drz ?? 0));
      const x = ring.cx + Math.cos(theta) * rx;
      const y = ring.cy + (mod?.dy ?? 0);
      const z = ring.cz + Math.sin(theta) * rz + (mod?.dz ?? 0);

      positions.push(x, y, z);
      uvs.push(u, ring.v);
      skinIndices.push(ring.bones[0], ring.bones[1], ring.bones[2], ring.bones[3]);
      skinWeights.push(ring.weights[0], ring.weights[1], ring.weights[2], ring.weights[3]);
    }
  }

  for (let r = 0; r < ringCount - 1; r++) {
    for (let s = 0; s < radialSegments; s++) {
      const a = r * stride + s;
      const b = r * stride + s + 1;
      const c = (r + 1) * stride + s;
      const d = (r + 1) * stride + s + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (capBottom && ringCount > 0) {
    const ring = rings[0];
    const centerIdx = positions.length / 3;
    positions.push(ring.cx, ring.cy, ring.cz);
    uvs.push(0.5, ring.v);
    skinIndices.push(...ring.bones);
    skinWeights.push(...ring.weights);
    for (let s = 0; s < radialSegments; s++) {
      indices.push(centerIdx, s, s + 1);
    }
  }

  if (capTop && ringCount > 0) {
    const ring = rings[ringCount - 1];
    const base = (ringCount - 1) * stride;
    const centerIdx = positions.length / 3;
    positions.push(ring.cx, ring.cy, ring.cz);
    uvs.push(0.5, ring.v);
    skinIndices.push(...ring.bones);
    skinWeights.push(...ring.weights);
    for (let s = 0; s < radialSegments; s++) {
      indices.push(centerIdx, base + s + 1, base + s);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeTangents();
  return geo;
}

/**
 * Builds a sleek, curved, tapered game-engine hair ribbon card along a 3D spline
 * (replaces clunky cylindrical tubes with layered natural hair strands).
 */
function buildHairCardGeometry(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  baseWidth: number,
  tipWidth: number,
  archHeight: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pts = curve.getPoints(segments);
  const upRef = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const center = new THREE.Vector3(0, 0.1, 0.004);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = pts[i];
    curve.getTangent(t, tangent).normalize();
    normal.subVectors(p, center).normalize();
    side.crossVectors(tangent, normal);
    if (side.lengthSq() < 1e-4) {
      side.crossVectors(tangent, upRef);
    }
    side.normalize();

    // Smooth taper at root and pointed natural tip
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.92 + 0.08);
    const halfW = THREE.MathUtils.lerp(baseWidth, tipWidth, t) * (0.45 + 0.55 * envelope) * 0.5;
    const arch = archHeight * envelope;

    // 3 vertices across width (left edge, arched center ridge, right edge)
    const lx = p.x - side.x * halfW;
    const ly = p.y - side.y * halfW;
    const lz = p.z - side.z * halfW;

    const mx = p.x + normal.x * arch;
    const my = p.y + normal.y * arch;
    const mz = p.z + normal.z * arch;

    const rx = p.x + side.x * halfW;
    const ry = p.y + side.y * halfW;
    const rz = p.z + side.z * halfW;

    positions.push(lx, ly, lz, mx, my, mz, rx, ry, rz);
    uvs.push(0, t, 0.5, t, 1, t);
  }

  for (let i = 0; i < segments; i++) {
    const r0 = i * 3;
    const r1 = (i + 1) * 3;
    indices.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
    indices.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Converts a grayscale height canvas into a tangent-space PBR Normal Map using Sobel gradients.
 */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const xx = (x + w) % w;
    const yy = (y + h) % h;
    return src[(yy * w + xx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const i = (y * w + x) * 4;
      dst[i] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[i + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[i + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[i + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Injects a physically-inspired wrap-diffuse & backlit Subsurface Scattering (SSS)
 * dermal skin shader onto a MeshPhysicalMaterial while preserving full Three.js PBR
 * lighting, directional shadows, environment reflections, and SkinnedMesh bone skinning.
 */
function applySkinSubsurfaceShader(
  mat: THREE.MeshPhysicalMaterial,
  skinUniforms: SkinShaderUniforms,
  cacheKey: string
): void {
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = skinUniforms.uSunDir;
    shader.uniforms.uSunTint = skinUniforms.uSunTint;
    shader.uniforms.uSubsurfaceColor = skinUniforms.uSubsurfaceColor;
    shader.uniforms.uSubsurfaceStrength = skinUniforms.uSubsurfaceStrength;

    shader.vertexShader =
      `varying vec3 vSkinWorldNormal;\nvarying vec3 vSkinWorldPos;\n` +
      shader.vertexShader
        .replace(
          '#include <defaultnormal_vertex>',
          `#include <defaultnormal_vertex>
          vSkinWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );`
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vSkinWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`
        );

    shader.fragmentShader =
      `uniform vec3 uSunDir;
      uniform vec3 uSunTint;
      uniform vec3 uSubsurfaceColor;
      uniform float uSubsurfaceStrength;
      varying vec3 vSkinWorldNormal;
      varying vec3 vSkinWorldPos;\n` +
      shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          vec3 sN = normalize( vSkinWorldNormal );
          vec3 sV = normalize( cameraPosition - vSkinWorldPos );
          vec3 sL = normalize( uSunDir );
          float ndotl = dot( sN, sL );
          // Pre-integrated wrap-diffuse dermal scatter across the shadow terminator
          float terminatorBand = pow( clamp( 1.0 - abs( ndotl ), 0.0, 1.0 ), 2.2 ) * smoothstep( -0.45, 0.45, ndotl );
          // Backlit translucent rim scatter for ears, nose bridge, cheeks, and fingers
          float backScatter = pow( clamp( dot( sV, -sL + sN * 0.35 ), 0.0, 1.0 ), 3.0 );
          // Grazing peach-fuzz skin Fresnel sheen
          float skinFresnel = pow( 1.0 - max( dot( sN, sV ), 0.0 ), 3.2 );
          vec3 sssTint = uSubsurfaceColor * uSunTint;
          reflectedLight.directDiffuse += sssTint * ( terminatorBand * 0.24 + backScatter * 0.19 ) * uSubsurfaceStrength;
          reflectedLight.indirectSpecular += sssTint * skinFresnel * 0.12 * uSubsurfaceStrength;
        }`
      );
  };
}

/**
 * High-Fidelity Rigged 31-Bone Realistic Adult Human Male Builder.
 * Replaces all primitive/cartoon shapes with anatomically proportioned continuous SkinnedMeshes:
 * - 48x22 continuous sculpted face, jaw, cheekbones, nasal bridge, vermilion lips, orbital sockets & muscular neck
 * - 1024x1024 UV-aligned anatomical face PBR texture (pores, brows, eye-socket AO, lips, light male stubble)
 * - Recessed 3D corneal eyes with procedural radial-fiber hazel iris & sculpted anatomical ears
 * - Sleek layered flat-card adult male hairstyle (no sausage tubes or cartoon hats hiding the face)
 * - Open-front modern adventure jacket over a visible heather-cotton Henley shirt with lapels, zipper & chest pockets
 * - Spring-mass dynamic cloth coat-tails (JacketClothSim) reacting to running, jumping, sliding & turning
 * - Muscular bare forearms, contoured palms, and 10 individually bone-weighted tapered fingers
 * - Tailored cargo pants with articulated knee folds, leather utility belt & modern trail/hiking shoes flush on y = 0
 */
export class RealisticHumanBuilder {
  private readonly textures: HumanTextureBundle;
  private readonly maxAnisotropy: number;

  constructor(maxAnisotropy = 4) {
    this.maxAnisotropy = Math.max(1, maxAnisotropy);
    this.textures = this.generatePbrTextures();
  }

  public build(
    charId: CharacterId,
    skinId: string,
    materials: MaterialLibrary
  ): PlayerRig {
    const charDef = getCharacterById(charId);
    const skin: CharacterSkin =
      charDef.skins.find((s) => s.id === skinId) || charDef.skins[0];

    const root = new THREE.Group();
    root.name = 'PlayerCharacterRoot';
    const metal = skin.metalness ?? 0.05;

    // Explicit hierarchical anatomy groups (Head, Torso, Left/Right Arms, Left/Right Legs)
    const anatomyRoot = new THREE.Group();
    anatomyRoot.name = 'AnatomyMeshes';
    root.add(anatomyRoot);

    const anatomyGroups: HumanAnatomyGroups = {
      head: new THREE.Group(),
      torso: new THREE.Group(),
      leftArm: new THREE.Group(),
      rightArm: new THREE.Group(),
      leftLeg: new THREE.Group(),
      rightLeg: new THREE.Group(),
    };
    anatomyGroups.head.name = 'HeadGroup';
    anatomyGroups.torso.name = 'TorsoGroup';
    anatomyGroups.leftArm.name = 'LeftArmGroup';
    anatomyGroups.rightArm.name = 'RightArmGroup';
    anatomyGroups.leftLeg.name = 'LeftLegGroup';
    anatomyGroups.rightLeg.name = 'RightLegGroup';
    anatomyRoot.add(
      anatomyGroups.head,
      anatomyGroups.torso,
      anatomyGroups.leftArm,
      anatomyGroups.rightArm,
      anatomyGroups.leftLeg,
      anatomyGroups.rightLeg
    );

    // =================== 1. 31-BONE STANDARD HUMANOID SKELETON (1.83m ADULT MALE) ===================
    const bones: THREE.Bone[] = [];
    const boneMap: Record<string, THREE.Bone> = {};
    const makeBone = (name: string, parent: THREE.Object3D, x: number, y: number, z: number): THREE.Bone => {
      const bone = new THREE.Bone();
      bone.name = name;
      bone.position.set(x, y, z);
      parent.add(bone);
      bones.push(bone);
      boneMap[name] = bone;
      return bone;
    };

    const hips = makeBone('Hips', root, 0, 0.96, 0);
    const spine = makeBone('Spine', hips, 0, 0.12, 0);
    const chest = makeBone('Chest', spine, 0, 0.24, 0);
    const neck = makeBone('Neck', chest, 0, 0.22, 0);
    const head = makeBone('Head', neck, 0, 0.09, 0);

    const buildArmBones = (side: 'Left' | 'Right', dir: -1 | 1) => {
      const sh = makeBone(`${side}Shoulder`, chest, dir * 0.072, 0.16, 0);
      const ua = makeBone(`${side}UpperArm`, sh, dir * 0.148, -0.01, 0);
      const la = makeBone(`${side}LowerArm`, ua, 0, -0.295, 0);
      const hand = makeBone(`${side}Hand`, la, 0, -0.26, 0);
      makeBone(`${side}Thumb`, hand, -dir * 0.018, -0.025, -0.032);
      makeBone(`${side}Index`, hand, -dir * 0.004, -0.075, -0.024);
      makeBone(`${side}Middle`, hand, -dir * 0.004, -0.078, -0.007);
      makeBone(`${side}Ring`, hand, -dir * 0.004, -0.076, 0.01);
      makeBone(`${side}Pinky`, hand, -dir * 0.004, -0.07, 0.026);
      return { sh, ua, la, hand };
    };

    const lArmBones = buildArmBones('Left', -1);
    buildArmBones('Right', 1);

    const buildLegBones = (side: 'Left' | 'Right', dir: -1 | 1) => {
      const ul = makeBone(`${side}UpperLeg`, hips, dir * 0.098, -0.03, 0);
      const ll = makeBone(`${side}LowerLeg`, ul, 0, -0.44, 0);
      const foot = makeBone(`${side}Foot`, ll, 0, -0.39, 0);
      const toe = makeBone(`${side}Toe`, foot, 0, -0.065, -0.115);
      return { ul, ll, foot, toe };
    };

    const lLegBones = buildLegBones('Left', -1);
    const rLegBones = buildLegBones('Right', 1);

    root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);

    // =================== 2. HIGH-FIDELITY PBR MATERIALS & CUSTOM SKIN SSS SHADER ===================
    const skinBaseColor = new THREE.Color(skin.skinTone);
    const skinSssColor = skinBaseColor.clone().lerp(new THREE.Color(0xc93b28), 0.52);
    const skinUniforms: SkinShaderUniforms = {
      uSunDir: { value: new THREE.Vector3(18, 28, 22).normalize() },
      uSunTint: { value: new THREE.Color(0xffe4b0) },
      uSubsurfaceColor: { value: skinSssColor },
      uSubsurfaceStrength: { value: 0.92 },
    };

    // Dedicated UV-aligned 1024x1024 Face Material with custom SSS shader
    const faceMat = new THREE.MeshPhysicalMaterial({
      color: skin.skinTone,
      map: this.textures.faceAlbedo,
      normalMap: this.textures.faceNormal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: this.textures.faceRoughness,
      roughness: 0.56,
      metalness: 0.0,
      sheen: 0.34,
      sheenRoughness: 0.62,
      sheenColor: new THREE.Color(0xffd0b4),
      clearcoat: 0.07,
      clearcoatRoughness: 0.54,
    });
    applySkinSubsurfaceShader(faceMat, skinUniforms, 'legends_human_sss_face_v2');

    // Body Skin Material (ears, forearms, wrists, hands, fingers) with matching SSS shader
    const skinMat = new THREE.MeshPhysicalMaterial({
      color: skin.skinTone,
      map: this.textures.skinAlbedo,
      normalMap: this.textures.skinNormal,
      normalScale: new THREE.Vector2(0.36, 0.36),
      roughnessMap: this.textures.skinRoughness,
      roughness: 0.58,
      metalness: 0.0,
      sheen: 0.34,
      sheenRoughness: 0.62,
      sheenColor: new THREE.Color(0xffcfb2),
      clearcoat: 0.07,
      clearcoatRoughness: 0.54,
    });
    applySkinSubsurfaceShader(skinMat, skinUniforms, 'legends_human_sss_body_v2');

    const jacketMat = new THREE.MeshPhysicalMaterial({
      color: skin.jacketColor,
      map: this.textures.fabricAlbedo,
      normalMap: this.textures.fabricNormal,
      normalScale: new THREE.Vector2(0.88, 0.88),
      roughnessMap: this.textures.fabricRoughness,
      roughness: Math.max(0.38, 0.88 - metal * 0.44),
      metalness: metal,
      sheen: metal > 0.3 ? 0.12 : 0.45,
      sheenRoughness: 0.78,
    });

    const shirtMat = new THREE.MeshStandardMaterial({
      color: 0xd5ccba,
      map: this.textures.shirtAlbedo,
      normalMap: this.textures.shirtNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.92,
      metalness: 0.0,
    });

    const pantsMat = new THREE.MeshStandardMaterial({
      color: skin.pantsColor,
      map: this.textures.twillAlbedo,
      normalMap: this.textures.twillNormal,
      normalScale: new THREE.Vector2(0.76, 0.76),
      roughnessMap: this.textures.twillRoughness,
      roughness: 0.88,
      metalness: 0.02,
    });

    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x3b2517,
      map: this.textures.leatherAlbedo,
      normalMap: this.textures.leatherNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: this.textures.leatherRoughness,
      roughness: 0.55,
      metalness: 0.08,
    });

    const shoeUpperMat = new THREE.MeshStandardMaterial({
      color: 0x2c1f16,
      map: this.textures.leatherAlbedo,
      normalMap: this.textures.leatherNormal,
      normalScale: new THREE.Vector2(0.82, 0.82),
      roughnessMap: this.textures.leatherRoughness,
      roughness: 0.64,
      metalness: 0.05,
    });

    const shoeMidsoleMat = new THREE.MeshStandardMaterial({
      color: 0x45413c,
      roughness: 0.86,
      metalness: 0.02,
    });

    const soleMat = new THREE.MeshStandardMaterial({
      color: 0x161617,
      roughness: 0.95,
      metalness: 0.02,
    });

    const packMat = new THREE.MeshStandardMaterial({
      color: skin.packColor,
      map: this.textures.fabricAlbedo,
      normalMap: this.textures.fabricNormal,
      normalScale: new THREE.Vector2(0.92, 0.92),
      roughnessMap: this.textures.fabricRoughness,
      roughness: 0.86,
      metalness: 0.04,
    });

    const accentMat = new THREE.MeshPhysicalMaterial({
      color: skin.accentColor,
      roughness: 0.26,
      metalness: 0.86,
      anisotropy: 0.65,
    });

    const hairMat = new THREE.MeshPhysicalMaterial({
      color: skin.hairColor,
      map: this.textures.hairAlbedo,
      normalMap: this.textures.hairNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: this.textures.hairRoughness,
      roughness: 0.48,
      metalness: 0.06,
      sheen: 0.54,
      sheenRoughness: 0.44,
      sheenColor: new THREE.Color(skin.hairColor).lerp(new THREE.Color(0xffffff), 0.26),
      side: THREE.DoubleSide,
    });

    const addSkinned = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      targetGroup: THREE.Group,
      meshName: string
    ): THREE.SkinnedMesh => {
      const mesh = new THREE.SkinnedMesh(geo, mat);
      mesh.name = meshName;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.bind(skeleton);
      targetGroup.add(mesh);
      return mesh;
    };

    // =================== 3. HIGH-RES 48x20 CONTINUOUS SCULPTED ADULT MALE HEAD & NECK ===================
    // Exact UV alignment with 1024x1024 faceAlbedo/faceNormal/faceRoughness:
    // theta = 3*PI/2 (u=0.75) is FRONT (-Z); theta = PI/2 (u=0.25) is BACK (+Z)
    const headRings: LoftRing[] = [
      // Lower clavicular neck base nestled inside Henley shirt collar
      {
        cx: 0, cy: 1.49, cz: 0.006, rx: 0.068, rz: 0.064, v: 0.0,
        bones: [B.Chest, B.Neck, 0, 0], weights: [0.68, 0.32, 0, 0],
        sculpt: (t) => {
          // Sternocleidomastoid neck tendon ridges + suprasternal notch in front
          const scmL = Math.exp(-Math.pow(t - (Math.PI * 1.5 - 0.52), 2) / 0.06) * 0.004;
          const scmR = Math.exp(-Math.pow(t - (Math.PI * 1.5 + 0.52), 2) / 0.06) * 0.004;
          const notch = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.03) * -0.005;
          return { drz: scmL + scmR + notch };
        },
      },
      // Mid neck with subtle laryngeal prominence (Adam's apple)
      {
        cx: 0, cy: 1.54, cz: 0.005, rx: 0.056, rz: 0.057, v: 0.14,
        bones: [B.Neck, B.Chest, 0, 0], weights: [0.85, 0.15, 0, 0],
        sculpt: (t) => {
          const adamsApple = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.025) * 0.005;
          return { drz: adamsApple };
        },
      },
      // Upper neck transitioning into sub-mentum & occiput
      { cx: 0, cy: 1.585, cz: 0.005, rx: 0.054, rz: 0.058, v: 0.27, bones: [B.Neck, B.Head, 0, 0], weights: [0.58, 0.42, 0, 0] },
      // Sub-chin / under-jaw plane
      {
        cx: 0, cy: 1.608, cz: -0.008, rx: 0.058, rz: 0.068, v: 0.34,
        bones: [B.Head, B.Neck, 0, 0], weights: [0.86, 0.14, 0, 0],
        sculpt: (t) => {
          const front = Math.max(0, -Math.sin(t));
          return { drz: Math.pow(front, 3) * 0.017 };
        },
      },
      // Strong masculine chin & lower mandible
      {
        cx: 0, cy: 1.628, cz: -0.006, rx: 0.072, rz: 0.084, v: 0.41,
        bones: [B.Head, 0, 0, 0], weights: [1, 0, 0, 0],
        sculpt: (t) => {
          const front = Math.max(0, -Math.sin(t));
          const chin = Math.pow(front, 6) * 0.015;
          const chinCleft = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.005) * -0.002;
          // Squared gonial jaw angles at +-60 deg from front
          const jawL = Math.exp(-Math.pow(t - (Math.PI * 1.5 - 1.05), 2) / 0.12) * 0.008;
          const jawR = Math.exp(-Math.pow(t - (Math.PI * 1.5 + 1.05), 2) / 0.12) * 0.008;
          return { drx: jawL + jawR, drz: chin + chinCleft };
        },
      },
      // Lower vermilion lip & mentolabial fold
      {
        cx: 0, cy: 1.648, cz: -0.004, rx: 0.078, rz: 0.091, v: 0.48,
        bones: [B.Head, 0, 0, 0], weights: [1, 0, 0, 0],
        sculpt: (t) => {
          const lipLobe = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.045) * 0.011;
          const buccalL = Math.exp(-Math.pow(t - (Math.PI * 1.5 - 0.68), 2) / 0.08) * -0.004;
          const buccalR = Math.exp(-Math.pow(t - (Math.PI * 1.5 + 0.68), 2) / 0.08) * -0.004;
          return { drx: buccalL + buccalR, drz: lipLobe };
        },
      },
      // Mouth parting crease
      {
        cx: 0, cy: 1.658, cz: -0.003, rx: 0.081, rz: 0.093, v: 0.515,
        bones: [B.Head, 0, 0, 0], weights: [1, 0, 0, 0],
        sculpt: (t) => {
          const seam = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.045) * 0.005;
          return { drz: seam };
        },
      },
      // Upper lip & philtrum ridge
      {
        cx: 0, cy: 1.668, cz: -0.002, rx: 0.082, rz: 0.095, v: 0.55,
        bones: [B.Head, 0, 0, 0], weights: [1, 0, 0, 0],
        sculpt: (t) => {
          const upperLip = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.04) * 0.011;
          return { drz: upperLip };
        },
      },
      // Sub-nasal septum & nostril alae base
      {
        cx: 0, cy: 1.682, cz: -0.001, rx: 0.084, rz: 0.097, v: 0.595,
        bones: [B.Head, 0, 0, 0], weights: [1, 0, 0, 0],
        sculpt: (t) => {
          const noseBase = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.018) * 0.015;
          const alaeL = Math.exp(-Math.pow(t - (Math.PI * 1.5 - 0.14), 2) / 0.006) * 0.005;
          const alaeR = Math.exp(-Math.pow(t - (Math.PI * 1.5 + 0.14), 2) / 0.006) * 0.005;
          return { drz: noseBase + alaeL + alaeR };
        },
      },
      // Sculpted nasal tip & prominent zygomatic cheekbones
      {
        cx: 0, cy: 1.694, cz: 0.0, rx: 0.086, rz: 0.099, v: 0.635,
        bones: [B.Head, 0, 0, 0], weights: [1, 0, 0, 0],
        sculpt: (t) => {
          const noseTip = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.012) * 0.025;
          const cheekL = Math.exp(-Math.pow(t - (Math.PI * 1.5 - 0.72), 2) / 0.1) * 0.007;
          const cheekR = Math.exp(-Math.pow(t - (Math.PI * 1.5 + 0.72), 2) / 0.1) * 0.007;
          return { drx: cheekL + cheekR, drz: noseTip };
        },
      },
      // Mid nasal bridge & lower orbital rim
      {
        cx: 0, cy: 1.709, cz: 0.002, rx: 0.087, rz: 0.102, v: 0.68,
        bones: [B.Head, 0, 0, 0], weights: [1, 0, 0, 0],
        sculpt: (t) => {
          const bridge = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.009) * 0.018;
          const underEyeL = Math.exp(-Math.pow(t - (Math.PI * 1.5 - 0.34), 2) / 0.024) * -0.009;
          const underEyeR = Math.exp(-Math.pow(t - (Math.PI * 1.5 + 0.34), 2) / 0.024) * -0.009;
          return { drz: bridge + underEyeL + underEyeR };
        },
      },
      // Deeply recessed eye orbits + crisp nasal root (nasion)
      {
        cx: 0, cy: 1.721, cz: 0.004, rx: 0.086, rz: 0.103, v: 0.72,
        bones: [B.Head, 0, 0, 0], weights: [1, 0, 0, 0],
        sculpt: (t) => {
          const nasion = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.008) * 0.013;
          const orbitL = Math.exp(-Math.pow(t - (Math.PI * 1.5 - 0.34), 2) / 0.026) * -0.017;
          const orbitR = Math.exp(-Math.pow(t - (Math.PI * 1.5 + 0.34), 2) / 0.026) * -0.017;
          return { drz: nasion + orbitL + orbitR };
        },
      },
      // Strong masculine supraorbital brow ridge & temple hollows
      {
        cx: 0, cy: 1.739, cz: 0.005, rx: 0.088, rz: 0.106, v: 0.775,
        bones: [B.Head, 0, 0, 0], weights: [1, 0, 0, 0],
        sculpt: (t) => {
          const browL = Math.exp(-Math.pow(t - (Math.PI * 1.5 - 0.3), 2) / 0.06) * 0.009;
          const browR = Math.exp(-Math.pow(t - (Math.PI * 1.5 + 0.3), 2) / 0.06) * 0.009;
          const templeL = Math.exp(-Math.pow(t - (Math.PI * 1.5 - 0.95), 2) / 0.08) * -0.004;
          const templeR = Math.exp(-Math.pow(t - (Math.PI * 1.5 + 0.95), 2) / 0.08) * -0.004;
          return { drx: templeL + templeR, drz: browL + browR };
        },
      },
      // Forehead & parietal cranium
      { cx: 0, cy: 1.766, cz: 0.006, rx: 0.086, rz: 0.106, v: 0.85, bones: [B.Head, 0, 0, 0], weights: [1, 0, 0, 0] },
      { cx: 0, cy: 1.796, cz: 0.007, rx: 0.075, rz: 0.094, v: 0.92, bones: [B.Head, 0, 0, 0], weights: [1, 0, 0, 0] },
      { cx: 0, cy: 1.819, cz: 0.006, rx: 0.044, rz: 0.056, v: 0.97, bones: [B.Head, 0, 0, 0], weights: [1, 0, 0, 0] },
      { cx: 0, cy: 1.829, cz: 0.006, rx: 0.002, rz: 0.002, v: 1.0, bones: [B.Head, 0, 0, 0], weights: [1, 0, 0, 0] },
    ];
    addSkinned(
      buildLoftedSkinnedGeometry(headRings, 48, false, true),
      faceMat,
      anatomyGroups.head,
      'HeadAndNeckSkinnedMesh'
    );

    // Realistic Recessed 3D Corneal Eyes (textured fibrous iris + wet clearcoat cornea + natural eyelids)
    const eyeScleraMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f0e8,
      roughness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const eyeIrisMat = new THREE.MeshPhysicalMaterial({
      map: this.textures.irisAlbedo,
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });
    const earConchaMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(skin.skinTone).multiplyScalar(0.74),
      roughness: 0.68,
    });

    for (const side of [-1, 1]) {
      // Recessed eye nested tightly inside sculpted orbital socket (Head bone is at world y = 1.63)
      const eyeSocket = new THREE.Group();
      eyeSocket.position.set(side * 0.0305, 1.721 - 1.63, -0.0875);
      head.add(eyeSocket);

      const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.0112, 18, 14), eyeScleraMat);
      eyeSocket.add(eyeball);

      // Curved corneal iris dome (sits flush on front of eyeball with glossy glint)
      const irisDome = new THREE.Mesh(new THREE.CircleGeometry(0.0056, 20), eyeIrisMat);
      irisDome.position.set(0, 0, -0.0111);
      irisDome.rotation.y = Math.PI;
      eyeSocket.add(irisDome);

      // Sculpted upper & lower eyelid folds framing the eye cleanly (relaxed realistic aperture)
      const upperLid = new THREE.Mesh(
        new THREE.TorusGeometry(0.0116, 0.0024, 8, 16, Math.PI),
        skinMat
      );
      upperLid.position.set(0, 0.0018, -0.0015);
      upperLid.rotation.x = 0.34;
      eyeSocket.add(upperLid);

      const lowerLid = new THREE.Mesh(
        new THREE.TorusGeometry(0.0114, 0.0017, 6, 14, Math.PI),
        skinMat
      );
      lowerLid.position.set(0, -0.0022, -0.0018);
      lowerLid.rotation.z = Math.PI;
      lowerLid.rotation.x = -0.22;
      eyeSocket.add(lowerLid);

      // Sculpted Anatomical Ear (contoured outer helix + recessed concha shadow + earlobe)
      const earGroup = new THREE.Group();
      earGroup.position.set(side * 0.083, 1.706 - 1.63, 0.012);
      earGroup.rotation.y = side * 0.24;
      head.add(earGroup);

      const earShape = new THREE.Shape();
      earShape.moveTo(0, -0.024);
      earShape.bezierCurveTo(0.006, -0.028, 0.016, -0.022, 0.017, -0.008);
      earShape.bezierCurveTo(0.02, 0.008, 0.018, 0.026, 0.005, 0.028);
      earShape.bezierCurveTo(-0.005, 0.028, -0.008, 0.016, -0.006, 0.0);
      earShape.bezierCurveTo(-0.006, -0.014, -0.004, -0.022, 0, -0.024);

      const earGeo = new THREE.ExtrudeGeometry(earShape, {
        depth: 0.0055,
        bevelEnabled: true,
        bevelSegments: 3,
        bevelSize: 0.0026,
        bevelThickness: 0.0026,
      });
      earGeo.rotateY(side === 1 ? -Math.PI * 0.5 : Math.PI * 0.5);
      const earMesh = new THREE.Mesh(earGeo, skinMat);
      earMesh.castShadow = true;
      earGroup.add(earMesh);

      const concha = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 10, 8), earConchaMat);
      concha.scale.set(0.35, 1.35, 0.85);
      concha.position.set(side * 0.0035, 0.001, 0.004);
      earGroup.add(concha);
    }

    // =================== 3b. REALISTIC MODERN LAYERED MALE HAIRSTYLE (FLAT RIBBON HAIR CARDS) ===================
    // Sleek close-fitting cranial hair volume + 30 tapered flat curved ribbon locks
    const hairBase = new THREE.Mesh(
      new THREE.SphereGeometry(0.091, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairBase.position.set(0, 1.738 - 1.63, 0.009);
    hairBase.scale.set(0.99, 1.07, 1.19);
    hairBase.castShadow = true;
    head.add(hairBase);

    // Back & temple layered tapered ribbon hair cards hugging the skull naturally
    for (let i = 0; i < 20; i++) {
      const frac = i / 19;
      const angle = -1.42 + frac * 2.84; // Wraps temples -> occiput -> opposite temple
      const isBack = Math.cos(angle); // 1 at back, ~0.15 at temples
      const dropY = 1.635 + (1 - Math.max(0, isBack)) * 0.048;
      const waveOff = Math.sin(i * 1.9) * 0.006;

      const cardCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.sin(angle) * 0.032, 1.832 - 1.63, Math.cos(angle) * 0.036 + 0.006),
        new THREE.Vector3(Math.sin(angle) * 0.084 + waveOff, 1.788 - 1.63, Math.cos(angle) * 0.106 + 0.009),
        new THREE.Vector3(Math.sin(angle) * 0.089 - waveOff * 0.5, 1.716 - 1.63, Math.cos(angle) * 0.112 + 0.01),
        new THREE.Vector3(Math.sin(angle) * 0.072, dropY - 1.63, Math.cos(angle) * 0.094 + 0.01),
      ]);
      const cardMesh = new THREE.Mesh(
        buildHairCardGeometry(cardCurve, 10, 0.028, 0.009, 0.0045),
        hairMat
      );
      cardMesh.castShadow = true;
      head.add(cardMesh);
    }

    // Modern side-parted textured crown & front sweep hair cards (authentic male adventurer styling)
    for (let i = 0; i < 10; i++) {
      const t = (i / 9) * 2 - 1; // -1 left to +1 right
      const sweepDir = 0.022;
      const frontCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(t * 0.042 - 0.014, 1.834 - 1.63, 0.018),
        new THREE.Vector3(t * 0.068 + sweepDir * 0.4, 1.825 - 1.63, -0.044),
        new THREE.Vector3(t * 0.074 + sweepDir, 1.792 - 1.63, -0.094),
        new THREE.Vector3(t * 0.078 + sweepDir * 1.35, 1.762 - 1.63, -0.102),
      ]);
      const frontCard = new THREE.Mesh(
        buildHairCardGeometry(frontCurve, 8, 0.024, 0.007, 0.005),
        hairMat
      );
      frontCard.castShadow = true;
      head.add(frontCard);
    }

    // Optional headgear for unlockable alt characters (default 'explorer' showcases full realistic head & hair)
    let headgearTail: THREE.Group | undefined;
    if (charDef.headgear === 'hood' || charDef.headgear === 'cowl') {
      const hoodShell = new THREE.Mesh(
        new THREE.SphereGeometry(0.118, 24, 18, -Math.PI * 0.16, Math.PI * 1.32, 0, Math.PI * 0.76),
        jacketMat
      );
      hoodShell.position.set(0, 1.738 - 1.63, 0.014);
      hoodShell.scale.set(1.0, 1.08, 1.17);
      hoodShell.castShadow = true;
      head.add(hoodShell);
    } else if (charDef.headgear === 'helm') {
      const helm = new THREE.Mesh(
        new THREE.SphereGeometry(0.106, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
        accentMat
      );
      helm.position.set(0, 1.754 - 1.63, 0.004);
      helm.scale.set(0.98, 1.04, 1.15);
      helm.castShadow = true;
      head.add(helm);
    } else if (charDef.headgear === 'scarf') {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.022, 12, 26), accentMat);
      wrap.rotation.x = Math.PI / 2;
      wrap.scale.set(0.97, 1.15, 1);
      wrap.position.set(0, 1.785 - 1.63, 0.004);
      head.add(wrap);

      headgearTail = new THREE.Group();
      headgearTail.position.set(0.055, 1.71 - 1.63, 0.11);
      head.add(headgearTail);
      const tailGeo = new THREE.CylinderGeometry(0.024, 0.016, 0.22, 10);
      tailGeo.scale(1.2, 1, 0.3);
      const tail = new THREE.Mesh(tailGeo, accentMat);
      tail.position.y = -0.11;
      tail.castShadow = true;
      headgearTail.add(tail);
    } else if (charDef.headgear === 'crown') {
      const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.099, 0.01, 10, 28), accentMat);
      circlet.rotation.x = Math.PI / 2;
      circlet.scale.set(0.97, 1.15, 1);
      circlet.position.set(0, 1.785 - 1.63, 0.004);
      head.add(circlet);
    }

    // =================== 4. LAYERED MODERN ADVENTURE JACKET OVER REALISTIC HENLEY SHIRT ===================
    // 4a. Sculpted inner heather-cotton Henley shirt across upper chest & collar (visible in open jacket front)
    const shirtRings: LoftRing[] = [
      { cx: 0, cy: 1.02, cz: 0.0, rx: 0.148, rz: 0.112, v: 0.0, bones: [B.Spine, B.Hips, 0, 0], weights: [0.65, 0.35, 0, 0] },
      { cx: 0, cy: 1.24, cz: -0.004, rx: 0.172, rz: 0.126, v: 0.45, bones: [B.Chest, B.Spine, 0, 0], weights: [0.7, 0.3, 0, 0] },
      { cx: 0, cy: 1.40, cz: -0.006, rx: 0.194, rz: 0.124, v: 0.8, bones: [B.Chest, 0, 0, 0], weights: [1, 0, 0, 0] },
      { cx: 0, cy: 1.495, cz: 0.002, rx: 0.118, rz: 0.086, v: 0.96, bones: [B.Chest, B.Neck, 0, 0], weights: [0.68, 0.32, 0, 0] },
      { cx: 0, cy: 1.515, cz: 0.004, rx: 0.072, rz: 0.068, v: 1.0, bones: [B.Chest, B.Neck, 0, 0], weights: [0.45, 0.55, 0, 0] },
    ];
    addSkinned(
      buildLoftedSkinnedGeometry(shirtRings, 28, false, false),
      shirtMat,
      anatomyGroups.torso,
      'HenleyShirtSkinnedMesh'
    );

    // 4b. Sculpted Open-Front Modern Field Jacket Torso with sculpted V-opening & fabric folds
    const torsoRings: LoftRing[] = [
      // Lower jacket waist hem with subtle woven creases
      {
        cx: 0, cy: 0.908, cz: 0.003, rx: 0.172, rz: 0.129, v: 0.0,
        bones: [B.Hips, B.Spine, 0, 0], weights: [0.85, 0.15, 0, 0],
        sculpt: (t) => {
          const frontZipDip = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.025) * -0.012;
          return { drx: Math.sin(t * 7) * 0.004, drz: frontZipDip + Math.cos(t * 5) * 0.005 };
        },
      },
      // Belt waist cinch with natural fabric bunching
      {
        cx: 0, cy: 0.988, cz: 0.003, rx: 0.156, rz: 0.116, v: 0.15,
        bones: [B.Hips, B.Spine, 0, 0], weights: [0.58, 0.42, 0, 0],
        sculpt: (t) => {
          const frontZipDip = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.03) * -0.01;
          return { drx: Math.sin(t * 9) * 0.0035, drz: frontZipDip + Math.sin(t * 6) * 0.004 };
        },
      },
      // Athletic lumbar V-taper
      {
        cx: 0, cy: 1.075, cz: 0.004, rx: 0.16, rz: 0.119, v: 0.3,
        bones: [B.Spine, B.Hips, B.Chest, 0], weights: [0.65, 0.2, 0.15, 0],
        sculpt: (t) => {
          const backSpine = Math.exp(-Math.pow(t - Math.PI * 0.5, 2) / 0.08) * -0.009;
          const frontOpen = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.04) * -0.011;
          return { drz: backSpine + frontOpen + Math.sin(t * 8) * 0.003 };
        },
      },
      // Mid ribcage & oblique folds
      {
        cx: 0, cy: 1.185, cz: 0.004, rx: 0.178, rz: 0.13, v: 0.48,
        bones: [B.Spine, B.Chest, 0, 0], weights: [0.45, 0.55, 0, 0],
        sculpt: (t) => {
          const backSpine = Math.exp(-Math.pow(t - Math.PI * 0.5, 2) / 0.09) * -0.008;
          const frontOpen = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.06) * -0.015;
          return { drz: backSpine + frontOpen + Math.cos(t * 7) * 0.0035 };
        },
      },
      // Lower chest / broad latissimus flare + sculpted open front lapels revealing Henley shirt
      {
        cx: 0, cy: 1.305, cz: 0.003, rx: 0.202, rz: 0.138, v: 0.66,
        bones: [B.Chest, B.Spine, 0, 0], weights: [0.82, 0.18, 0, 0],
        sculpt: (t) => {
          const pecL = Math.exp(-Math.pow(t - (Math.PI * 1.5 - 0.48), 2) / 0.12) * 0.014;
          const pecR = Math.exp(-Math.pow(t - (Math.PI * 1.5 + 0.48), 2) / 0.12) * 0.014;
          const vOpen = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.07) * -0.022;
          const scapL = Math.exp(-Math.pow(t - (Math.PI * 0.5 - 0.45), 2) / 0.16) * 0.009;
          const scapR = Math.exp(-Math.pow(t - (Math.PI * 0.5 + 0.45), 2) / 0.16) * 0.009;
          return { drz: pecL + pecR + vOpen + scapL + scapR };
        },
      },
      // Broad adult male shoulders & open jacket collar V-zone
      {
        cx: 0, cy: 1.425, cz: 0.001, rx: 0.218, rz: 0.13, v: 0.83,
        bones: [B.Chest, 0, 0, 0], weights: [1, 0, 0, 0],
        sculpt: (t) => {
          const shoulderBlend = Math.pow(Math.abs(Math.cos(t)), 2) * 0.008;
          const vOpen = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.1) * -0.024;
          return { drx: shoulderBlend, drz: vOpen };
        },
      },
      // Trapezius slope into tailored stand collar
      {
        cx: 0, cy: 1.498, cz: 0.005, rx: 0.148, rz: 0.095, v: 0.94,
        bones: [B.Chest, B.Neck, 0, 0], weights: [0.75, 0.25, 0, 0],
        sculpt: (t) => {
          const vOpen = Math.exp(-Math.pow(t - Math.PI * 1.5, 2) / 0.14) * -0.02;
          return { drz: vOpen };
        },
      },
      { cx: 0, cy: 1.532, cz: 0.008, rx: 0.084, rz: 0.072, v: 1.0, bones: [B.Chest, B.Neck, 0, 0], weights: [0.45, 0.55, 0, 0] },
    ];
    addSkinned(
      buildLoftedSkinnedGeometry(torsoRings, 36, true, true),
      jacketMat,
      anatomyGroups.torso,
      'FieldJacketTorsoSkinnedMesh'
    );

    // Tailored open-front jacket stand collar + beveled front lapels + zipper track & Henley placket buttons
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.084, 0.02, 12, 28, Math.PI * 1.56),
      jacketMat
    );
    collar.rotation.x = Math.PI / 2;
    collar.rotation.z = -Math.PI * 0.28;
    collar.position.set(0, 1.534 - 1.32, 0.011);
    collar.castShadow = true;
    chest.add(collar);

    // Left & right tailored open-front jacket lapels & metallic zipper edge
    for (const side of [-1, 1]) {
      const lapelCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.068, 0.202, -0.078),
        new THREE.Vector3(side * 0.044, 0.1, -0.128),
        new THREE.Vector3(side * 0.022, -0.02, -0.132),
        new THREE.Vector3(side * 0.018, -0.18, -0.118),
      ]);
      const lapel = new THREE.Mesh(new THREE.TubeGeometry(lapelCurve, 14, 0.011, 8, false), jacketMat);
      lapel.scale.set(1.3, 1, 0.55);
      lapel.castShadow = true;
      chest.add(lapel);

      // Subtle beveled angled chest pocket flap (curved thin geometry, not a crude box)
      const pocketCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.068, 0.032, -0.134),
        new THREE.Vector3(side * 0.104, 0.028, -0.129),
        new THREE.Vector3(side * 0.138, 0.022, -0.115),
      ]);
      const pocketWelt = new THREE.Mesh(new THREE.TubeGeometry(pocketCurve, 8, 0.008, 6, false), jacketMat);
      pocketWelt.scale.set(1, 1.35, 0.55);
      chest.add(pocketWelt);

      const snap = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.005, 10), accentMat);
      snap.rotation.x = Math.PI / 2;
      snap.position.set(side * 0.104, 0.026, -0.136);
      chest.add(snap);
    }

    // Henley shirt front buttons visible in open jacket V-neck
    for (let i = 0; i < 3; i++) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.004, 10), leatherMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0, 0.145 - i * 0.038, -0.115 - i * 0.004);
      chest.add(btn);
    }

    // Diagonal leather expedition bandolier strap across chest & back
    const bandolierCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.148, 0.168, -0.015),
      new THREE.Vector3(-0.042, 0.042, -0.142),
      new THREE.Vector3(0.09, -0.12, -0.132),
      new THREE.Vector3(0.164, -0.19, -0.01),
    ]);
    const bandolier = new THREE.Mesh(new THREE.TubeGeometry(bandolierCurve, 18, 0.013, 8, false), leatherMat);
    bandolier.scale.set(1.15, 1, 0.52);
    bandolier.castShadow = true;
    chest.add(bandolier);

    // Waist distressed full-grain leather belt + belt loops + brushed metal buckle + contoured hip pouch
    const beltGeo = new THREE.TorusGeometry(0.155, 0.02, 12, 34);
    beltGeo.rotateX(Math.PI / 2);
    beltGeo.scale(1.06, 1.0, 0.77);
    const belt = new THREE.Mesh(beltGeo, leatherMat);
    belt.position.y = 0.99 - 0.96;
    belt.castShadow = true;
    hips.add(belt);

    const buckle = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 8, 16), accentMat);
    buckle.position.set(0, 0.99 - 0.96, -0.125);
    buckle.scale.set(1.25, 0.84, 1);
    hips.add(buckle);

    const pouchShape = new THREE.Shape();
    pouchShape.moveTo(-0.028, -0.04);
    pouchShape.quadraticCurveTo(0, -0.046, 0.028, -0.04);
    pouchShape.lineTo(0.03, 0.036);
    pouchShape.quadraticCurveTo(0, 0.042, -0.03, 0.036);
    pouchShape.closePath();
    const pouchGeo = new THREE.ExtrudeGeometry(pouchShape, {
      depth: 0.026,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.005,
      bevelThickness: 0.005,
    });
    const hipPouch = new THREE.Mesh(pouchGeo, leatherMat);
    hipPouch.position.set(0.162, 0.015, -0.032);
    hipPouch.rotation.y = Math.PI * 0.5 + 0.18;
    hipPouch.castShadow = true;
    hips.add(hipPouch);

    // Spring-mass dynamic cloth coat-tails pinned seamlessly under the waist belt
    const jacketCloth = new JacketClothSim(jacketMat);
    hips.add(jacketCloth.mesh);

    // =================== 5. ANATOMICAL ARMS, ROLLED JACKET SLEEVES, FOREARMS & 5-FINGERED HANDS ===================
    const buildSkinnedArm = (dir: -1 | 1) => {
      const shB = dir === -1 ? B.LeftShoulder : B.RightShoulder;
      const uaB = dir === -1 ? B.LeftUpperArm : B.RightUpperArm;
      const laB = dir === -1 ? B.LeftLowerArm : B.RightLowerArm;
      const hB = dir === -1 ? B.LeftHand : B.RightHand;
      const fBones =
        dir === -1
          ? [B.LeftIndex, B.LeftMiddle, B.LeftRing, B.LeftPinky]
          : [B.RightIndex, B.RightMiddle, B.RightRing, B.RightPinky];
      const thB = dir === -1 ? B.LeftThumb : B.RightThumb;
      const ax = dir * 0.22;
      const armGroup = dir === -1 ? anatomyGroups.leftArm : anatomyGroups.rightArm;
      const sideLabel = dir === -1 ? 'Left' : 'Right';

      // Tailored Rolled-Sleeve Upper Arm SkinnedMesh with realistic double-folded cuff & bicep/elbow creases
      const sleeveRings: LoftRing[] = [
        {
          cx: ax, cy: 1.198, cz: 0, rx: 0.048, rz: 0.048, v: 0.0,
          bones: [uaB, laB, 0, 0], weights: [0.76, 0.24, 0, 0],
        },
        // Thickened rolled fabric cuff lip
        {
          cx: ax, cy: 1.216, cz: 0, rx: 0.058, rz: 0.058, v: 0.08,
          bones: [uaB, laB, 0, 0], weights: [0.88, 0.12, 0, 0],
          sculpt: (t) => ({ drx: Math.sin(t * 7) * 0.0025, drz: Math.cos(t * 6) * 0.0025 }),
        },
        { cx: ax, cy: 1.238, cz: 0, rx: 0.055, rz: 0.055, v: 0.16, bones: [uaB, 0, 0, 0], weights: [1, 0, 0, 0] },
        {
          cx: ax, cy: 1.315, cz: 0.002, rx: 0.062, rz: 0.064, v: 0.45,
          bones: [uaB, 0, 0, 0], weights: [1, 0, 0, 0],
          sculpt: (t) => ({ drx: Math.sin(t * 5) * 0.003, drz: Math.sin(t * 4) * 0.004 }),
        },
        { cx: ax, cy: 1.402, cz: 0.002, rx: 0.068, rz: 0.068, v: 0.75, bones: [uaB, shB, 0, 0], weights: [0.75, 0.25, 0, 0] },
        { cx: dir * 0.188, cy: 1.468, cz: 0, rx: 0.068, rz: 0.066, v: 0.92, bones: [shB, uaB, B.Chest, 0], weights: [0.45, 0.35, 0.2, 0] },
        { cx: dir * 0.146, cy: 1.492, cz: 0, rx: 0.045, rz: 0.048, v: 1.0, bones: [B.Chest, shB, 0, 0], weights: [0.7, 0.3, 0, 0] },
      ];
      addSkinned(
        buildLoftedSkinnedGeometry(sleeveRings, 22, true, true),
        jacketMat,
        armGroup,
        `${sideLabel}SleeveSkinnedMesh`
      );

      // Continuous Muscular Bare Forearm + Tapered Wrist + Sculpted Anatomical Palm
      const forearmRings: LoftRing[] = [
        // Knuckle edge of palm (subtle knuckle ridges along dorsal side)
        {
          cx: ax, cy: 0.842, cz: 0.001, rx: 0.015, rz: 0.038, v: 0.0,
          bones: [hB, 0, 0, 0], weights: [1, 0, 0, 0],
          sculpt: (t) => ({ drx: Math.max(0, dir * Math.cos(t)) * 0.0025 }),
        },
        // Mid palm with thenar eminence thumb-muscle pad
        {
          cx: ax, cy: 0.878, cz: -0.002, rx: 0.019, rz: 0.042, v: 0.14,
          bones: [hB, 0, 0, 0], weights: [1, 0, 0, 0],
          sculpt: (t) => {
            const thumbSide = Math.max(0, -Math.sin(t));
            return { drx: thumbSide * 0.006 };
          },
        },
        // Anatomical wrist with subtle ulnar styloid contour
        { cx: ax, cy: 0.916, cz: 0, rx: 0.025, rz: 0.031, v: 0.28, bones: [laB, hB, 0, 0], weights: [0.55, 0.45, 0, 0] },
        { cx: ax, cy: 1.0, cz: 0, rx: 0.033, rz: 0.037, v: 0.52, bones: [laB, 0, 0, 0], weights: [1, 0, 0, 0] },
        // Brachioradialis muscular forearm fullness
        { cx: ax, cy: 1.11, cz: -0.002, rx: 0.045, rz: 0.047, v: 0.78, bones: [laB, uaB, 0, 0], weights: [0.88, 0.12, 0, 0] },
        // Elbow joint smoothly bridging inside sleeve cuff
        { cx: ax, cy: 1.18, cz: 0.002, rx: 0.044, rz: 0.045, v: 0.93, bones: [laB, uaB, 0, 0], weights: [0.48, 0.52, 0, 0] },
        { cx: ax, cy: 1.225, cz: 0, rx: 0.044, rz: 0.044, v: 1.0, bones: [uaB, laB, 0, 0], weights: [0.85, 0.15, 0, 0] },
      ];
      addSkinned(
        buildLoftedSkinnedGeometry(forearmRings, 22, true, true),
        skinMat,
        armGroup,
        `${sideLabel}ForearmAndPalmSkinnedMesh`
      );

      // 4 Individually Modeled Multi-Phalanx Fingers (Index, Middle, Ring, Pinky)
      const fingerSpecs = [
        { name: 'Index', z: -0.024, len: 0.068, r: 0.0072, bone: fBones[0] },
        { name: 'Middle', z: -0.007, len: 0.076, r: 0.0075, bone: fBones[1] },
        { name: 'Ring', z: 0.01, len: 0.07, r: 0.0071, bone: fBones[2] },
        { name: 'Pinky', z: 0.026, len: 0.056, r: 0.0063, bone: fBones[3] },
      ];
      for (const f of fingerSpecs) {
        const yTop = 0.848;
        const fRings: LoftRing[] = [
          { cx: ax, cy: yTop - f.len, cz: f.z, rx: f.r * 0.58, rz: f.r * 0.62, v: 0, bones: [f.bone, 0, 0, 0], weights: [1, 0, 0, 0] },
          { cx: ax, cy: yTop - f.len * 0.68, cz: f.z, rx: f.r * 0.84, rz: f.r * 0.88, v: 0.32, bones: [f.bone, 0, 0, 0], weights: [1, 0, 0, 0] },
          { cx: ax, cy: yTop - f.len * 0.38, cz: f.z, rx: f.r * 0.96, rz: f.r * 0.98, v: 0.62, bones: [f.bone, hB, 0, 0], weights: [0.86, 0.14, 0, 0] },
          { cx: ax, cy: yTop, cz: f.z, rx: f.r * 1.04, rz: f.r * 1.06, v: 1.0, bones: [hB, f.bone, 0, 0], weights: [0.65, 0.35, 0, 0] },
        ];
        addSkinned(
          buildLoftedSkinnedGeometry(fRings, 10, true, true),
          skinMat,
          armGroup,
          `${sideLabel}${f.name}FingerSkinnedMesh`
        );
      }

      // Individually Modeled & Bone-Weighted Opposable Thumb
      const thX = ax - dir * 0.016;
      const thumbRings: LoftRing[] = [
        { cx: thX - dir * 0.012, cy: 0.842, cz: -0.056, rx: 0.0068, rz: 0.007, v: 0, bones: [thB, 0, 0, 0], weights: [1, 0, 0, 0] },
        { cx: thX - dir * 0.006, cy: 0.866, cz: -0.044, rx: 0.009, rz: 0.0092, v: 0.5, bones: [thB, 0, 0, 0], weights: [1, 0, 0, 0] },
        { cx: thX, cy: 0.892, cz: -0.03, rx: 0.0112, rz: 0.0112, v: 1.0, bones: [hB, thB, 0, 0], weights: [0.6, 0.4, 0, 0] },
      ];
      addSkinned(
        buildLoftedSkinnedGeometry(thumbRings, 10, true, true),
        skinMat,
        armGroup,
        `${sideLabel}ThumbSkinnedMesh`
      );
    };

    buildSkinnedArm(-1);
    buildSkinnedArm(1);

    // Modern stainless-steel field wristwatch on leather strap (LeftLowerArm)
    const watchStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.029, 0.028, 18), leatherMat);
    watchStrap.position.set(0, -0.228, 0);
    lArmBones.la.add(watchStrap);
    const watchBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.008, 16), accentMat);
    watchBezel.rotation.z = Math.PI / 2;
    watchBezel.position.set(-0.031, -0.228, 0);
    lArmBones.la.add(watchBezel);

    // =================== 6. ANATOMICAL CARGO PANTS & MODERN TRAIL/HIKING SHOES ===================
    const pelvisRings: LoftRing[] = [
      { cx: 0, cy: 0.84, cz: 0.004, rx: 0.145, rz: 0.104, v: 0.0, bones: [B.Hips, 0, 0, 0], weights: [1, 0, 0, 0] },
      {
        cx: 0, cy: 0.9, cz: 0.008, rx: 0.168, rz: 0.122, v: 0.45,
        bones: [B.Hips, 0, 0, 0], weights: [1, 0, 0, 0],
        sculpt: (t) => {
          const glute = Math.max(0, Math.sin(t)) * Math.pow(Math.abs(Math.sin(t * 2)), 0.6) * 0.014;
          return { drz: glute };
        },
      },
      { cx: 0, cy: 0.985, cz: 0.003, rx: 0.156, rz: 0.115, v: 1.0, bones: [B.Hips, B.Spine, 0, 0], weights: [0.8, 0.2, 0, 0] },
    ];
    addSkinned(
      buildLoftedSkinnedGeometry(pelvisRings, 30, true, true),
      pantsMat,
      anatomyGroups.torso,
      'TrouserPelvisSkinnedMesh'
    );

    const buildSkinnedLegAndShoe = (dir: -1 | 1) => {
      const ulB = dir === -1 ? B.LeftUpperLeg : B.RightUpperLeg;
      const llB = dir === -1 ? B.LeftLowerLeg : B.RightLowerLeg;
      const fB = dir === -1 ? B.LeftFoot : B.RightFoot;
      const tB = dir === -1 ? B.LeftToe : B.RightToe;
      const lx = dir * 0.098;
      const legGroup = dir === -1 ? anatomyGroups.leftLeg : anatomyGroups.rightLeg;
      const sideLabel = dir === -1 ? 'Left' : 'Right';
      const footBone = dir === -1 ? lLegBones.foot : rLegBones.foot;

      // Tailored Cargo Pants Leg with anatomical quad/knee/calf form & stacked ankle creases
      const legRings: LoftRing[] = [
        {
          cx: lx, cy: 0.135, cz: 0.002, rx: 0.056, rz: 0.059, v: 0.0,
          bones: [llB, fB, 0, 0], weights: [0.9, 0.1, 0, 0],
          sculpt: (t) => ({ drx: Math.sin(t * 6) * 0.004, drz: Math.cos(t * 5) * 0.004 }),
        },
        {
          cx: lx, cy: 0.17, cz: 0.003, rx: 0.06, rz: 0.063, v: 0.06,
          bones: [llB, 0, 0, 0], weights: [1, 0, 0, 0],
          sculpt: (t) => ({ drx: Math.cos(t * 7) * 0.003 }),
        },
        { cx: lx, cy: 0.245, cz: 0.004, rx: 0.058, rz: 0.062, v: 0.16, bones: [llB, 0, 0, 0], weights: [1, 0, 0, 0] },
        {
          cx: lx, cy: 0.365, cz: 0.008, rx: 0.067, rz: 0.074, v: 0.34,
          bones: [llB, 0, 0, 0], weights: [1, 0, 0, 0],
          sculpt: (t) => ({ drz: Math.max(0, Math.sin(t)) * 0.008 }),
        },
        {
          cx: lx, cy: 0.49, cz: 0.0, rx: 0.064, rz: 0.069, v: 0.52,
          bones: [ulB, llB, 0, 0], weights: [0.5, 0.5, 0, 0],
          sculpt: (t) => ({ drz: Math.max(0, -Math.sin(t)) * 0.007 + Math.sin(t * 7) * 0.003 }),
        },
        // Sculpted outer thigh cargo bellows pocket + quadriceps front volume
        {
          cx: lx, cy: 0.67, cz: 0.002, rx: 0.084, rz: 0.091, v: 0.74,
          bones: [ulB, 0, 0, 0], weights: [1, 0, 0, 0],
          sculpt: (t) => {
            const outer = Math.max(0, dir * Math.cos(t));
            const quad = Math.max(0, -Math.sin(t)) * 0.006;
            return { drx: Math.pow(outer, 4) * 0.012, drz: quad };
          },
        },
        { cx: lx, cy: 0.84, cz: 0.004, rx: 0.095, rz: 0.1, v: 0.91, bones: [ulB, B.Hips, 0, 0], weights: [0.78, 0.22, 0, 0] },
        { cx: dir * 0.084, cy: 0.94, cz: 0.004, rx: 0.088, rz: 0.095, v: 1.0, bones: [B.Hips, ulB, 0, 0], weights: [0.7, 0.3, 0, 0] },
      ];
      addSkinned(
        buildLoftedSkinnedGeometry(legRings, 26, true, true),
        pantsMat,
        legGroup,
        `${sideLabel}CargoTrouserSkinnedMesh`
      );

      // Multi-Part Modern Trail / Hiking Shoe Upper (tapered toe-box, heel counter, padded collar)
      const shoeUpperRings: LoftRing[] = [
        { cx: lx, cy: 0.036, cz: -0.056, rx: 0.051, rz: 0.126, v: 0.0, bones: [fB, tB, 0, 0], weights: [0.62, 0.38, 0, 0] },
        {
          cx: lx, cy: 0.064, cz: -0.05, rx: 0.05, rz: 0.12, v: 0.38,
          bones: [fB, tB, 0, 0], weights: [0.7, 0.3, 0, 0],
          sculpt: (t) => {
            const toeTip = Math.max(0, -Math.sin(t));
            return { dy: -Math.pow(toeTip, 3) * 0.018 };
          },
        },
        { cx: lx, cy: 0.106, cz: -0.008, rx: 0.049, rz: 0.063, v: 0.74, bones: [fB, llB, 0, 0], weights: [0.72, 0.28, 0, 0] },
        { cx: lx, cy: 0.152, cz: 0.0, rx: 0.051, rz: 0.054, v: 1.0, bones: [llB, fB, 0, 0], weights: [0.85, 0.15, 0, 0] },
      ];
      addSkinned(
        buildLoftedSkinnedGeometry(shoeUpperRings, 24, true, true),
        shoeUpperMat,
        legGroup,
        `${sideLabel}TrailShoeUpperSkinnedMesh`
      );

      // Cushioned Midsole Layer (y = 0.016..0.038)
      const midsoleRings: LoftRing[] = [
        { cx: lx, cy: 0.016, cz: -0.058, rx: 0.054, rz: 0.131, v: 0, bones: [fB, tB, 0, 0], weights: [0.6, 0.4, 0, 0] },
        { cx: lx, cy: 0.038, cz: -0.057, rx: 0.053, rz: 0.129, v: 1, bones: [fB, tB, 0, 0], weights: [0.6, 0.4, 0, 0] },
      ];
      addSkinned(
        buildLoftedSkinnedGeometry(midsoleRings, 24, true, true),
        shoeMidsoleMat,
        legGroup,
        `${sideLabel}ShoeMidsoleSkinnedMesh`
      );

      // High-Traction Rubber Lugged Outsole flush with ground y = 0.000!
      const soleRings: LoftRing[] = [
        { cx: lx, cy: 0.0, cz: -0.06, rx: 0.055, rz: 0.134, v: 0, bones: [fB, tB, 0, 0], weights: [0.6, 0.4, 0, 0] },
        { cx: lx, cy: 0.018, cz: -0.059, rx: 0.055, rz: 0.132, v: 1, bones: [fB, tB, 0, 0], weights: [0.6, 0.4, 0, 0] },
      ];
      addSkinned(
        buildLoftedSkinnedGeometry(soleRings, 24, true, true),
        soleMat,
        legGroup,
        `${sideLabel}ShoeOutsoleSkinnedMesh`
      );

      // Flat crossed trail laces & matte-metal speed eyelets on Foot bone
      for (let i = 0; i < 3; i++) {
        const ly = -0.016 + i * 0.02;
        const lz = -0.088 + i * 0.02;
        const lace = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.042, 6), shirtMat);
        lace.rotation.z = Math.PI / 2;
        lace.position.set(0, ly, lz);
        footBone.add(lace);

        for (const es of [-1, 1]) {
          const eyelet = new THREE.Mesh(new THREE.TorusGeometry(0.0038, 0.0012, 5, 8), accentMat);
          eyelet.position.set(es * 0.022, ly, lz + 0.002);
          eyelet.rotation.x = Math.PI / 4;
          footBone.add(eyelet);
        }
      }
    };

    buildSkinnedLegAndShoe(-1);
    buildSkinnedLegAndShoe(1);

    // =================== 7. HERO REAR DETAIL: MODERN EXPEDITION BACKPACK (ATTACHED TO CHEST) ===================
    const backpack = new THREE.Group();
    backpack.name = 'ExpeditionBackpack';
    backpack.position.set(0, -0.02, 0.165);
    chest.add(backpack);

    const packRings: LoftRing[] = [
      { cx: 0, cy: -0.175, cz: 0.015, rx: 0.125, rz: 0.068, v: 0, bones: [0, 0, 0, 0], weights: [1, 0, 0, 0] },
      {
        cx: 0, cy: -0.09, cz: 0.025, rx: 0.148, rz: 0.088, v: 0.28, bones: [0, 0, 0, 0], weights: [1, 0, 0, 0],
        sculpt: (t) => ({ drx: Math.sin(t * 4) * 0.006, drz: Math.cos(t * 6) * 0.004 }),
      },
      {
        cx: 0, cy: 0.03, cz: 0.022, rx: 0.146, rz: 0.086, v: 0.62, bones: [0, 0, 0, 0], weights: [1, 0, 0, 0],
        sculpt: (t) => ({ drx: Math.cos(t * 4) * 0.005 }),
      },
      { cx: 0, cy: 0.145, cz: 0.012, rx: 0.132, rz: 0.075, v: 0.9, bones: [0, 0, 0, 0], weights: [1, 0, 0, 0] },
      { cx: 0, cy: 0.178, cz: 0.005, rx: 0.075, rz: 0.045, v: 1.0, bones: [0, 0, 0, 0], weights: [1, 0, 0, 0] },
    ];
    const packMesh = new THREE.Mesh(buildLoftedSkinnedGeometry(packRings, 24, true, true), packMat);
    packMesh.castShadow = true;
    packMesh.receiveShadow = true;
    backpack.add(packMesh);

    for (const sx of [-0.068, 0.068]) {
      const strapCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, 0.155, 0.035),
        new THREE.Vector3(sx, 0.06, 0.106),
        new THREE.Vector3(sx, -0.08, 0.108),
        new THREE.Vector3(sx, -0.15, 0.072),
      ]);
      const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 12, 0.011, 6, false), leatherMat);
      strap.scale.set(1.2, 1, 0.45);
      backpack.add(strap);

      const pBuckle = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 6, 12), accentMat);
      pBuckle.position.set(sx, -0.045, 0.112);
      backpack.add(pBuckle);
    }

    for (const side of [-1, 1]) {
      const harnessCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.105, 0.145, -0.025),
        new THREE.Vector3(side * 0.138, 0.215, -0.145),
        new THREE.Vector3(side * 0.148, 0.085, -0.285),
        new THREE.Vector3(side * 0.152, -0.08, -0.24),
        new THREE.Vector3(side * 0.132, -0.145, -0.03),
      ]);
      const harness = new THREE.Mesh(new THREE.TubeGeometry(harnessCurve, 20, 0.015, 8, false), leatherMat);
      harness.scale.set(1.15, 1, 0.68);
      harness.castShadow = true;
      backpack.add(harness);
    }

    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.3, 18), shirtMat);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, -0.215, 0.022);
    bedroll.castShadow = true;
    backpack.add(bedroll);

    for (const sx of [-0.09, 0.09]) {
      const cinch = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.007, 6, 16), leatherMat);
      cinch.rotation.y = Math.PI / 2;
      cinch.position.set(sx, -0.215, 0.022);
      backpack.add(cinch);
    }

    const ropeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.012, 8, 22), shirtMat);
    ropeCoil.rotation.y = Math.PI / 2;
    ropeCoil.position.set(-0.155, -0.01, 0.015);
    ropeCoil.castShadow = true;
    backpack.add(ropeCoil);

    const canteen = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 12), accentMat);
    canteen.scale.set(0.62, 1.06, 1.0);
    canteen.position.set(0.155, -0.03, 0.012);
    canteen.castShadow = true;
    backpack.add(canteen);

    // =================== 8. GLIDER WINGS, CONTACT SHADOW & POWER-UP AURAS ===================
    const gliderWings = new THREE.Group();
    gliderWings.position.set(0, 0.16, 0.18);
    gliderWings.scale.setScalar(0.001);
    gliderWings.visible = false;
    chest.add(gliderWings);

    const wingSpar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.35, 10), leatherMat);
    wingSpar.rotation.z = Math.PI / 2;
    gliderWings.add(wingSpar);

    const wingClothMat = new THREE.MeshStandardMaterial({
      color: 0xe6d4ab,
      map: this.textures.fabricAlbedo,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    for (const side of [-1, 1]) {
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.lineTo(side * 1.15, -0.18);
      wingShape.quadraticCurveTo(side * 0.72, -0.62, 0, -0.48);
      wingShape.closePath();
      const wingGeo = new THREE.ShapeGeometry(wingShape, 8);
      wingGeo.rotateX(Math.PI / 2);
      gliderWings.add(new THREE.Mesh(wingGeo, wingClothMat));
    }

    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.16, 1.16),
      materials.contactShadowMat
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.025;
    root.add(contactShadow);

    const shieldDome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.18, 2),
      new THREE.MeshBasicMaterial({
        color: 0x4fd4ff,
        wireframe: true,
        transparent: true,
        opacity: 0.36,
      })
    );
    shieldDome.position.y = 0.98;
    shieldDome.visible = false;
    root.add(shieldDome);

    const magnetRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.042, 8, 32),
      new THREE.MeshBasicMaterial({
        color: 0xff5252,
        transparent: true,
        opacity: 0.72,
      })
    );
    magnetRing.position.y = 1.05;
    magnetRing.visible = false;
    root.add(magnetRing);

    const speedAura = new THREE.Mesh(
      new THREE.ConeGeometry(0.92, 2.2, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff9a2e,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    speedAura.rotation.x = Math.PI / 2;
    speedAura.position.set(0, 0.95, 0.65);
    speedAura.visible = false;
    root.add(speedAura);

    return {
      root,
      skeleton,
      bones: boneMap,
      anatomyGroups,
      skinUniforms,
      hips,
      chest,
      head,
      backpack,
      jacketCloth,
      headgearTail,
      gliderWings,
      shieldDome,
      magnetRing,
      speedAura,
      contactShadow,
    };
  }

  private configureTexture(
    tex: THREE.CanvasTexture,
    isColor: boolean,
    repeatX: number,
    repeatY: number
  ): THREE.CanvasTexture {
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    const avoidMipmaps =
      typeof navigator !== 'undefined' && /; wv\)|\bAndroid\b/i.test(navigator.userAgent);
    if (avoidMipmaps) {
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = 1;
    } else {
      tex.anisotropy = Math.min(4, this.maxAnisotropy);
    }
    return tex;
  }

  private generatePbrTextures(): HumanTextureBundle {
    const face = this.makeFacePbr();
    const irisAlbedo = this.makeIrisAlbedo();
    const skin = this.makeSkinPbr();
    const fabric = this.makeFabricPbr();
    const shirt = this.makeShirtPbr();
    const twill = this.makeTwillPbr();
    const leather = this.makeLeatherPbr();
    const hair = this.makeHairPbr();
    return {
      faceAlbedo: face.albedo,
      faceNormal: face.normal,
      faceRoughness: face.roughness,
      irisAlbedo,
      skinAlbedo: skin.albedo,
      skinNormal: skin.normal,
      skinRoughness: skin.roughness,
      fabricAlbedo: fabric.albedo,
      fabricNormal: fabric.normal,
      fabricRoughness: fabric.roughness,
      shirtAlbedo: shirt.albedo,
      shirtNormal: shirt.normal,
      twillAlbedo: twill.albedo,
      twillNormal: twill.normal,
      twillRoughness: twill.roughness,
      leatherAlbedo: leather.albedo,
      leatherNormal: leather.normal,
      leatherRoughness: leather.roughness,
      hairAlbedo: hair.albedo,
      hairNormal: hair.normal,
      hairRoughness: hair.roughness,
    };
  }

  /**
   * 1024x1024 UV-aligned Anatomical Adult Male Face Albedo, Normal & Roughness maps:
   * - u=0.75 front center, u=0.696 / 0.804 eyes, u=0.25 nape/back of head
   * - py = (1 - v) * 1024 matches headRings vertical parameterization exactly
   */
  private makeFacePbr(): {
    albedo: THREE.CanvasTexture;
    normal: THREE.CanvasTexture;
    roughness: THREE.CanvasTexture;
  } {
    const sz = 1024;
    const c1 = document.createElement('canvas');
    c1.width = c1.height = sz;
    const ctx = c1.getContext('2d')!;

    const c2 = document.createElement('canvas');
    c2.width = c2.height = sz;
    const hctx = c2.getContext('2d')!;

    const c3 = document.createElement('canvas');
    c3.width = c3.height = sz;
    const rctx = c3.getContext('2d')!;

    const ux = (u: number) => u * sz;
    const vy = (v: number) => (1 - v) * sz;

    // 1. Base organic dermal complexion + warm/cool facial color zones
    const baseGrad = ctx.createLinearGradient(0, 0, 0, sz);
    baseGrad.addColorStop(0.0, '#ebddd0');
    baseGrad.addColorStop(0.35, '#f6ebe0');
    baseGrad.addColorStop(0.68, '#f1e2d5');
    baseGrad.addColorStop(1.0, '#e3d2c3');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, sz, sz);

    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, sz, sz);
    rctx.fillStyle = '#a4a4a4';
    rctx.fillRect(0, 0, sz, sz);

    // Subtle rosy cheek & nasal bridge subdermal warmth
    for (const cu of [0.655, 0.845, 0.75]) {
      const cx = ux(cu);
      const cy = cu === 0.75 ? vy(0.63) : vy(0.62);
      const rad = cu === 0.75 ? 48 : 85;
      const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      rg.addColorStop(0, 'rgba(195,112,96,0.14)');
      rg.addColorStop(1, 'rgba(195,112,96,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle specular T-zone (slightly smoother forehead & nose bridge roughness)
    const tZone = rctx.createRadialGradient(ux(0.75), vy(0.72), 18, ux(0.75), vy(0.72), 150);
    tZone.addColorStop(0, 'rgba(116,116,116,0.45)');
    tZone.addColorStop(1, 'rgba(164,164,164,0)');
    rctx.fillStyle = tZone;
    rctx.fillRect(ux(0.6), vy(0.88), ux(0.3), vy(0.55) - vy(0.88));

    // Fine dermal micro-pores across entire head
    for (let i = 0; i < 9000; i++) {
      const x = (i * 197) % sz;
      const y = (i * 359) % sz;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(186,130,112,0.055)' : 'rgba(255,244,235,0.048)';
      ctx.fillRect(x, y, 3, 3);
      hctx.fillStyle = i % 2 === 0 ? 'rgba(98,98,98,0.26)' : 'rgba(154,154,154,0.22)';
      hctx.fillRect(x, y, 2, 2);
    }

    // 2. Realistic adult male light 5-o'clock beard stubble / jawline shadow (chin, jaw & upper lip)
    const stubbleGrad = ctx.createRadialGradient(ux(0.75), vy(0.45), 25, ux(0.75), vy(0.45), 145);
    stubbleGrad.addColorStop(0, 'rgba(54,44,38,0.2)');
    stubbleGrad.addColorStop(0.65, 'rgba(62,52,45,0.14)');
    stubbleGrad.addColorStop(1, 'rgba(62,52,45,0)');
    ctx.fillStyle = stubbleGrad;
    ctx.beginPath();
    ctx.ellipse(ux(0.75), vy(0.45), 145, 96, 0, 0, Math.PI * 2);
    ctx.fill();

    // Micro stubble follicles in both albedo & normal relief
    for (let i = 0; i < 2400; i++) {
      const fu = 0.625 + ((i * 73) % 1000) / 1000 * 0.25;
      const fv = 0.35 + ((i * 131) % 1000) / 1000 * 0.21;
      const distLip = Math.hypot((fu - 0.75) / 0.052, (fv - 0.515) / 0.032);
      const distJaw = Math.hypot((fu - 0.75) / 0.128, (fv - 0.445) / 0.105);
      if (distJaw < 1.0 && distLip > 1.0) {
        const px = ux(fu);
        const py = vy(fv);
        ctx.fillStyle = 'rgba(42,32,26,0.28)';
        ctx.fillRect(px, py, 2, 2);
        hctx.fillStyle = 'rgba(176,176,176,0.45)';
        hctx.fillRect(px, py, 2, 2);
      }
    }

    // 3. Natural recessed eye-socket AO shading & lash lines (aligned to u=0.696 & 0.804, v=0.72)
    for (const eu of [0.696, 0.804]) {
      const ex = ux(eu);
      const ey = vy(0.72);
      const ao = ctx.createRadialGradient(ex, ey, 6, ex, ey, 40);
      ao.addColorStop(0, 'rgba(72,48,38,0.34)');
      ao.addColorStop(0.6, 'rgba(110,76,62,0.14)');
      ao.addColorStop(1, 'rgba(110,76,62,0)');
      ctx.fillStyle = ao;
      ctx.beginPath();
      ctx.ellipse(ex, ey, 42, 26, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle dark upper eyelash rim
      ctx.strokeStyle = 'rgba(34,24,18,0.65)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(ex, ey - 2, 22, 10, 0, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }

    // 4. Multi-stroke feathered natural eyebrows (no primitive tubes!)
    for (const side of [-1, 1]) {
      const startU = 0.75 + side * 0.022;
      const endU = 0.75 + side * 0.088;
      for (let s = 0; s < 55; s++) {
        const frac = s / 54;
        const bu = THREE.MathUtils.lerp(startU, endU, frac);
        const arch = Math.sin(frac * Math.PI) * 0.011 - frac * 0.004;
        const bv = 0.766 + arch + ((s % 5) - 2) * 0.0022;
        const px = ux(bu);
        const py = vy(bv);
        ctx.strokeStyle = 'rgba(44,31,22,0.58)';
        hctx.strokeStyle = 'rgba(195,195,195,0.55)';
        ctx.lineWidth = 2.2;
        hctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(px, py + 4);
        ctx.lineTo(px + side * 7, py - 4);
        ctx.stroke();
        hctx.beginPath();
        hctx.moveTo(px, py + 4);
        hctx.lineTo(px + side * 7, py - 4);
        hctx.stroke();
      }
    }

    // 5. Subtle nostril shading & nasal alae shadows (v=0.595)
    for (const nu of [0.737, 0.763]) {
      const nx = ux(nu);
      const ny = vy(0.596);
      const ng = ctx.createRadialGradient(nx, ny, 2, nx, ny, 13);
      ng.addColorStop(0, 'rgba(58,34,26,0.58)');
      ng.addColorStop(1, 'rgba(58,34,26,0)');
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.ellipse(nx, ny, 12, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Natural vermilion lips & closed mouth parting line (u=0.75, v=0.515)
    const lipX = ux(0.75);
    const lipY = vy(0.515);
    const lipGrad = ctx.createRadialGradient(lipX, lipY, 6, lipX, lipY, 48);
    lipGrad.addColorStop(0, 'rgba(164,88,78,0.46)');
    lipGrad.addColorStop(0.72, 'rgba(164,92,82,0.22)');
    lipGrad.addColorStop(1, 'rgba(164,92,82,0)');
    ctx.fillStyle = lipGrad;
    ctx.beginPath();
    ctx.ellipse(lipX, lipY, 46, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lip parting line & slightly glossier lip roughness
    ctx.strokeStyle = 'rgba(82,42,36,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ux(0.712), lipY + 2);
    ctx.quadraticCurveTo(lipX, lipY - 2, ux(0.788), lipY + 2);
    ctx.stroke();

    rctx.fillStyle = 'rgba(110,110,110,0.45)';
    rctx.beginPath();
    rctx.ellipse(lipX, lipY, 40, 14, 0, 0, Math.PI * 2);
    rctx.fill();

    // 7. Natural scalp / hairline root fade around crown, temples & nape (prevents any bald gap under hair cards)
    ctx.fillStyle = 'rgba(44,32,24,0.88)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(sz, 0);
    // Sweep across u=1..0 along natural hairline contour
    for (let s = 32; s >= 0; s--) {
      const u = s / 32;
      const theta = u * Math.PI * 2;
      const isBack = Math.max(0, Math.sin(theta)); // 1 at nape (u=0.25), 0 at forehead (u=0.75)
      const isSide = Math.pow(Math.abs(Math.cos(theta)), 2);
      const hairlineV = 0.855 - isBack * 0.52 - isSide * 0.16;
      ctx.lineTo(ux(u), vy(hairlineV));
    }
    ctx.closePath();
    ctx.fill();

    const albedo = this.configureTexture(new THREE.CanvasTexture(c1), true, 1, 1);
    const normal = heightCanvasToNormalTexture(c2, 1.45, 1, 1, this.maxAnisotropy);
    const roughness = this.configureTexture(new THREE.CanvasTexture(c3), false, 1, 1);
    return { albedo, normal, roughness };
  }

  /**
   * 256x256 procedural radial-fiber realistic human eye iris texture (limbal ring + hazel stroma + pupil).
   */
  private makeIrisAlbedo(): THREE.CanvasTexture {
    const sz = 256;
    const c = document.createElement('canvas');
    c.width = c.height = sz;
    const ctx = c.getContext('2d')!;
    const cx = sz / 2;
    const cy = sz / 2;

    // Outer limbal ring & warm hazel-brown iris gradient
    const g = ctx.createRadialGradient(cx, cy, sz * 0.14, cx, cy, sz * 0.49);
    g.addColorStop(0.0, '#100c08');
    g.addColorStop(0.26, '#7a5a32');
    g.addColorStop(0.55, '#544026');
    g.addColorStop(0.84, '#2d2418');
    g.addColorStop(1.0, '#181512');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, sz, sz);

    // Fine radial iris stroma fibers
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(182,142,84,0.28)' : 'rgba(38,26,14,0.34)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * sz * 0.18, cy + Math.sin(a) * sz * 0.18);
      ctx.lineTo(cx + Math.cos(a) * sz * 0.44, cy + Math.sin(a) * sz * 0.44);
      ctx.stroke();
    }

    // Crisp central black pupil + subtle natural upper-left catchlight hint
    ctx.fillStyle = '#070709';
    ctx.beginPath();
    ctx.arc(cx, cy, sz * 0.19, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,252,245,0.45)';
    ctx.beginPath();
    ctx.arc(cx - sz * 0.1, cy - sz * 0.1, sz * 0.045, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    return tex;
  }

  private makeSkinPbr(): {
    albedo: THREE.CanvasTexture;
    normal: THREE.CanvasTexture;
    roughness: THREE.CanvasTexture;
  } {
    const sz = 512;
    const c1 = document.createElement('canvas');
    c1.width = c1.height = sz;
    const ctx = c1.getContext('2d')!;

    const c2 = document.createElement('canvas');
    c2.width = c2.height = sz;
    const hctx = c2.getContext('2d')!;

    const c3 = document.createElement('canvas');
    c3.width = c3.height = sz;
    const rctx = c3.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 0, sz);
    grad.addColorStop(0, '#f3e5d8');
    grad.addColorStop(0.5, '#f7ece2');
    grad.addColorStop(1, '#ebddd0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, sz, sz);

    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, sz, sz);
    rctx.fillStyle = '#a0a0a0';
    rctx.fillRect(0, 0, sz, sz);

    for (let i = 0; i < 4800; i++) {
      const x = (i * 113) % sz;
      const y = (i * 239) % sz;
      const warm = i % 3 === 0;
      ctx.fillStyle = warm ? 'rgba(202,140,122,0.068)' : 'rgba(255,244,234,0.062)';
      ctx.fillRect(x, y, 3, 3);
      hctx.fillStyle = i % 2 === 0 ? 'rgba(94,94,94,0.3)' : 'rgba(158,158,158,0.24)';
      hctx.fillRect(x, y, 2, 2);
      rctx.fillStyle = i % 4 === 0 ? 'rgba(130,130,130,0.25)' : 'rgba(175,175,175,0.2)';
      rctx.fillRect(x, y, 4, 4);
    }

    const albedo = this.configureTexture(new THREE.CanvasTexture(c1), true, 1, 1);
    const normal = heightCanvasToNormalTexture(c2, 1.5, 1, 1, this.maxAnisotropy);
    const roughness = this.configureTexture(new THREE.CanvasTexture(c3), false, 1, 1);
    return { albedo, normal, roughness };
  }

  private makeShirtPbr(): { albedo: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
    const sz = 256;
    const c1 = document.createElement('canvas');
    c1.width = c1.height = sz;
    const ctx = c1.getContext('2d')!;
    const c2 = document.createElement('canvas');
    c2.width = c2.height = sz;
    const hctx = c2.getContext('2d')!;

    ctx.fillStyle = '#ded7ca';
    ctx.fillRect(0, 0, sz, sz);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, sz, sz);

    // Fine heather-cotton jersey knit ribs
    for (let x = 0; x < sz; x += 3) {
      ctx.fillStyle = x % 6 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(x, 0, 1, sz);
      hctx.fillStyle = x % 6 === 0 ? '#686868' : '#9a9a9a';
      hctx.fillRect(x, 0, 1, sz);
    }

    const albedo = this.configureTexture(new THREE.CanvasTexture(c1), true, 4, 4);
    const normal = heightCanvasToNormalTexture(c2, 1.6, 4, 4, this.maxAnisotropy);
    return { albedo, normal };
  }

  private makeFabricPbr(): {
    albedo: THREE.CanvasTexture;
    normal: THREE.CanvasTexture;
    roughness: THREE.CanvasTexture;
  } {
    const sz = 512;
    const c1 = document.createElement('canvas');
    c1.width = c1.height = sz;
    const ctx = c1.getContext('2d')!;

    const c2 = document.createElement('canvas');
    c2.width = c2.height = sz;
    const hctx = c2.getContext('2d')!;

    const c3 = document.createElement('canvas');
    c3.width = c3.height = sz;
    const rctx = c3.getContext('2d')!;

    ctx.fillStyle = '#e5dfd5';
    ctx.fillRect(0, 0, sz, sz);
    hctx.fillStyle = '#7e7e7e';
    hctx.fillRect(0, 0, sz, sz);
    rctx.fillStyle = '#d4d4d4';
    rctx.fillRect(0, 0, sz, sz);

    for (let y = 0; y < sz; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? 'rgba(0,0,0,0.065)' : 'rgba(255,255,255,0.048)';
      ctx.fillRect(0, y, sz, 2);
      hctx.fillStyle = y % 8 === 0 ? '#626262' : '#9f9f9f';
      hctx.fillRect(0, y, sz, 2);
    }
    for (let x = 0; x < sz; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.042)';
      ctx.fillRect(x, 0, 2, sz);
      hctx.fillStyle = x % 8 === 0 ? 'rgba(54,54,54,0.52)' : 'rgba(186,186,186,0.44)';
      hctx.fillRect(x, 0, 2, sz);
    }

    for (let i = 0; i < 650; i++) {
      const x = (i * 173) % sz;
      const y = (i * 311) % sz;
      const r = 6 + (i % 14);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(65,50,35,0.035)' : 'rgba(255,248,236,0.03)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      rctx.fillStyle = i % 2 === 0 ? 'rgba(165,165,165,0.18)' : 'rgba(232,232,232,0.18)';
      rctx.beginPath();
      rctx.arc(x, y, r, 0, Math.PI * 2);
      rctx.fill();
    }

    ctx.strokeStyle = 'rgba(26,20,14,0.26)';
    hctx.strokeStyle = '#484848';
    ctx.setLineDash([7, 5]);
    hctx.setLineDash([7, 5]);
    ctx.lineWidth = 2;
    hctx.lineWidth = 2;
    for (const sx of [126, 134, 382, 390]) {
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, sz);
      ctx.stroke();
      hctx.beginPath();
      hctx.moveTo(sx, 0);
      hctx.lineTo(sx, sz);
      hctx.stroke();
    }

    const albedo = this.configureTexture(new THREE.CanvasTexture(c1), true, 3, 3);
    const normal = heightCanvasToNormalTexture(c2, 2.35, 3, 3, this.maxAnisotropy);
    const roughness = this.configureTexture(new THREE.CanvasTexture(c3), false, 3, 3);
    return { albedo, normal, roughness };
  }

  private makeTwillPbr(): {
    albedo: THREE.CanvasTexture;
    normal: THREE.CanvasTexture;
    roughness: THREE.CanvasTexture;
  } {
    const sz = 512;
    const c1 = document.createElement('canvas');
    c1.width = c1.height = sz;
    const ctx = c1.getContext('2d')!;

    const c2 = document.createElement('canvas');
    c2.width = c2.height = sz;
    const hctx = c2.getContext('2d')!;

    const c3 = document.createElement('canvas');
    c3.width = c3.height = sz;
    const rctx = c3.getContext('2d')!;

    ctx.fillStyle = '#e3dfd7';
    ctx.fillRect(0, 0, sz, sz);
    hctx.fillStyle = '#7c7c7c';
    hctx.fillRect(0, 0, sz, sz);
    rctx.fillStyle = '#dcdcdc';
    rctx.fillRect(0, 0, sz, sz);

    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    hctx.strokeStyle = '#a8a8a8';
    ctx.lineWidth = 2;
    hctx.lineWidth = 2;
    for (let i = -sz; i < sz * 2; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + sz, sz);
      ctx.stroke();
      hctx.beginPath();
      hctx.moveTo(i, 0);
      hctx.lineTo(i + sz, sz);
      hctx.stroke();
    }

    const dustGrad = ctx.createLinearGradient(0, sz * 0.72, 0, sz);
    dustGrad.addColorStop(0, 'rgba(130,112,86,0)');
    dustGrad.addColorStop(1, 'rgba(130,112,86,0.22)');
    ctx.fillStyle = dustGrad;
    ctx.fillRect(0, sz * 0.72, sz, sz * 0.28);

    const dustRough = rctx.createLinearGradient(0, sz * 0.7, 0, sz);
    dustRough.addColorStop(0, 'rgba(248,248,248,0)');
    dustRough.addColorStop(1, 'rgba(248,248,248,0.6)');
    rctx.fillStyle = dustRough;
    rctx.fillRect(0, sz * 0.7, sz, sz * 0.3);

    const albedo = this.configureTexture(new THREE.CanvasTexture(c1), true, 3, 4);
    const normal = heightCanvasToNormalTexture(c2, 2.15, 3, 4, this.maxAnisotropy);
    const roughness = this.configureTexture(new THREE.CanvasTexture(c3), false, 3, 4);
    return { albedo, normal, roughness };
  }

  private makeLeatherPbr(): {
    albedo: THREE.CanvasTexture;
    normal: THREE.CanvasTexture;
    roughness: THREE.CanvasTexture;
  } {
    const sz = 512;
    const c1 = document.createElement('canvas');
    c1.width = c1.height = sz;
    const ctx = c1.getContext('2d')!;

    const c2 = document.createElement('canvas');
    c2.width = c2.height = sz;
    const hctx = c2.getContext('2d')!;

    const c3 = document.createElement('canvas');
    c3.width = c3.height = sz;
    const rctx = c3.getContext('2d')!;

    ctx.fillStyle = '#dacfc3';
    ctx.fillRect(0, 0, sz, sz);
    hctx.fillStyle = '#7e7e7e';
    hctx.fillRect(0, 0, sz, sz);
    rctx.fillStyle = '#929292';
    rctx.fillRect(0, 0, sz, sz);

    for (let i = 0; i < 2800; i++) {
      const x = (i * 127) % sz;
      const y = (i * 251) % sz;
      const r = 2.4 + (i % 4);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(52,28,14,0.11)' : 'rgba(255,235,212,0.085)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      hctx.fillStyle = i % 2 === 0 ? 'rgba(48,48,48,0.38)' : 'rgba(198,198,198,0.34)';
      hctx.beginPath();
      hctx.arc(x, y, r, 0, Math.PI * 2);
      hctx.fill();

      rctx.fillStyle = i % 2 === 0 ? 'rgba(120,120,120,0.32)' : 'rgba(176,176,176,0.28)';
      rctx.beginPath();
      rctx.arc(x, y, r * 1.4, 0, Math.PI * 2);
      rctx.fill();
    }

    ctx.strokeStyle = 'rgba(235,214,178,0.34)';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, sz - 28, sz - 28);

    const albedo = this.configureTexture(new THREE.CanvasTexture(c1), true, 2, 2);
    const normal = heightCanvasToNormalTexture(c2, 2.5, 2, 2, this.maxAnisotropy);
    const roughness = this.configureTexture(new THREE.CanvasTexture(c3), false, 2, 2);
    return { albedo, normal, roughness };
  }

  private makeHairPbr(): {
    albedo: THREE.CanvasTexture;
    normal: THREE.CanvasTexture;
    roughness: THREE.CanvasTexture;
  } {
    const sz = 512;
    const c1 = document.createElement('canvas');
    c1.width = c1.height = sz;
    const ctx = c1.getContext('2d')!;

    const c2 = document.createElement('canvas');
    c2.width = c2.height = sz;
    const hctx = c2.getContext('2d')!;

    const c3 = document.createElement('canvas');
    c3.width = c3.height = sz;
    const rctx = c3.getContext('2d')!;

    ctx.fillStyle = '#d4d0cc';
    ctx.fillRect(0, 0, sz, sz);
    hctx.fillStyle = '#7c7c7c';
    hctx.fillRect(0, 0, sz, sz);
    rctx.fillStyle = '#888888';
    rctx.fillRect(0, 0, sz, sz);

    for (let x = 0; x < sz; x += 2) {
      const shade = 172 + ((x * 41) % 72);
      ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 8})`;
      ctx.fillRect(x, 0, 2, sz);
      const b = 70 + ((x * 53) % 126);
      hctx.fillStyle = `rgb(${b}, ${b}, ${b})`;
      hctx.fillRect(x, 0, 2, sz);
      const rVal = 92 + ((x * 37) % 88);
      rctx.fillStyle = `rgb(${rVal}, ${rVal}, ${rVal})`;
      rctx.fillRect(x, 0, 2, sz);
    }

    const albedo = this.configureTexture(new THREE.CanvasTexture(c1), true, 4, 2);
    const normal = heightCanvasToNormalTexture(c2, 2.4, 4, 2, this.maxAnisotropy);
    const roughness = this.configureTexture(new THREE.CanvasTexture(c3), false, 4, 2);
    return { albedo, normal, roughness };
  }

  public dispose(): void {
    Object.values(this.textures).forEach((tex) => tex.dispose());
  }
}
