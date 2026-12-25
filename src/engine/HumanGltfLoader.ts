import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { getCharacterById, getOutfitById } from '../data/gameData';
import {
  CharacterCustomization,
  CharacterGender,
  CharacterId,
  CharacterSkin,
  PremiumOutfitDefinition,
} from '../types/game';
import {
  attachAccessory,
  attachArmorOverlay,
  attachBootOverlay,
  attachHeadwear,
  GearStyleParams,
} from './CharacterGearBuilder';
import { HumanClipName } from './HumanAnimationClips';
import { MaterialLibrary } from './MaterialLibrary';
import {
  attachGauntlets,
  attachOutfitAura,
  attachOutfitBelt,
  getOutfitPatternTextures,
} from './OutfitMeshBuilder';
import {
  ARCHETYPE_PROFILES,
  attachOutlineClone,
  buildCustomEyeTexture,
  buildCustomFaceTexture,
  buildCustomOutfitTopTexture,
  createInkOutlineMaterial,
  getToonGradientMap,
  sculptArchetypeGeometry,
} from './CustomHumanArchetypes';
import {
  attachArchetypeHair,
  attachArchetypeOutfitDetails,
} from './CustomHumanHairAndOutfits';
import { PlayerRig, SkinShaderUniforms } from './PlayerAnimationController';

interface CachedHumanAssets {
  modelScene: THREE.Group;
  clips: Record<HumanClipName, THREE.AnimationClip>;
}

function isPowerOfTwo(n: number): boolean {
  return Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
}

function shouldAvoidMipmaps(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /; wv\)|\bAndroid\b/i.test(navigator.userAgent);
}

/**
 * Sanitizes GLB textures for strict Android GLES2/WebGL decoders so non-power-of-two textures
 * (e.g. 1024x1021 or 512x510 headwear maps) and WebView mipmap generation never trigger
 * glGenerateMipmap GL_INVALID_VALUE errors.
 */
function sanitizeTextureForWebGL(tex: THREE.Texture | null | undefined, maxAnisotropy = 1): void {
  if (!tex) return;
  const img = tex.image as
    | { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }
    | null
    | undefined;
  const w = img?.naturalWidth || img?.width || 0;
  const h = img?.naturalHeight || img?.height || 0;
  const isNpotOrEmpty = !isPowerOfTwo(w) || !isPowerOfTwo(h);
  if (isNpotOrEmpty || shouldAvoidMipmaps()) {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    if (isNpotOrEmpty) {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
    }
    tex.anisotropy = 1;
    tex.needsUpdate = true;
    return;
  }
  if (tex.generateMipmaps && tex.minFilter === THREE.LinearMipmapLinearFilter) {
    tex.anisotropy = Math.max(1, Math.min(4, maxAnisotropy));
  } else {
    tex.anisotropy = 1;
  }
}

function sanitizeSceneTextures(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const rawMat = (obj as THREE.Mesh).material;
    const mats = Array.isArray(rawMat) ? rawMat : [rawMat];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial | undefined;
      if (!std) continue;
      sanitizeTextureForWebGL(std.map, 1);
      sanitizeTextureForWebGL(std.normalMap, 1);
      sanitizeTextureForWebGL(std.roughnessMap, 1);
      sanitizeTextureForWebGL(std.metalnessMap, 1);
      sanitizeTextureForWebGL(std.emissiveMap, 1);
      sanitizeTextureForWebGL(std.aoMap, 1);
      sanitizeTextureForWebGL(std.bumpMap, 1);
      sanitizeTextureForWebGL(std.alphaMap, 1);
    }
  });
}

const GENDER_ASSET_URLS: Record<
  CharacterGender,
  {
    model: string;
    anims: {
      idle: string;
      walk: string;
      run: string;
      jump: string;
      fall: string;
      crouch: string;
    };
  }
> = {
  male: {
    model: '/models/human_explorer.glb',
    anims: {
      idle: '/models/anims/idle.glb',
      walk: '/models/anims/walk.glb',
      run: '/models/anims/run.glb',
      jump: '/models/anims/jump.glb',
      fall: '/models/anims/fall.glb',
      crouch: '/models/anims/crouch.glb',
    },
  },
  female: {
    model: '/models/human_explorer_female.glb',
    anims: {
      idle: '/models/anims_female/idle.glb',
      walk: '/models/anims_female/walk.glb',
      run: '/models/anims_female/run.glb',
      jump: '/models/anims_female/jump.glb',
      fall: '/models/anims_female/fall.glb',
      crouch: '/models/anims_female/crouch.glb',
    },
  },
};

const cachedAssetsByKey: Partial<Record<string, Promise<CachedHumanAssets>>> = {};

/**
 * Characters that ship with their own dedicated GLB model and animation set
 * instead of the shared male/female explorer rig.
 */
const CHARACTER_ASSET_URLS: Partial<
  Record<CharacterId, { model: string; animsDir: string }>
> = {
  modi_pm: { model: '/models/narendra_modi.glb', animsDir: '/models/anims_modi' },
  modi: { model: '/models/modi_new.glb', animsDir: '/models/anims_modi_new' },
  free_fire: { model: '/models/free_fire.glb', animsDir: '/models/anims' },
};

function hasCustomOverrides(custom?: CharacterCustomization): boolean {
  if (!custom) return false;
  return (
    custom.headwear !== undefined ||
    custom.accessory !== undefined ||
    custom.armorOverlay !== undefined ||
    custom.jacketColor !== undefined ||
    custom.pantsColor !== undefined ||
    custom.bootsColor !== undefined ||
    custom.accentColor !== undefined
  );
}

/**
 * Injects physically-inspired wrap-diffuse & backlit Subsurface Scattering (SSS)
 * onto glTF human skin materials while preserving all Three.js PBR lighting,
 * shadows, environment reflections, and 67-bone SkinnedMesh deformation.
 */
function applyGltfSkinSubsurface(
  mat: THREE.MeshStandardMaterial,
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
      `varying vec3 vGltfSkinWorldNormal;\nvarying vec3 vGltfSkinWorldPos;\n` +
      shader.vertexShader
        .replace(
          '#include <defaultnormal_vertex>',
          `#include <defaultnormal_vertex>
          vGltfSkinWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );`
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vGltfSkinWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`
        );

    shader.fragmentShader =
      `uniform vec3 uSunDir;
      uniform vec3 uSunTint;
      uniform vec3 uSubsurfaceColor;
      uniform float uSubsurfaceStrength;
      varying vec3 vGltfSkinWorldNormal;
      varying vec3 vGltfSkinWorldPos;\n` +
      shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          vec3 sN = normalize( vGltfSkinWorldNormal );
          vec3 sV = normalize( cameraPosition - vGltfSkinWorldPos );
          vec3 sL = normalize( uSunDir );
          float ndotl = dot( sN, sL );
          float terminatorBand = pow( clamp( 1.0 - abs( ndotl ), 0.0, 1.0 ), 2.2 ) * smoothstep( -0.45, 0.45, ndotl );
          float backScatter = pow( clamp( dot( sV, -sL + sN * 0.35 ), 0.0, 1.0 ), 3.0 );
          float skinFresnel = pow( 1.0 - max( dot( sN, sV ), 0.0 ), 3.2 );
          vec3 sssTint = uSubsurfaceColor * uSunTint;
          reflectedLight.directDiffuse += sssTint * ( terminatorBand * 0.22 + backScatter * 0.16 ) * uSubsurfaceStrength;
          reflectedLight.indirectSpecular += sssTint * skinFresnel * 0.09 * uSubsurfaceStrength;
        }`
      );
  };
  mat.needsUpdate = true;
}

/**
 * Strips horizontal root-motion drift (X/Z) from motion-captured Hips translation tracks
 * so the character runs cleanly in-place inside PlayerController's physics coordinate frame
 * while preserving natural vertical stride bounce and crouch lowering.
 */
function sanitizeMocapClip(
  sourceClip: THREE.AnimationClip,
  newName: HumanClipName,
  options: {
    lockVerticalAround?: number;
    verticalScale?: number;
    yOffset?: number;
    stripNonHipsPositions?: boolean;
  } = {}
): THREE.AnimationClip {
  const clip = sourceClip.clone();
  clip.name = newName;

  const {
    lockVerticalAround,
    verticalScale = 1.0,
    yOffset = 0,
    stripNonHipsPositions = false,
  } = options;

  for (const track of clip.tracks) {
    // Strip scale tracks so bones never stretch unexpectedly
    if (track.name.endsWith('.scale')) {
      continue;
    }

    if (track.name === 'Hips.position' || track.name.endsWith('.Hips.position')) {
      const vals = track.values;
      let sumY = 0;
      const count = Math.floor(vals.length / 3);
      for (let i = 0; i < count; i++) {
        sumY += vals[i * 3 + 1];
      }
      const meanY = count > 0 ? sumY / count : 1.0;

      for (let i = 0; i < count; i++) {
        vals[i * 3 + 0] = 0; // Lock lateral root drift
        vals[i * 3 + 2] = 0.01; // Lock forward root drift to bind pose Z
        const rawY = vals[i * 3 + 1];
        if (lockVerticalAround !== undefined) {
          vals[i * 3 + 1] = lockVerticalAround + (rawY - meanY) * verticalScale + yOffset;
        } else {
          vals[i * 3 + 1] = rawY * verticalScale + yOffset;
        }
      }
    }
  }

  // Filter out any stray scale tracks on root/Armature (and non-Hips translation tracks when retargeting custom proportions)
  clip.tracks = clip.tracks.filter((t) => {
    if (t.name.endsWith('.scale')) return false;
    if (
      stripNonHipsPositions &&
      t.name.endsWith('.position') &&
      t.name !== 'Hips.position' &&
      !t.name.endsWith('.Hips.position')
    ) {
      return false;
    }
    return true;
  });
  return clip;
}

function loadGlb(loader: GLTFLoader, url: string) {
  return new Promise<import('three/addons/loaders/GLTFLoader.js').GLTF>((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
}

/**
 * Loads and caches the sculpted 67-bone realistic adult human GLB model (male or female)
 * and all 6 motion-captured humanoid animation clips from /public/models/.
 */
export function preloadRealisticHumanAssets(
  gender: CharacterGender = 'male',
  charId?: CharacterId
): Promise<CachedHumanAssets> {
  const bundle = charId ? CHARACTER_ASSET_URLS[charId] : undefined;
  const cacheKey: string = bundle ? `char:${charId}` : gender;
  const existing = cachedAssetsByKey[cacheKey];
  if (existing) return existing;

  const urls = bundle
    ? {
        model: bundle.model,
        anims: {
          idle: `${bundle.animsDir}/idle.glb`,
          walk: `${bundle.animsDir}/walk.glb`,
          run: `${bundle.animsDir}/run.glb`,
          jump: `${bundle.animsDir}/jump.glb`,
          fall: `${bundle.animsDir}/fall.glb`,
          crouch: `${bundle.animsDir}/crouch.glb`,
        },
      }
    : GENDER_ASSET_URLS[gender];
  const loader = new GLTFLoader();
  const promise = Promise.all([
    loadGlb(loader, urls.model),
    loadGlb(loader, urls.anims.idle),
    loadGlb(loader, urls.anims.walk),
    loadGlb(loader, urls.anims.run),
    loadGlb(loader, urls.anims.jump),
    loadGlb(loader, urls.anims.fall),
    loadGlb(loader, urls.anims.crouch),
  ])
    .then(([modelGltf, idleGltf, walkGltf, runGltf, jumpGltf, fallGltf, crouchGltf]) => {
      const rawIdle = idleGltf.animations[0];
      const rawWalk = walkGltf.animations[0];
      const rawRun = runGltf.animations[0];
      const rawJump = jumpGltf.animations[0];
      const rawFall = fallGltf.animations[0];
      const rawCrouch = crouchGltf.animations[0];

      if (!rawIdle || !rawWalk || !rawRun || !rawJump || !rawFall || !rawCrouch) {
        throw new Error(`Missing expected motion-capture animation clip in ${gender} GLB bundle.`);
      }

      const stripPos = charId === 'free_fire';
      const clips: Record<HumanClipName, THREE.AnimationClip> = {
        Idle: sanitizeMocapClip(rawIdle, 'Idle', { stripNonHipsPositions: stripPos }),
        Walking: sanitizeMocapClip(rawWalk, 'Walking', { stripNonHipsPositions: stripPos }),
        Running: sanitizeMocapClip(rawRun, 'Running', { stripNonHipsPositions: stripPos }),
        Sprinting: sanitizeMocapClip(rawRun, 'Sprinting', { stripNonHipsPositions: stripPos }),
        Jumping: sanitizeMocapClip(rawJump, 'Jumping', {
          lockVerticalAround: 0.99,
          verticalScale: 0.25,
          stripNonHipsPositions: stripPos,
        }),
        DoubleJump: sanitizeMocapClip(rawJump, 'DoubleJump', {
          lockVerticalAround: 1.0,
          verticalScale: 0.22,
          stripNonHipsPositions: stripPos,
        }),
        Falling: sanitizeMocapClip(rawFall, 'Falling', {
          lockVerticalAround: 0.99,
          verticalScale: 0.2,
          stripNonHipsPositions: stripPos,
        }),
        Landing: sanitizeMocapClip(rawCrouch, 'Landing', {
          lockVerticalAround: 0.88,
          verticalScale: 0.35,
          stripNonHipsPositions: stripPos,
        }),
        Crouching: sanitizeMocapClip(rawCrouch, 'Crouching', { stripNonHipsPositions: stripPos }),
        Sliding: sanitizeMocapClip(rawCrouch, 'Sliding', {
          yOffset: -0.09,
          stripNonHipsPositions: stripPos,
        }),
        Gliding: sanitizeMocapClip(rawFall, 'Gliding', {
          lockVerticalAround: 1.02,
          verticalScale: 0.15,
          stripNonHipsPositions: stripPos,
        }),
        Collision: sanitizeMocapClip(rawFall, 'Collision', {
          lockVerticalAround: 0.94,
          verticalScale: 0.25,
          stripNonHipsPositions: stripPos,
        }),
      };

      sanitizeSceneTextures(modelGltf.scene);

      return {
        modelScene: modelGltf.scene,
        clips,
      };
    })
    .catch((err) => {
      delete cachedAssetsByKey[cacheKey];
      throw err;
    });

  cachedAssetsByKey[cacheKey] = promise;
  return promise;
}

/**
 * Builds a complete PlayerRig instance from the cached artist-sculpted 67-bone GLB model
 * (male or female) with enhanced PBR materials, custom dermal SSS shading, dynamic skin/outfit styling,
 * grounded foot alignment (y = 0.000), real 3D premium outfits, and attached gameplay props.
 */
export function instantiateRealisticHumanRig(
  assets: CachedHumanAssets,
  charId: CharacterId,
  skinId: string,
  materials: MaterialLibrary,
  maxAnisotropy = 4,
  customization?: CharacterCustomization,
  outfitId?: string
): { rig: PlayerRig; clips: Record<HumanClipName, THREE.AnimationClip> } {
  const charDef = getCharacterById(charId);
  const skin: CharacterSkin = charDef.skins.find((s) => s.id === skinId) || charDef.skins[0];
  const rawOutfit: PremiumOutfitDefinition | undefined = outfitId
    ? getOutfitById(outfitId)
    : undefined;
  const activeOutfit = rawOutfit && !rawOutfit.isDefault ? rawOutfit : undefined;

  const isUntouchedMaleDefault =
    charId === 'explorer' &&
    skin.id === 'explorer_classic' &&
    !hasCustomOverrides(customization) &&
    !activeOutfit;

  const isUntouchedFemaleDefault =
    charId === 'female_explorer' &&
    skin.id === 'female_explorer_classic' &&
    !hasCustomOverrides(customization) &&
    !activeOutfit;

  const isUntouchedModiNew =
    charId === 'modi' &&
    skin.id === 'modi_new_classic' &&
    !hasCustomOverrides(customization) &&
    !activeOutfit;

  const isUntouchedFreeFire =
    charId === 'free_fire' &&
    skin.id === 'free_fire_classic' &&
    !hasCustomOverrides(customization) &&
    !activeOutfit;

  const isUntouchedDefault =
    isUntouchedMaleDefault ||
    isUntouchedFemaleDefault ||
    isUntouchedModiNew ||
    isUntouchedFreeFire;

  const effectiveHeadwear = activeOutfit
    ? activeOutfit.headwear
    : (customization?.headwear ?? charDef.headwearStyle);
  const effectiveAccessory = activeOutfit
    ? activeOutfit.accessory
    : (customization?.accessory ?? charDef.accessoryStyle);
  const effectiveArmor = activeOutfit
    ? activeOutfit.armorOverlay
    : (customization?.armorOverlay ?? charDef.armorOverlay);
  const effectiveBootStyle = activeOutfit ? activeOutfit.bootStyle : charDef.bootStyle;

  const effectiveJacketHex = activeOutfit
    ? activeOutfit.jacketColor
    : (customization?.jacketColor ?? skin.jacketColor);
  const effectivePantsHex = activeOutfit
    ? activeOutfit.pantsColor
    : (customization?.pantsColor ?? skin.pantsColor);
  const effectiveBootsHex = activeOutfit
    ? activeOutfit.bootsColor
    : (customization?.bootsColor ?? skin.bootsColor ?? 0x2e1f15);
  const effectiveAccentHex = activeOutfit
    ? activeOutfit.accentColor
    : (customization?.accentColor ?? skin.accentColor);
  const effectivePackHex = activeOutfit ? activeOutfit.packColor : skin.packColor;
  const effectiveCapeHex = activeOutfit ? activeOutfit.capeColor : charDef.capeColor;
  const effectiveEmissiveHex = activeOutfit ? activeOutfit.emissiveColor : skin.emissiveColor;
  const effectiveMetalness = activeOutfit ? activeOutfit.metalness : (skin.metalness ?? 0);

  const outfitTextures = activeOutfit
    ? getOutfitPatternTextures(
        activeOutfit.pattern,
        activeOutfit.jacketColor,
        activeOutfit.accentColor,
        activeOutfit.emissiveColor,
        maxAnisotropy
      )
    : null;

  const root = new THREE.Group();
  root.name = 'PlayerCharacterRoot';

  // Model pivot handles forward orientation (-Z in gameplay, +Z in menu) & dynamic turn banking
  const modelPivot = new THREE.Group();
  modelPivot.name = 'RealisticHumanPivot';
  modelPivot.rotation.y = Math.PI; // GLB faces +Z; game runs along -Z
  root.add(modelPivot);

  const clonedModel = SkeletonUtils.clone(assets.modelScene) as THREE.Group;
  clonedModel.name = 'RealisticHumanGLB';
  modelPivot.add(clonedModel);

  const skinUniforms: SkinShaderUniforms = {
    uSunDir: { value: new THREE.Vector3(18, 28, 22).normalize() },
    uSunTint: { value: new THREE.Color(0xffe4b0) },
    uSubsurfaceColor: { value: new THREE.Color(0xd25a40) },
    uSubsurfaceStrength: { value: 0.85 },
  };

  const boneMap: Record<string, THREE.Bone> = {};
  let mainSkeleton: THREE.Skeleton | null = null;
  let headMesh: THREE.SkinnedMesh | undefined;
  let hasBuiltInHair = false;

  const archetype = charDef.archetypeId ? ARCHETYPE_PROFILES[charDef.archetypeId] : undefined;
  const toonGradient = archetype?.is2DStyle ? getToonGradientMap() : null;
  const inkOutlineMat =
    archetype?.is2DStyle && archetype.outlineWidth > 0
      ? createInkOutlineMaterial(archetype.outlineWidth, archetype.outlineColor)
      : null;

  clonedModel.updateMatrixWorld(true);
  const preHeadBone = clonedModel.getObjectByName('Head') as THREE.Bone | undefined;
  const headWorldPos = new THREE.Vector3();
  const headPivotY = preHeadBone
    ? (preHeadBone.getWorldPosition(headWorldPos), headWorldPos.y)
    : (archetype?.gender === 'female' ? 1.5617 : 1.6482);

  // Color modulation helpers for unlockable outfits while preserving authentic realistic PBR textures
  const jacketTint = new THREE.Color(effectiveJacketHex).lerp(new THREE.Color(0xffffff), 0.22);
  const pantsTint = new THREE.Color(effectivePantsHex).lerp(new THREE.Color(0xffffff), 0.24);
  const bootsTint = new THREE.Color(effectiveBootsHex).lerp(new THREE.Color(0xffffff), 0.2);
  const skinTint = new THREE.Color(skin.skinTone).lerp(new THREE.Color(0xffffff), archetype ? 0.52 : 0.68);
  const hairTint = new THREE.Color(skin.hairColor).lerp(new THREE.Color(0xffffff), 0.25);

  const meshesToOutline: THREE.Mesh[] = [];

  clonedModel.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      const b = obj as THREE.Bone;
      boneMap[b.name] = b;
    }

    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.userData.sharedGltfGeometry = true;

      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        const sm = mesh as THREE.SkinnedMesh;
        if (!mainSkeleton && sm.skeleton) {
          mainSkeleton = sm.skeleton;
        }
        if (sm.name === 'Wolf3D_Head') {
          headMesh = sm;
        }
      }

      if (mesh.name.includes('Hair')) {
        hasBuiltInHair = true;
      }

      if (archetype) {
        const isHairOrHat =
          mesh.name.includes('Hair') ||
          mesh.name.includes('Headwear') ||
          mesh.name === 'Mesh';
        if (!isHairOrHat) {
          sculptArchetypeGeometry(mesh, archetype, headPivotY);
        }
      }

      // Clone material so each rig instance can be disposed/tinted safely without mutating cache
      const srcMat = mesh.material;
      if (srcMat && !Array.isArray(srcMat)) {
        const clonedMat = srcMat.clone() as THREE.MeshStandardMaterial;
        const matName = clonedMat.name || mesh.name;

        // Sanitize all embedded PBR maps and sharpen valid power-of-two maps at grazing angles
        const maps = [
          clonedMat.map,
          clonedMat.normalMap,
          clonedMat.roughnessMap,
          clonedMat.metalnessMap,
          clonedMat.emissiveMap,
          clonedMat.aoMap,
          clonedMat.bumpMap,
          clonedMat.alphaMap,
        ];
        for (const tex of maps) {
          sanitizeTextureForWebGL(tex, maxAnisotropy);
        }

        if (matName.includes('Skin') || matName.includes('Body')) {
          clonedMat.roughness = Math.max(0.46, clonedMat.roughness || 0.56);
          clonedMat.metalness = 0.0;
          clonedMat.envMapIntensity = 0.85;
          if (archetype && mesh.name === 'Wolf3D_Head') {
            const customProfile =
              skin.skinTone !== archetype.skinTintHex
                ? { ...archetype, skinTintHex: skin.skinTone }
                : archetype;
            clonedMat.map = buildCustomFaceTexture(clonedMat.map, customProfile, maxAnisotropy);
            clonedMat.color.setHex(0xffffff);
            clonedMat.needsUpdate = true;
          } else if (archetype && archetype.is2DStyle) {
            clonedMat.map = null;
            clonedMat.color.setHex(skin.skinTone);
            clonedMat.needsUpdate = true;
          } else if (!isUntouchedDefault && !activeOutfit) {
            clonedMat.color.copy(skinTint);
          }
          if (!archetype?.is2DStyle && !isUntouchedModiNew) {
            applyGltfSkinSubsurface(
              clonedMat,
              skinUniforms,
              `legends_gltf_sss_${matName}_v1`
            );
          }
        } else if (matName.includes('Eye')) {
          if (!isUntouchedModiNew) {
            clonedMat.roughness = 0.08;
            clonedMat.metalness = 0.04;
            clonedMat.envMapIntensity = 1.35;
          }
          if (archetype) {
            clonedMat.map = buildCustomEyeTexture(archetype, maxAnisotropy);
            clonedMat.color.setHex(0xffffff);
            clonedMat.needsUpdate = true;
          }
        } else if (matName.includes('Hair') || mesh.name.includes('Hair')) {
          clonedMat.roughness = 0.62;
          clonedMat.metalness = 0.04;
          clonedMat.envMapIntensity = 0.9;
          if (!isUntouchedFemaleDefault && !activeOutfit) {
            clonedMat.color.copy(hairTint);
          }
          if (activeOutfit?.hideHair || archetype) {
            mesh.visible = false;
          }
        } else if (matName.includes('Beard') || mesh.name.includes('Beard')) {
          clonedMat.roughness = 0.78;
          clonedMat.envMapIntensity = 0.75;
          if (!isUntouchedMaleDefault && !activeOutfit) {
            clonedMat.color.copy(hairTint);
          }
          if (archetype?.hideBuiltInBeard || activeOutfit?.hideHair) {
            mesh.visible = false;
          }
        } else if (matName.includes('Outfit_Top') || mesh.name.includes('Outfit_Top')) {
          if (activeOutfit) {
            clonedMat.roughness = activeOutfit.roughness;
            clonedMat.metalness = activeOutfit.metalness;
            clonedMat.envMapIntensity = 1.15 + activeOutfit.metalness * 0.45;
            if (outfitTextures) {
              clonedMat.map = outfitTextures.albedo;
              clonedMat.color.setHex(0xffffff);
              if (outfitTextures.emissive && activeOutfit.emissiveColor !== undefined) {
                clonedMat.emissive.setHex(0xffffff);
                clonedMat.emissiveMap = outfitTextures.emissive;
                clonedMat.emissiveIntensity = Math.max(0.45, activeOutfit.emissiveIntensity ?? 0.85);
              } else {
                clonedMat.emissive.setHex(0x000000);
                clonedMat.emissiveIntensity = 0;
              }
            } else {
              clonedMat.color.setHex(activeOutfit.jacketColor);
            }
            clonedMat.needsUpdate = true;
          } else if (archetype) {
            clonedMat.roughness = Math.max(0.36, 0.74 - effectiveMetalness * 0.35);
            clonedMat.metalness = effectiveMetalness * 0.65;
            clonedMat.map = buildCustomOutfitTopTexture(
              clonedMat.map,
              archetype,
              effectiveJacketHex,
              effectiveAccentHex,
              maxAnisotropy
            );
            clonedMat.color.setHex(0xffffff);
            clonedMat.needsUpdate = true;
          } else {
            clonedMat.roughness = Math.max(
              0.32,
              Math.min(0.88, (clonedMat.roughness || 0.78) - effectiveMetalness * 0.4)
            );
            clonedMat.metalness = Math.max(clonedMat.metalness || 0, effectiveMetalness * 0.7);
            clonedMat.envMapIntensity = 1.0 + effectiveMetalness * 0.35;
            if (isUntouchedMaleDefault) {
              // Subtle warm earthy tint on the tailored jacket for jungle temple realism (100% preserved default)
              clonedMat.color.setHex(0xdfd3c4);
            } else if (!isUntouchedFemaleDefault) {
              clonedMat.color.copy(jacketTint);
              if (skin.emissiveColor !== undefined) {
                clonedMat.emissive.setHex(skin.emissiveColor);
                clonedMat.emissiveIntensity = 0.14;
              }
            }
          }
        } else if (matName.includes('Outfit_Bottom') || mesh.name.includes('Outfit_Bottom')) {
          if (activeOutfit) {
            clonedMat.roughness = Math.min(0.9, activeOutfit.roughness + 0.14);
            clonedMat.metalness = Math.min(0.85, activeOutfit.metalness * 0.65);
            clonedMat.envMapIntensity = 1.05 + activeOutfit.metalness * 0.25;
            clonedMat.color.setHex(activeOutfit.pantsColor).lerp(new THREE.Color(0xffffff), 0.12);
            if (activeOutfit.emissiveColor !== undefined && (activeOutfit.emissiveIntensity ?? 0) >= 0.7) {
              clonedMat.emissive.setHex(activeOutfit.emissiveColor);
              clonedMat.emissiveIntensity = 0.12;
            }
            clonedMat.needsUpdate = true;
          } else {
            clonedMat.roughness = Math.max(0.55, clonedMat.roughness || 0.84);
            clonedMat.metalness = Math.max(clonedMat.metalness || 0, effectiveMetalness * 0.35);
            clonedMat.envMapIntensity = 0.9;
            if (archetype?.is2DStyle) {
              clonedMat.map = null;
              clonedMat.color.setHex(effectivePantsHex);
              clonedMat.needsUpdate = true;
            } else if (!isUntouchedDefault) {
              clonedMat.color.copy(pantsTint);
            }
          }
        } else if (matName.includes('Outfit_Footwear') || mesh.name.includes('Outfit_Footwear')) {
          if (activeOutfit) {
            clonedMat.roughness = Math.max(0.24, activeOutfit.roughness);
            clonedMat.metalness = Math.max(0.2, activeOutfit.metalness * 0.75);
            clonedMat.envMapIntensity = 1.1;
            clonedMat.color.setHex(activeOutfit.bootsColor).lerp(new THREE.Color(0xffffff), 0.14);
            clonedMat.needsUpdate = true;
          } else {
            clonedMat.roughness = Math.max(0.38, (clonedMat.roughness || 0.62) - effectiveMetalness * 0.2);
            clonedMat.metalness = Math.max(clonedMat.metalness || 0, effectiveMetalness * 0.45);
            clonedMat.envMapIntensity = 1.0;
            if (archetype?.is2DStyle) {
              clonedMat.map = null;
              clonedMat.color.setHex(effectiveBootsHex);
              clonedMat.needsUpdate = true;
            } else if (!isUntouchedDefault) {
              clonedMat.color.copy(bootsTint);
            }
          }
        } else if (matName.includes('Headwear') || mesh.name.includes('Headwear') || mesh.name === 'Mesh') {
          clonedMat.roughness = Math.max(0.68, clonedMat.roughness || 0.82);
          clonedMat.envMapIntensity = 0.85;
          if (!isUntouchedDefault) {
            clonedMat.color.copy(jacketTint);
          }
          // Only show built-in GLB explorer hat when effectiveHeadwear is 'default_hat'
          if (effectiveHeadwear !== 'default_hat') {
            mesh.visible = false;
          }
        } else {
          clonedMat.envMapIntensity = 0.9;
        }

        if (archetype?.is2DStyle && toonGradient && mesh.visible) {
          const toonMat = new THREE.MeshToonMaterial({
            color: clonedMat.color,
            map: clonedMat.map,
            gradientMap: toonGradient,
            emissive: clonedMat.emissive,
            emissiveMap: clonedMat.emissiveMap,
            emissiveIntensity: clonedMat.emissiveIntensity,
          });
          clonedMat.dispose();
          mesh.material = toonMat;

          const skipOutline =
            matName.includes('Eye') ||
            mesh.name === 'EyeLeft' ||
            mesh.name === 'EyeRight' ||
            mesh.name === 'Wolf3D_Teeth';
          if (!skipOutline && inkOutlineMat) {
            meshesToOutline.push(mesh);
          }
        } else {
          mesh.material = clonedMat;
        }
      }
    }
  });

  if (inkOutlineMat && meshesToOutline.length > 0) {
    for (const m of meshesToOutline) {
      attachOutlineClone(m, inkOutlineMat);
    }
  }

  if (archetype) {
    clonedModel.scale.set(
      archetype.bodyScale[0],
      archetype.bodyScale[1],
      archetype.bodyScale[2]
    );
  }

  // Ground alignment: measure actual shoe outsole bottom and rest flush at y = 0.000
  // Measured BEFORE attaching capes/accessories so ground height stays exact across all characters & outfits
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clonedModel);
  if (Number.isFinite(box.min.y)) {
    clonedModel.position.y -= box.min.y;
  }

  const hips = boneMap.Hips || new THREE.Bone();
  const chest = boneMap.Spine2 || boneMap.Spine1 || boneMap.Spine || hips;
  const head = boneMap.Head || chest;
  const skeleton = mainSkeleton || new THREE.Skeleton(Object.values(boneMap));

  // Attach distinct 3D headwear, armor overlays, back accessories, boot overlays,
  // plus custom archetype hairstyles, sculpted outfits, and premium wardrobe pieces.
  // Skipped completely when rendering the untouched default male or female explorer.
  if (!isUntouchedDefault) {
    let attachedArchetypeHair = false;
    if (archetype && !activeOutfit?.hideHair && effectiveHeadwear !== 'default_hat') {
      const keepHairProfile =
        skin.hairColor !== archetype.hairColors.main
          ? {
              ...archetype,
              hairColors: {
                ...archetype.hairColors,
                main: skin.hairColor,
              },
            }
          : archetype;
      attachArchetypeHair(
        head,
        archetype.gender === 'male',
        keepHairProfile,
        toonGradient,
        inkOutlineMat
      );
      attachedArchetypeHair = true;
    }

    if (archetype && !activeOutfit && !hasCustomOverrides(customization)) {
      attachArchetypeOutfitDetails(
        boneMap,
        archetype,
        {
          jacket: effectiveJacketHex,
          pants: effectivePantsHex,
          accent: effectiveAccentHex,
          pack: effectivePackHex,
        },
        toonGradient,
        inkOutlineMat
      );
    }

    const gearParams: GearStyleParams = {
      headwear: effectiveHeadwear,
      accessory: effectiveAccessory,
      armorOverlay: effectiveArmor,
      bootStyle: effectiveBootStyle,
      primaryColor: effectiveJacketHex,
      secondaryColor: effectivePantsHex,
      accentColor: effectiveAccentHex,
      packColor: effectivePackHex,
      bootsColor: effectiveBootsHex,
      hairColor: skin.hairColor,
      capeColor: effectiveCapeHex,
      metalness: effectiveMetalness,
      emissiveColor: effectiveEmissiveHex,
      hasBuiltInHair: (hasBuiltInHair && !activeOutfit?.hideHair) || attachedArchetypeHair,
    };
    attachHeadwear(head, gearParams);
    attachArmorOverlay(boneMap, gearParams);
    attachAccessory(boneMap, gearParams);
    attachBootOverlay(boneMap, gearParams);

    if (activeOutfit) {
      attachGauntlets(boneMap, activeOutfit);
      attachOutfitBelt(boneMap, activeOutfit);
      attachOutfitAura(boneMap, activeOutfit);
    }
  }

  // Attach gameplay glider wings to upper back (Spine2)
  const gliderWings = new THREE.Group();
  gliderWings.position.set(0, 0.14, -0.18);
  gliderWings.scale.setScalar(0.001);
  gliderWings.visible = false;
  chest.add(gliderWings);

  const wingSparMat = new THREE.MeshStandardMaterial({
    color: 0x3b2517,
    roughness: 0.65,
    metalness: 0.15,
  });
  const wingSpar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.35, 10), wingSparMat);
  wingSpar.rotation.z = Math.PI / 2;
  gliderWings.add(wingSpar);

  const wingClothMat = new THREE.MeshStandardMaterial({
    color: 0xe6d4ab,
    roughness: 0.74,
    side: THREE.DoubleSide,
  });
  for (const side of [-1, 1]) {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.lineTo(side * 1.15, 0.18);
    wingShape.quadraticCurveTo(side * 0.72, 0.62, 0, 0.48);
    wingShape.closePath();
    const wingGeo = new THREE.ShapeGeometry(wingShape, 8);
    wingGeo.rotateX(Math.PI / 2);
    gliderWings.add(new THREE.Mesh(wingGeo, wingClothMat));
  }

  // Contact shadow & power-up visual auras attached to root (stay level during banking)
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

  const emptyGroup = new THREE.Group();
  const rig: PlayerRig = {
    root,
    modelPivot,
    isGltfHuman: true,
    headMesh,
    skeleton,
    bones: boneMap,
    anatomyGroups: {
      head: emptyGroup,
      torso: emptyGroup,
      leftArm: emptyGroup,
      rightArm: emptyGroup,
      leftLeg: emptyGroup,
      rightLeg: emptyGroup,
    },
    skinUniforms,
    hips,
    chest,
    head,
    gliderWings,
    shieldDome,
    magnetRing,
    speedAura,
    contactShadow,
  };

  return { rig, clips: assets.clips };
}
