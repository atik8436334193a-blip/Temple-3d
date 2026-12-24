import * as THREE from 'three';
import {
  AccessoryStyle,
  ArmorOverlayStyle,
  BootOverlayStyle,
  HeadwearStyle,
} from '../types/game';

export interface GearStyleParams {
  headwear: HeadwearStyle;
  accessory: AccessoryStyle;
  armorOverlay: ArmorOverlayStyle;
  bootStyle: BootOverlayStyle;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  packColor: number;
  bootsColor: number;
  hairColor: number;
  capeColor?: number;
  metalness: number;
  emissiveColor?: number;
  hasBuiltInHair?: boolean;
}

function makeMat(
  color: number,
  options: {
    roughness?: number;
    metalness?: number;
    emissive?: number;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
  } = {}
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: options.roughness ?? 0.62,
    metalness: options.metalness ?? 0.12,
    emissive: options.emissive !== undefined ? new THREE.Color(options.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: options.emissiveIntensity ?? 0,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    side: options.side ?? THREE.FrontSide,
    envMapIntensity: 1.05,
  });
}

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos?: [number, number, number],
  rot?: [number, number, number],
  scale?: [number, number, number]
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addSculptedHairCap(parent: THREE.Group, hairColor: number): void {
  const hairMat = makeMat(hairColor, { roughness: 0.78, metalness: 0.04 });
  // Main cranial hair cap contoured over skull (avoids clipping face at +Z)
  addMesh(
    parent,
    new THREE.SphereGeometry(0.108, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
    [0, 0.122, -0.004],
    [-0.18, 0, 0],
    [0.98, 0.96, 1.08]
  );
  // Textured front sweep
  addMesh(
    parent,
    new THREE.BoxGeometry(0.14, 0.036, 0.08),
    hairMat,
    [0, 0.182, 0.056],
    [0.24, 0.08, -0.05]
  );
  // Back hair taper
  addMesh(
    parent,
    new THREE.CylinderGeometry(0.095, 0.082, 0.095, 14, 1, false, Math.PI * 0.6, Math.PI * 0.8),
    hairMat,
    [0, 0.1, -0.028]
  );
}

/**
 * Builds distinct 3D headwear meshes attached directly to the GLB Head bone.
 * When style === 'default_hat', the GLB's built-in Wolf3D_Headwear remains visible and nothing extra is attached.
 */
export function attachHeadwear(
  headBone: THREE.Bone,
  params: GearStyleParams
): THREE.Group | null {
  if (params.headwear === 'default_hat') return null;

  const group = new THREE.Group();
  group.name = `CustomHeadwear_${params.headwear}`;
  headBone.add(group);

  const primaryMat = makeMat(params.primaryColor, {
    roughness: Math.max(0.28, 0.74 - params.metalness * 0.4),
    metalness: Math.min(0.85, params.metalness),
  });
  const accentMat = makeMat(params.accentColor, {
    roughness: 0.34,
    metalness: Math.max(0.45, params.metalness),
  });
  const metalMat = makeMat(params.accentColor, { roughness: 0.26, metalness: 0.82 });
  const darkMat = makeMat(0x1b1d22, { roughness: 0.55, metalness: 0.25 });
  const glowColor = params.emissiveColor ?? params.accentColor;
  const glowMat = makeMat(glowColor, {
    roughness: 0.2,
    metalness: 0.2,
    emissive: glowColor,
    emissiveIntensity: 1.55,
  });

  switch (params.headwear) {
    case 'none': {
      if (!params.hasBuiltInHair) {
        addSculptedHairCap(group, params.hairColor);
      }
      break;
    }

    case 'pith_helmet': {
      const corkMat = makeMat(0xd6c79c, { roughness: 0.78, metalness: 0.05 });
      addMesh(group, new THREE.SphereGeometry(0.125, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), corkMat, [0, 0.145, 0.002], [0, 0, 0], [1.0, 0.96, 1.12]);
      addMesh(group, new THREE.CylinderGeometry(0.168, 0.182, 0.02, 20), corkMat, [0, 0.146, 0.008], [0.06, 0, 0], [0.95, 1, 1.12]);
      addMesh(group, new THREE.CylinderGeometry(0.128, 0.13, 0.026, 18), accentMat, [0, 0.16, 0.002], [0, 0, 0], [1.0, 1, 1.1]);
      addMesh(group, new THREE.SphereGeometry(0.022, 10, 8), accentMat, [0, 0.265, 0.002]);
      break;
    }

    case 'ranger_hood':
    case 'mystic_hood': {
      const isMystic = params.headwear === 'mystic_hood';
      const hoodMat = makeMat(params.primaryColor, { roughness: 0.82, metalness: 0.06, side: THREE.DoubleSide });
      addMesh(group, new THREE.SphereGeometry(0.136, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), hoodMat, [0, 0.125, -0.012], [-0.2, 0, 0], [1.02, 1.04, 1.15]);
      // Pointed hood peak at back
      addMesh(group, new THREE.ConeGeometry(0.105, 0.17, 12), hoodMat, [0, 0.165, -0.115], [-1.12, 0, 0]);
      // Hood cowl trim
      addMesh(group, new THREE.TorusGeometry(0.116, 0.016, 10, 22, Math.PI * 1.35), isMystic ? glowMat : accentMat, [0, 0.115, 0.062], [0.15, 0, -Math.PI * 0.18]);
      break;
    }

    case 'boonie_hat': {
      const clothMat = makeMat(params.primaryColor, { roughness: 0.86, metalness: 0.02 });
      addMesh(group, new THREE.CylinderGeometry(0.112, 0.122, 0.088, 18), clothMat, [0, 0.182, 0]);
      addMesh(group, new THREE.CylinderGeometry(0.185, 0.195, 0.014, 22), clothMat, [0, 0.145, 0], [0.04, 0, 0], [1.0, 1, 1.08]);
      addMesh(group, new THREE.TorusGeometry(0.12, 0.011, 8, 18), accentMat, [0, 0.158, 0], [Math.PI / 2, 0, 0]);
      break;
    }

    case 'bronze_helm':
    case 'jade_horned_helm': {
      const isHorned = params.headwear === 'jade_horned_helm';
      const helmMat = makeMat(isHorned ? params.primaryColor : params.accentColor, { roughness: 0.3, metalness: 0.78 });
      addMesh(group, new THREE.SphereGeometry(0.126, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), helmMat, [0, 0.132, 0], [0, 0, 0], [1.02, 1.04, 1.08]);
      // Forehead crest & nose guard
      addMesh(group, new THREE.TorusGeometry(0.124, 0.014, 8, 22), metalMat, [0, 0.142, 0], [Math.PI / 2, 0, 0]);
      addMesh(group, new THREE.BoxGeometry(0.022, 0.08, 0.018), metalMat, [0, 0.105, 0.122]);
      // Side cheek guards
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.BoxGeometry(0.018, 0.088, 0.068), helmMat, [s * 0.115, 0.08, 0.02], [0, 0, s * -0.14]);
      }
      if (isHorned) {
        // Curved temple horns
        for (const s of [-1, 1]) {
          addMesh(group, new THREE.ConeGeometry(0.022, 0.14, 10), metalMat, [s * 0.145, 0.215, 0.01], [0.15, 0, s * -0.68]);
        }
        addMesh(group, new THREE.OctahedronGeometry(0.026, 0), glowMat, [0, 0.172, 0.12]);
      } else {
        // Raised temple crest fin
        addMesh(group, new THREE.BoxGeometry(0.024, 0.072, 0.2), accentMat, [0, 0.255, -0.01]);
      }
      break;
    }

    case 'stealth_cowl': {
      addMesh(group, new THREE.SphereGeometry(0.124, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.6), darkMat, [0, 0.125, -0.005], [-0.12, 0, 0], [1.0, 1.02, 1.08]);
      // Lower face stealth mask
      addMesh(group, new THREE.CylinderGeometry(0.095, 0.082, 0.078, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9), darkMat, [0, 0.048, 0.018]);
      // Tactical brow band + glowing optics
      addMesh(group, new THREE.BoxGeometry(0.165, 0.026, 0.032), primaryMat, [0, 0.132, 0.105]);
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.BoxGeometry(0.034, 0.012, 0.016), glowMat, [s * 0.036, 0.105, 0.114]);
      }
      break;
    }

    case 'cyber_visor': {
      if (!params.hasBuiltInHair) addSculptedHairCap(group, params.hairColor);
      // Wrap-around glowing cyberpunk visor
      addMesh(group, new THREE.CylinderGeometry(0.114, 0.114, 0.044, 22, 1, true, -Math.PI * 0.42, Math.PI * 0.84), glowMat, [0, 0.104, 0.014]);
      addMesh(group, new THREE.TorusGeometry(0.112, 0.01, 8, 22), darkMat, [0, 0.116, 0.005], [Math.PI / 2, 0, 0]);
      // Side cyber ear modules
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.CylinderGeometry(0.028, 0.028, 0.022, 12), darkMat, [s * 0.112, 0.1, 0], [0, 0, Math.PI / 2]);
        addMesh(group, new THREE.TorusGeometry(0.02, 0.005, 8, 14), glowMat, [s * 0.124, 0.1, 0], [0, Math.PI / 2, 0]);
      }
      break;
    }

    case 'cyber_helm': {
      const shellMat = makeMat(params.primaryColor, { roughness: 0.25, metalness: 0.7 });
      addMesh(group, new THREE.SphereGeometry(0.132, 20, 16), shellMat, [0, 0.118, 0.005], [0, 0, 0], [0.98, 1.04, 1.1]);
      // Glowing T-visor
      addMesh(group, new THREE.CylinderGeometry(0.132, 0.132, 0.042, 20, 1, true, -Math.PI * 0.36, Math.PI * 0.72), glowMat, [0, 0.108, 0.014]);
      // Twin telemetry antennae
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.CylinderGeometry(0.006, 0.009, 0.13, 8), darkMat, [s * 0.116, 0.2, -0.02], [-0.25, 0, s * -0.15]);
        addMesh(group, new THREE.SphereGeometry(0.012, 8, 8), glowMat, [s * 0.126, 0.262, -0.036]);
      }
      break;
    }

    case 'desert_turban': {
      const wrapMat = makeMat(params.primaryColor, { roughness: 0.85, metalness: 0.02 });
      const bandMat = makeMat(params.accentColor, { roughness: 0.55, metalness: 0.22 });
      addMesh(group, new THREE.TorusGeometry(0.105, 0.036, 12, 22), wrapMat, [0, 0.165, 0], [Math.PI / 2 + 0.1, 0, 0]);
      addMesh(group, new THREE.TorusGeometry(0.095, 0.03, 10, 20), wrapMat, [0, 0.205, -0.004], [Math.PI / 2 - 0.08, 0, 0]);
      addMesh(group, new THREE.SphereGeometry(0.115, 16, 12), wrapMat, [0, 0.17, -0.006], [0, 0, 0], [1, 0.75, 1.04]);
      // Gold jewel brooch on front
      addMesh(group, new THREE.OctahedronGeometry(0.022, 0), bandMat, [0, 0.175, 0.13]);
      // Flowing tail down back of neck
      addMesh(group, new THREE.BoxGeometry(0.11, 0.18, 0.024), wrapMat, [0, 0.06, -0.125], [0.22, 0, 0]);
      break;
    }

    case 'sun_crown':
    case 'royal_coronet': {
      if (!params.hasBuiltInHair) addSculptedHairCap(group, params.hairColor);
      const isSun = params.headwear === 'sun_crown';
      const goldMat = makeMat(0xf2c64d, { roughness: 0.22, metalness: 0.88 });
      const gemMat = makeMat(isSun ? 0xff4c38 : 0x38bdf8, {
        roughness: 0.15,
        metalness: 0.2,
        emissive: isSun ? 0xff4c38 : 0x38bdf8,
        emissiveIntensity: 0.7,
      });
      addMesh(group, new THREE.CylinderGeometry(0.118, 0.112, 0.042, 20, 1, true), goldMat, [0, 0.172, 0.004]);
      const spikeCount = isSun ? 9 : 7;
      for (let i = 0; i < spikeCount; i++) {
        const ang = (i / spikeCount) * Math.PI * 2;
        const h = i === 0 ? 0.082 : isSun ? 0.06 : 0.052;
        addMesh(
          group,
          new THREE.ConeGeometry(0.015, h, 4),
          goldMat,
          [Math.sin(ang) * 0.114, 0.194 + h * 0.45, Math.cos(ang) * 0.114 + 0.004],
          [0, ang, 0]
        );
      }
      addMesh(group, new THREE.OctahedronGeometry(0.02, 0), gemMat, [0, 0.182, 0.124]);
      break;
    }

    case 'parka_hood': {
      const shellMat = makeMat(params.primaryColor, { roughness: 0.72, metalness: 0.05 });
      const furMat = makeMat(0xebe7df, { roughness: 0.94, metalness: 0.0 });
      addMesh(group, new THREE.SphereGeometry(0.142, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.64), shellMat, [0, 0.128, -0.016], [-0.22, 0, 0], [1.06, 1.05, 1.15]);
      // Thick white fur trim ring around face
      addMesh(group, new THREE.TorusGeometry(0.128, 0.028, 12, 24), furMat, [0, 0.115, 0.068], [0.16, 0, 0]);
      break;
    }

    case 'ushanka': {
      const furMat = makeMat(0x52453b, { roughness: 0.92, metalness: 0.0 });
      addMesh(group, new THREE.CylinderGeometry(0.126, 0.132, 0.11, 18), primaryMat, [0, 0.178, 0]);
      // Thick front fur cuff
      addMesh(group, new THREE.BoxGeometry(0.165, 0.085, 0.052), furMat, [0, 0.178, 0.112]);
      // Ear flaps
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.BoxGeometry(0.042, 0.14, 0.082), furMat, [s * 0.128, 0.105, 0.005], [0, 0, s * -0.08]);
      }
      addMesh(group, new THREE.OctahedronGeometry(0.018, 0), accentMat, [0, 0.184, 0.14]);
      break;
    }

    case 'pirate_tricorne': {
      const feltMat = makeMat(0x211b19, { roughness: 0.78, metalness: 0.06 });
      const featherMat = makeMat(params.accentColor, { roughness: 0.55, metalness: 0.1 });
      addMesh(group, new THREE.CylinderGeometry(0.106, 0.116, 0.088, 16), feltMat, [0, 0.18, 0]);
      // 3-cornered upturned brim
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
        addMesh(
          group,
          new THREE.BoxGeometry(0.24, 0.072, 0.022),
          feltMat,
          [Math.sin(ang) * 0.125, 0.176, Math.cos(ang) * 0.125],
          [0.24, ang, 0]
        );
      }
      // Gold trim & plume feather
      addMesh(group, new THREE.TorusGeometry(0.115, 0.01, 8, 18), metalMat, [0, 0.155, 0], [Math.PI / 2, 0, 0]);
      addMesh(group, new THREE.ConeGeometry(0.025, 0.16, 8), featherMat, [0.115, 0.24, -0.02], [-0.3, 0, -0.45]);
      // Eye patch
      addMesh(group, new THREE.CylinderGeometry(0.022, 0.022, 0.008, 12), darkMat, [0.032, 0.092, 0.102], [Math.PI / 2, 0, 0]);
      break;
    }

    case 'pirate_bandana': {
      const clothMat = makeMat(params.primaryColor, { roughness: 0.8, metalness: 0.04 });
      addMesh(group, new THREE.SphereGeometry(0.116, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54), clothMat, [0, 0.132, 0], [0, 0, 0], [1.0, 0.95, 1.06]);
      addMesh(group, new THREE.TorusGeometry(0.112, 0.016, 8, 22), accentMat, [0, 0.145, 0], [Math.PI / 2 + 0.12, 0, 0]);
      // Knotted tails at back
      addMesh(group, new THREE.BoxGeometry(0.042, 0.14, 0.016), clothMat, [0.026, 0.1, -0.13], [0.42, 0, 0.25]);
      addMesh(group, new THREE.BoxGeometry(0.038, 0.12, 0.016), accentMat, [-0.022, 0.095, -0.128], [0.35, 0, -0.22]);
      break;
    }

    case 'samurai_kasa': {
      const bambooMat = makeMat(0xc8a463, { roughness: 0.82, metalness: 0.05 });
      addMesh(group, new THREE.ConeGeometry(0.285, 0.135, 24), bambooMat, [0, 0.215, 0]);
      addMesh(group, new THREE.TorusGeometry(0.284, 0.01, 8, 28), darkMat, [0, 0.148, 0], [Math.PI / 2, 0, 0]);
      addMesh(group, new THREE.SphereGeometry(0.032, 10, 8), accentMat, [0, 0.284, 0]);
      break;
    }

    case 'samurai_kabuto': {
      const lacquerMat = makeMat(params.primaryColor, { roughness: 0.26, metalness: 0.65 });
      addMesh(group, new THREE.SphereGeometry(0.13, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), lacquerMat, [0, 0.135, 0]);
      // Shikoro neck guard plates
      addMesh(group, new THREE.CylinderGeometry(0.132, 0.168, 0.095, 16, 1, true, Math.PI * 0.3, Math.PI * 1.4), lacquerMat, [0, 0.1, -0.01]);
      // Iconic golden crescent maedate crest
      addMesh(group, new THREE.TorusGeometry(0.088, 0.012, 8, 20, Math.PI * 1.15), metalMat, [0, 0.228, 0.105], [0, 0, Math.PI * 0.92]);
      break;
    }

    case 'knight_greathelm':
    case 'knight_plumed': {
      const steelMat = makeMat(0xbec8d4, { roughness: 0.24, metalness: 0.86 });
      const isPlumed = params.headwear === 'knight_plumed';
      if (isPlumed) {
        addMesh(group, new THREE.SphereGeometry(0.132, 20, 16), steelMat, [0, 0.12, 0.004], [0, 0, 0], [1.0, 1.05, 1.08]);
        // Visor slit
        addMesh(group, new THREE.BoxGeometry(0.14, 0.022, 0.04), darkMat, [0, 0.108, 0.12]);
        // Flowing royal plume
        const plumeMat = makeMat(params.accentColor, { roughness: 0.68, metalness: 0.08 });
        addMesh(group, new THREE.BoxGeometry(0.036, 0.11, 0.24), plumeMat, [0, 0.26, -0.035], [-0.18, 0, 0]);
        addMesh(group, new THREE.ConeGeometry(0.032, 0.14, 10), plumeMat, [0, 0.21, -0.17], [-1.3, 0, 0]);
      } else {
        // Bucket greathelm with golden cross
        addMesh(group, new THREE.CylinderGeometry(0.128, 0.132, 0.22, 18), steelMat, [0, 0.13, 0.004]);
        addMesh(group, new THREE.BoxGeometry(0.14, 0.018, 0.02), darkMat, [0, 0.112, 0.128]);
        addMesh(group, new THREE.BoxGeometry(0.145, 0.022, 0.016), metalMat, [0, 0.142, 0.132]);
        addMesh(group, new THREE.BoxGeometry(0.022, 0.165, 0.016), metalMat, [0, 0.118, 0.132]);
      }
      break;
    }

    case 'scientist_glasses': {
      if (!params.hasBuiltInHair) addSculptedHairCap(group, params.hairColor);
      const lensMat = makeMat(0x7be0ff, {
        roughness: 0.1,
        metalness: 0.2,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.78,
      });
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.TorusGeometry(0.028, 0.005, 8, 16), metalMat, [s * 0.035, 0.095, 0.106]);
        addMesh(group, new THREE.CircleGeometry(0.026, 14), lensMat, [s * 0.035, 0.095, 0.105]);
      }
      addMesh(group, new THREE.BoxGeometry(0.022, 0.006, 0.006), metalMat, [0, 0.096, 0.106]);
      // Side scanner headset
      addMesh(group, new THREE.BoxGeometry(0.022, 0.036, 0.052), darkMat, [-0.106, 0.095, 0.01]);
      addMesh(group, new THREE.SphereGeometry(0.01, 8, 8), glowMat, [-0.118, 0.095, 0.03]);
      break;
    }

    case 'aviator_goggles': {
      if (!params.hasBuiltInHair) addSculptedHairCap(group, params.hairColor);
      const strapMat = makeMat(0x4b321e, { roughness: 0.72, metalness: 0.08 });
      const lensMat = makeMat(0xffb84d, {
        roughness: 0.12,
        metalness: 0.4,
        emissive: 0xffa030,
        emissiveIntensity: 0.35,
      });
      addMesh(group, new THREE.TorusGeometry(0.112, 0.012, 8, 22), strapMat, [0, 0.155, 0.002], [Math.PI / 2 + 0.16, 0, 0]);
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.CylinderGeometry(0.032, 0.034, 0.032, 16), metalMat, [s * 0.04, 0.158, 0.105], [Math.PI / 2 - 0.18, 0, 0]);
        addMesh(group, new THREE.CylinderGeometry(0.026, 0.026, 0.035, 14), lensMat, [s * 0.04, 0.158, 0.106], [Math.PI / 2 - 0.18, 0, 0]);
      }
      break;
    }

    case 'cavalier_hat': {
      const feltMat = makeMat(params.primaryColor, { roughness: 0.78, metalness: 0.05 });
      const plumeMat = makeMat(params.accentColor, { roughness: 0.52, metalness: 0.12 });
      addMesh(group, new THREE.CylinderGeometry(0.105, 0.118, 0.105, 18), feltMat, [0, 0.19, 0]);
      addMesh(group, new THREE.CylinderGeometry(0.21, 0.215, 0.014, 24), feltMat, [0, 0.148, 0], [0.06, 0, 0.16]);
      addMesh(group, new THREE.TorusGeometry(0.118, 0.012, 8, 20), metalMat, [0, 0.16, 0], [Math.PI / 2, 0, 0]);
      // Sweeping cavalier plume
      addMesh(group, new THREE.ConeGeometry(0.03, 0.22, 10), plumeMat, [-0.115, 0.245, -0.02], [-0.45, 0, 0.55]);
      break;
    }

    case 'wizard_hat': {
      const hatMat = makeMat(params.primaryColor, { roughness: 0.76, metalness: 0.1 });
      addMesh(group, new THREE.CylinderGeometry(0.225, 0.235, 0.014, 24), hatMat, [0, 0.15, 0], [0.05, 0, 0]);
      addMesh(group, new THREE.ConeGeometry(0.122, 0.29, 18), hatMat, [0, 0.29, -0.018], [-0.16, 0, 0.05]);
      addMesh(group, new THREE.TorusGeometry(0.12, 0.015, 8, 20), glowMat, [0, 0.166, 0], [Math.PI / 2, 0, 0]);
      break;
    }

    case 'snapback_cap': {
      const capMat = makeMat(params.primaryColor, { roughness: 0.72, metalness: 0.05 });
      addMesh(group, new THREE.SphereGeometry(0.116, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), capMat, [0, 0.132, 0]);
      // Flat brim forward
      addMesh(group, new THREE.BoxGeometry(0.165, 0.012, 0.12), accentMat, [0, 0.14, 0.118], [0.06, 0, 0]);
      // Top button & front emblem
      addMesh(group, new THREE.SphereGeometry(0.014, 8, 8), accentMat, [0, 0.248, 0]);
      addMesh(group, new THREE.BoxGeometry(0.044, 0.03, 0.012), accentMat, [0, 0.172, 0.112]);
      break;
    }

    case 'street_beanie': {
      const knitMat = makeMat(params.primaryColor, { roughness: 0.92, metalness: 0.0 });
      addMesh(group, new THREE.SphereGeometry(0.118, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), knitMat, [0, 0.138, -0.008], [-0.14, 0, 0], [1.0, 1.12, 1.06]);
      addMesh(group, new THREE.TorusGeometry(0.112, 0.022, 10, 22), accentMat, [0, 0.145, -0.002], [Math.PI / 2 + 0.12, 0, 0]);
      break;
    }

    case 'phoenix_crown':
    case 'astral_diadem': {
      if (!params.hasBuiltInHair) addSculptedHairCap(group, params.hairColor);
      const isPhoenix = params.headwear === 'phoenix_crown';
      const crownMat = makeMat(isPhoenix ? 0xf5b841 : 0xcbd5e1, { roughness: 0.2, metalness: 0.9 });
      addMesh(group, new THREE.TorusGeometry(0.116, 0.012, 8, 24), crownMat, [0, 0.162, 0.004], [Math.PI / 2 + 0.1, 0, 0]);
      // Winged/celestial crest flares
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.ConeGeometry(0.022, 0.13, 4), crownMat, [s * 0.118, 0.205, 0.02], [-0.25, 0, s * -0.58]);
        addMesh(group, new THREE.ConeGeometry(0.016, 0.1, 4), glowMat, [s * 0.135, 0.18, -0.02], [-0.4, 0, s * -0.82]);
      }
      addMesh(group, new THREE.OctahedronGeometry(0.028, 0), glowMat, [0, 0.195, 0.116]);
      if (!isPhoenix) {
        // Floating astral ring above head
        addMesh(group, new THREE.TorusGeometry(0.135, 0.008, 8, 28), glowMat, [0, 0.285, 0], [Math.PI / 2 - 0.12, 0, 0]);
      }
      break;
    }
  }

  return group;
}

/**
 * Attaches torso/shoulder/collar 3D armor & outfit overlays onto Spine2 so silhouettes
 * are genuinely distinct across categories (pauldrons, capes, harnesses, fur collars, cyber cores, etc.).
 */
export function attachArmorOverlay(
  boneMap: Record<string, THREE.Bone>,
  params: GearStyleParams
): THREE.Group | null {
  if (params.armorOverlay === 'none') return null;

  const chest = boneMap.Spine2 || boneMap.Spine1 || boneMap.Spine;
  if (!chest) return null;

  const group = new THREE.Group();
  group.name = `CustomArmor_${params.armorOverlay}`;
  chest.add(group);

  const primaryMat = makeMat(params.primaryColor, {
    roughness: Math.max(0.24, 0.72 - params.metalness * 0.42),
    metalness: Math.min(0.85, params.metalness),
  });
  const accentMat = makeMat(params.accentColor, { roughness: 0.32, metalness: Math.max(0.5, params.metalness) });
  const leatherMat = makeMat(0x4a301c, { roughness: 0.74, metalness: 0.08 });
  const darkMat = makeMat(0x1b1e24, { roughness: 0.5, metalness: 0.35 });
  const glowColor = params.emissiveColor ?? params.accentColor;
  const glowMat = makeMat(glowColor, {
    roughness: 0.2,
    metalness: 0.2,
    emissive: glowColor,
    emissiveIntensity: 1.5,
  });

  switch (params.armorOverlay) {
    case 'field_harness': {
      // Crossed leather expedition bandolier + brass compass buckle
      addMesh(group, new THREE.BoxGeometry(0.044, 0.34, 0.245), leatherMat, [0.02, 0.03, 0], [0, 0, 0.62]);
      addMesh(group, new THREE.BoxGeometry(0.044, 0.34, 0.245), leatherMat, [-0.02, 0.03, 0], [0, 0, -0.62]);
      addMesh(group, new THREE.CylinderGeometry(0.032, 0.032, 0.02, 14), accentMat, [0, 0.04, 0.132], [Math.PI / 2, 0, 0]);
      break;
    }

    case 'camo_wraps': {
      const leafMat = makeMat(0x2f5932, { roughness: 0.86, metalness: 0.02 });
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.SphereGeometry(0.085, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), leafMat, [s * 0.195, 0.125, 0], [0, 0, s * -0.45], [1.1, 0.8, 1.1]);
      }
      addMesh(group, new THREE.BoxGeometry(0.048, 0.33, 0.24), leatherMat, [0, 0.02, 0], [0, 0, 0.58]);
      break;
    }

    case 'bronze_pauldrons':
    case 'knight_plate':
    case 'samurai_cuirass': {
      const isKnight = params.armorOverlay === 'knight_plate';
      const isSamurai = params.armorOverlay === 'samurai_cuirass';
      const plateMat = isKnight
        ? makeMat(0xbcc6d2, { roughness: 0.24, metalness: 0.86 })
        : makeMat(isSamurai ? params.primaryColor : params.accentColor, {
            roughness: 0.28,
            metalness: 0.78,
          });
      // Sculpted shoulder pauldrons
      for (const s of [-1, 1]) {
        if (isSamurai) {
          // Layered rectangular samurai sode shoulder plates
          addMesh(group, new THREE.BoxGeometry(0.095, 0.14, 0.15), plateMat, [s * 0.225, 0.095, 0], [0, 0, s * -0.25]);
          addMesh(group, new THREE.BoxGeometry(0.102, 0.022, 0.156), accentMat, [s * 0.228, 0.135, 0], [0, 0, s * -0.25]);
        } else {
          addMesh(group, new THREE.SphereGeometry(0.098, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), plateMat, [s * 0.205, 0.12, 0], [0, 0, s * -0.42], [1.15, 0.9, 1.12]);
          addMesh(group, new THREE.TorusGeometry(0.092, 0.012, 8, 18), accentMat, [s * 0.205, 0.11, 0], [Math.PI / 2, s * 0.42, 0]);
        }
      }
      // Front breastplate shield crest
      addMesh(group, new THREE.BoxGeometry(0.24, 0.22, 0.055), plateMat, [0, 0.04, 0.115]);
      addMesh(group, new THREE.OctahedronGeometry(0.032, 0), accentMat, [0, 0.06, 0.15]);
      break;
    }

    case 'stealth_pads': {
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.BoxGeometry(0.088, 0.065, 0.12), darkMat, [s * 0.2, 0.13, 0], [0, 0, s * -0.32]);
        addMesh(group, new THREE.BoxGeometry(0.072, 0.012, 0.1), glowMat, [s * 0.205, 0.162, 0], [0, 0, s * -0.32]);
      }
      addMesh(group, new THREE.BoxGeometry(0.18, 0.16, 0.04), darkMat, [0, 0.04, 0.115]);
      break;
    }

    case 'desert_scarf': {
      const scarfMat = makeMat(params.accentColor, { roughness: 0.85, metalness: 0.02 });
      addMesh(group, new THREE.TorusGeometry(0.122, 0.036, 10, 22), scarfMat, [0, 0.165, 0.005], [Math.PI / 2 + 0.14, 0, 0]);
      // Draped front scarf end
      addMesh(group, new THREE.BoxGeometry(0.095, 0.24, 0.024), scarfMat, [0.05, 0.03, 0.135], [-0.08, 0, -0.14]);
      break;
    }

    case 'royal_mantle':
    case 'legend_mantle': {
      const isLegend = params.armorOverlay === 'legend_mantle';
      const goldMat = makeMat(0xeab844, { roughness: 0.22, metalness: 0.86 });
      const velvetMat = makeMat(params.capeColor ?? params.primaryColor, { roughness: 0.78, metalness: 0.06 });
      addMesh(group, new THREE.TorusGeometry(0.155, 0.026, 10, 24), velvetMat, [0, 0.15, -0.01], [Math.PI / 2 + 0.15, 0, 0]);
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.SphereGeometry(0.085, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), goldMat, [s * 0.205, 0.13, 0], [0, 0, s * -0.38], [1.15, 0.85, 1.05]);
      }
      addMesh(group, new THREE.OctahedronGeometry(0.03, 0), isLegend ? glowMat : goldMat, [0, 0.13, 0.135]);
      break;
    }

    case 'cyber_core': {
      addMesh(group, new THREE.CylinderGeometry(0.056, 0.064, 0.028, 16), darkMat, [0, 0.055, 0.122], [Math.PI / 2, 0, 0]);
      addMesh(group, new THREE.CylinderGeometry(0.036, 0.036, 0.034, 16), glowMat, [0, 0.055, 0.125], [Math.PI / 2, 0, 0]);
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.BoxGeometry(0.09, 0.042, 0.115), darkMat, [s * 0.205, 0.135, 0], [0, 0, s * -0.3]);
        addMesh(group, new THREE.BoxGeometry(0.08, 0.012, 0.095), glowMat, [s * 0.208, 0.158, 0], [0, 0, s * -0.3]);
      }
      break;
    }

    case 'fur_collar': {
      const furMat = makeMat(0xedeae2, { roughness: 0.94, metalness: 0.0 });
      addMesh(group, new THREE.TorusGeometry(0.145, 0.042, 12, 24), furMat, [0, 0.158, -0.008], [Math.PI / 2 + 0.14, 0, 0]);
      break;
    }

    case 'pirate_sash': {
      const sashMat = makeMat(params.accentColor, { roughness: 0.72, metalness: 0.08 });
      addMesh(group, new THREE.BoxGeometry(0.058, 0.35, 0.245), sashMat, [0, 0.02, 0], [0, 0, -0.56]);
      // Gold epaulettes
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.BoxGeometry(0.092, 0.026, 0.075), accentMat, [s * 0.19, 0.155, 0], [0, 0, s * -0.22]);
      }
      break;
    }

    case 'lab_collar': {
      const collarMat = makeMat(0xeef3f8, { roughness: 0.65, metalness: 0.08 });
      addMesh(group, new THREE.TorusGeometry(0.132, 0.022, 10, 22), collarMat, [0, 0.155, 0.006], [Math.PI / 2 + 0.18, 0, 0]);
      // Glowing chest datapad badge
      addMesh(group, new THREE.BoxGeometry(0.068, 0.082, 0.022), darkMat, [0.065, 0.055, 0.126]);
      addMesh(group, new THREE.BoxGeometry(0.048, 0.042, 0.026), glowMat, [0.065, 0.064, 0.128]);
      break;
    }

    case 'mystic_stole': {
      const stoleMat = makeMat(params.accentColor, { roughness: 0.52, metalness: 0.35 });
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.BoxGeometry(0.058, 0.32, 0.024), stoleMat, [s * 0.082, 0.01, 0.125]);
      }
      addMesh(group, new THREE.TorusGeometry(0.126, 0.02, 10, 20), stoleMat, [0, 0.158, 0], [Math.PI / 2 + 0.12, 0, 0]);
      addMesh(group, new THREE.OctahedronGeometry(0.026, 0), glowMat, [0, 0.09, 0.135]);
      break;
    }

    case 'street_headphones': {
      addMesh(group, new THREE.TorusGeometry(0.116, 0.014, 8, 22, Math.PI * 1.25), darkMat, [0, 0.145, 0.02], [Math.PI / 2 + 0.32, 0, Math.PI * 0.88]);
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.CylinderGeometry(0.036, 0.036, 0.028, 16), primaryMat, [s * 0.095, 0.13, 0.085], [0, 0, Math.PI / 2]);
        addMesh(group, new THREE.TorusGeometry(0.028, 0.006, 8, 16), glowMat, [s * 0.11, 0.13, 0.085], [0, Math.PI / 2, 0]);
      }
      break;
    }
  }

  return group;
}

/**
 * Attaches signature back accessories (backpacks, quivers, shields, katanas, capes, jetpacks,
 * phoenix wings, astral halos) onto Spine2 so every character is unmistakable from the chase camera!
 */
export function attachAccessory(
  boneMap: Record<string, THREE.Bone>,
  params: GearStyleParams
): THREE.Group | null {
  if (params.accessory === 'none') return null;

  const chest = boneMap.Spine2 || boneMap.Spine1 || boneMap.Spine;
  if (!chest) return null;

  const group = new THREE.Group();
  group.name = `CustomAccessory_${params.accessory}`;
  // Position on the upper back (-Z in GLB character space)
  group.position.set(0, 0.04, -0.155);
  chest.add(group);

  const packMat = makeMat(params.packColor, { roughness: 0.72, metalness: 0.12 });
  const accentMat = makeMat(params.accentColor, { roughness: 0.32, metalness: Math.max(0.45, params.metalness) });
  const steelMat = makeMat(0xcbd5e1, { roughness: 0.24, metalness: 0.88 });
  const darkMat = makeMat(0x1b1e24, { roughness: 0.48, metalness: 0.38 });
  const woodMat = makeMat(0x6b4423, { roughness: 0.8, metalness: 0.04 });
  const glowColor = params.emissiveColor ?? params.accentColor;
  const glowMat = makeMat(glowColor, {
    roughness: 0.18,
    metalness: 0.25,
    emissive: glowColor,
    emissiveIntensity: 1.5,
  });

  switch (params.accessory) {
    case 'map_pack':
    case 'urban_pack':
    case 'treasure_satchel': {
      const isUrban = params.accessory === 'urban_pack';
      const isTreasure = params.accessory === 'treasure_satchel';
      addMesh(group, new THREE.BoxGeometry(0.24, 0.32, 0.12), packMat, [0, 0, -0.04]);
      addMesh(group, new THREE.BoxGeometry(0.2, 0.14, 0.05), accentMat, [0, -0.05, -0.11]);
      if (!isUrban) {
        // Rolled canvas map or rope coil strapped across top
        const rollMat = makeMat(isTreasure ? 0xf2c64d : 0xe4d5b4, { roughness: isTreasure ? 0.28 : 0.78, metalness: isTreasure ? 0.8 : 0.04 });
        addMesh(group, new THREE.CylinderGeometry(0.036, 0.036, 0.29, 14), rollMat, [0, 0.185, -0.04], [0, 0, Math.PI / 2]);
      } else {
        // Reflective urban neon strip
        addMesh(group, new THREE.BoxGeometry(0.18, 0.022, 0.015), glowMat, [0, 0.07, -0.105]);
      }
      if (isTreasure) {
        // Golden idol peeking out + rope coil
        addMesh(group, new THREE.OctahedronGeometry(0.045, 0), accentMat, [0.06, 0.22, -0.04]);
        addMesh(group, new THREE.TorusGeometry(0.055, 0.014, 8, 16), woodMat, [-0.08, -0.04, -0.12]);
      }
      break;
    }

    case 'ranger_quiver': {
      addMesh(group, new THREE.CylinderGeometry(0.052, 0.042, 0.42, 14), packMat, [0.04, 0.04, -0.03], [0, 0, -0.35]);
      // Fletched arrows protruding from quiver
      const fletchMat = makeMat(params.accentColor, { roughness: 0.65, metalness: 0.08 });
      for (let i = -1; i <= 1; i++) {
        addMesh(group, new THREE.CylinderGeometry(0.006, 0.006, 0.22, 6), woodMat, [0.11 + i * 0.018, 0.28 + i * 0.01, -0.03 + i * 0.012], [0, 0, -0.35]);
        addMesh(group, new THREE.ConeGeometry(0.018, 0.055, 4), fletchMat, [0.15 + i * 0.018, 0.37 + i * 0.01, -0.03 + i * 0.012], [Math.PI, 0, -0.35]);
      }
      break;
    }

    case 'machete_rig':
    case 'twin_daggers': {
      const len = params.accessory === 'machete_rig' ? 0.56 : 0.42;
      const w = params.accessory === 'machete_rig' ? 0.045 : 0.028;
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.BoxGeometry(w, len, 0.014), steelMat, [0, 0.02, -0.035], [0, 0, s * 0.56]);
        addMesh(group, new THREE.CylinderGeometry(0.016, 0.016, 0.12, 8), darkMat, [s * 0.17, 0.24, -0.035], [0, 0, s * 0.56]);
        addMesh(group, new THREE.BoxGeometry(0.075, 0.018, 0.024), accentMat, [s * 0.135, 0.19, -0.035], [0, 0, s * 0.56]);
      }
      break;
    }

    case 'guardian_shield': {
      addMesh(group, new THREE.CylinderGeometry(0.24, 0.24, 0.036, 22), accentMat, [0, 0.02, -0.045], [Math.PI / 2, 0, 0]);
      addMesh(group, new THREE.TorusGeometry(0.235, 0.022, 10, 24), packMat, [0, 0.02, -0.055]);
      addMesh(group, new THREE.SphereGeometry(0.068, 12, 10), accentMat, [0, 0.02, -0.065]);
      break;
    }

    case 'temple_staff': {
      addMesh(group, new THREE.CylinderGeometry(0.018, 0.016, 0.92, 12), woodMat, [0, 0.05, -0.04], [0, 0, -0.42]);
      addMesh(group, new THREE.TorusGeometry(0.072, 0.015, 8, 18), accentMat, [0.21, 0.48, -0.04], [0, 0, -0.42]);
      addMesh(group, new THREE.OctahedronGeometry(0.042, 0), glowMat, [0.21, 0.48, -0.04]);
      break;
    }

    case 'grapple_pack': {
      addMesh(group, new THREE.BoxGeometry(0.18, 0.24, 0.09), darkMat, [0, 0.03, -0.03]);
      addMesh(group, new THREE.CylinderGeometry(0.045, 0.045, 0.07, 14), accentMat, [0, 0.03, -0.08], [Math.PI / 2, 0, 0]);
      addMesh(group, new THREE.BoxGeometry(0.02, 0.14, 0.02), glowMat, [-0.065, 0.03, -0.082]);
      addMesh(group, new THREE.BoxGeometry(0.02, 0.14, 0.02), glowMat, [0.065, 0.03, -0.082]);
      break;
    }

    case 'desert_pack': {
      addMesh(group, new THREE.BoxGeometry(0.22, 0.28, 0.11), packMat, [0, -0.01, -0.04]);
      addMesh(group, new THREE.CylinderGeometry(0.048, 0.048, 0.28, 14), accentMat, [0, 0.165, -0.04], [0, 0, Math.PI / 2]);
      // Round bronze desert canteen
      addMesh(group, new THREE.CylinderGeometry(0.055, 0.055, 0.034, 16), accentMat, [0.08, -0.1, -0.1], [Math.PI / 2, 0, 0]);
      break;
    }

    case 'royal_cape': {
      const capeMat = makeMat(params.capeColor ?? params.primaryColor, {
        roughness: 0.72,
        metalness: 0.08,
        side: THREE.DoubleSide,
      });
      // Multi-tier flowing royal cape draped down the back
      addMesh(group, new THREE.BoxGeometry(0.38, 0.42, 0.02), capeMat, [0, -0.08, -0.045], [0.14, 0, 0]);
      addMesh(group, new THREE.BoxGeometry(0.46, 0.46, 0.018), capeMat, [0, -0.46, -0.11], [0.22, 0, 0]);
      // Gold trim border at hem
      addMesh(group, new THREE.BoxGeometry(0.47, 0.038, 0.022), accentMat, [0, -0.68, -0.162], [0.22, 0, 0]);
      break;
    }

    case 'cyber_jetpack': {
      addMesh(group, new THREE.BoxGeometry(0.22, 0.26, 0.1), darkMat, [0, 0.04, -0.04]);
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.CylinderGeometry(0.046, 0.056, 0.28, 14), steelMat, [s * 0.115, 0.02, -0.06]);
        addMesh(group, new THREE.ConeGeometry(0.046, 0.12, 12), glowMat, [s * 0.115, -0.16, -0.06], [Math.PI, 0, 0]);
      }
      addMesh(group, new THREE.BoxGeometry(0.14, 0.032, 0.02), glowMat, [0, 0.09, -0.095]);
      break;
    }

    case 'holo_wings': {
      const holoMat = makeMat(glowColor, {
        roughness: 0.15,
        metalness: 0.2,
        emissive: glowColor,
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
      });
      addMesh(group, new THREE.BoxGeometry(0.14, 0.18, 0.07), darkMat, [0, 0.05, -0.03]);
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.BoxGeometry(0.42, 0.12, 0.012), holoMat, [s * 0.26, 0.16, -0.07], [0.1, s * -0.32, s * 0.36]);
        addMesh(group, new THREE.BoxGeometry(0.32, 0.085, 0.012), holoMat, [s * 0.22, 0.02, -0.07], [0.1, s * -0.28, s * 0.14]);
      }
      break;
    }

    case 'ice_gear': {
      addMesh(group, new THREE.BoxGeometry(0.24, 0.34, 0.12), packMat, [0, 0.01, -0.04]);
      // Crossed alpine ice axes
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.CylinderGeometry(0.012, 0.012, 0.56, 8), darkMat, [0, 0.06, -0.115], [0, 0, s * 0.52]);
        addMesh(group, new THREE.BoxGeometry(0.14, 0.026, 0.016), steelMat, [s * 0.14, 0.3, -0.115], [0, 0, s * 0.52]);
      }
      break;
    }

    case 'pirate_cutlass': {
      addMesh(group, new THREE.BoxGeometry(0.044, 0.68, 0.016), steelMat, [0, 0.04, -0.035], [0, 0, -0.58]);
      // Brass basket hilt
      addMesh(group, new THREE.TorusGeometry(0.042, 0.01, 8, 14), accentMat, [0.19, 0.26, -0.035], [0, Math.PI / 2, -0.58]);
      addMesh(group, new THREE.CylinderGeometry(0.018, 0.018, 0.13, 8), woodMat, [0.22, 0.3, -0.035], [0, 0, -0.58]);
      break;
    }

    case 'twin_katanas': {
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.BoxGeometry(0.024, 0.78, 0.016), darkMat, [0, 0.04, -0.035], [0, 0, s * 0.48]);
        addMesh(group, new THREE.CylinderGeometry(0.015, 0.015, 0.18, 8), accentMat, [s * 0.21, 0.36, -0.035], [0, 0, s * 0.48]);
        // Tsuba handguard disc
        addMesh(group, new THREE.CylinderGeometry(0.036, 0.036, 0.01, 12), accentMat, [s * 0.17, 0.28, -0.035], [0, 0, s * 0.48]);
      }
      break;
    }

    case 'knight_shield': {
      // Heraldic kite shield + broadsword hilt
      addMesh(group, new THREE.BoxGeometry(0.32, 0.36, 0.034), steelMat, [0, 0.04, -0.045]);
      addMesh(group, new THREE.ConeGeometry(0.22, 0.24, 4), steelMat, [0, -0.22, -0.045], [0, Math.PI / 4, Math.PI]);
      // Cross emblem on shield
      addMesh(group, new THREE.BoxGeometry(0.24, 0.042, 0.042), accentMat, [0, 0.05, -0.048]);
      addMesh(group, new THREE.BoxGeometry(0.042, 0.32, 0.042), accentMat, [0, -0.02, -0.048]);
      // Broadsword hilt rising behind right shoulder
      addMesh(group, new THREE.CylinderGeometry(0.018, 0.018, 0.18, 8), accentMat, [-0.14, 0.3, -0.02], [0, 0, 0.3]);
      addMesh(group, new THREE.BoxGeometry(0.14, 0.022, 0.024), accentMat, [-0.12, 0.23, -0.02], [0, 0, 0.3]);
      break;
    }

    case 'science_scanner': {
      addMesh(group, new THREE.BoxGeometry(0.22, 0.28, 0.11), packMat, [0, 0.02, -0.04]);
      // Glowing specimen tubes
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.CylinderGeometry(0.024, 0.024, 0.19, 12), glowMat, [s * 0.055, 0.02, -0.105]);
      }
      // Mini telemetry dish rising over shoulder
      addMesh(group, new THREE.CylinderGeometry(0.008, 0.008, 0.18, 8), steelMat, [0.1, 0.22, -0.05]);
      addMesh(group, new THREE.SphereGeometry(0.068, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), steelMat, [0.1, 0.31, -0.05], [-0.9, 0, -0.3]);
      addMesh(group, new THREE.SphereGeometry(0.016, 8, 8), glowMat, [0.1, 0.32, -0.02]);
      break;
    }

    case 'mystic_orb': {
      // Levitating arcane relic orb framed by concentric rune ring behind shoulders
      addMesh(group, new THREE.OctahedronGeometry(0.088, 1), glowMat, [0, 0.14, -0.15]);
      addMesh(group, new THREE.TorusGeometry(0.155, 0.014, 8, 28), accentMat, [0, 0.14, -0.15], [0.2, 0.15, 0]);
      addMesh(group, new THREE.TorusGeometry(0.21, 0.009, 8, 28), glowMat, [0, 0.14, -0.15], [-0.25, -0.2, 0.4]);
      break;
    }

    case 'phoenix_wings': {
      const featherGold = makeMat(0xf5b841, { roughness: 0.26, metalness: 0.78 });
      for (const s of [-1, 1]) {
        // Sweeping layered phoenix wing blades
        addMesh(group, new THREE.BoxGeometry(0.46, 0.11, 0.02), featherGold, [s * 0.28, 0.2, -0.06], [0.12, s * -0.38, s * 0.46]);
        addMesh(group, new THREE.BoxGeometry(0.38, 0.09, 0.018), glowMat, [s * 0.24, 0.08, -0.075], [0.14, s * -0.32, s * 0.24]);
        addMesh(group, new THREE.BoxGeometry(0.28, 0.075, 0.018), featherGold, [s * 0.19, -0.04, -0.08], [0.16, s * -0.26, s * 0.02]);
      }
      addMesh(group, new THREE.OctahedronGeometry(0.055, 0), glowMat, [0, 0.1, -0.06]);
      break;
    }

    case 'astral_halo': {
      // Grand celestial astrolabe rings framing the character's back & shoulders
      addMesh(group, new THREE.TorusGeometry(0.34, 0.014, 10, 36), accentMat, [0, 0.16, -0.12]);
      addMesh(group, new THREE.TorusGeometry(0.26, 0.01, 10, 32), glowMat, [0, 0.16, -0.12], [0.28, 0.22, 0]);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        addMesh(group, new THREE.OctahedronGeometry(0.026, 0), glowMat, [Math.cos(ang) * 0.34, 0.16 + Math.sin(ang) * 0.34, -0.12]);
      }
      break;
    }
  }

  return group;
}

/**
 * Adds distinct lower-leg/boot cuffs (fur cuffs, armored greaves, neon cyber rings, tactical straps)
 * aligned dynamically along the LeftLeg->LeftFoot and RightLeg->RightFoot bone vectors.
 */
export function attachBootOverlay(
  boneMap: Record<string, THREE.Bone>,
  params: GearStyleParams
): THREE.Group[] {
  if (params.bootStyle === 'standard') return [];

  const created: THREE.Group[] = [];
  const pairs: Array<[string, string]> = [
    ['LeftLeg', 'LeftFoot'],
    ['RightLeg', 'RightFoot'],
  ];

  const glowColor = params.emissiveColor ?? params.accentColor;

  for (const [legName, footName] of pairs) {
    const legBone = boneMap[legName];
    const footBone = boneMap[footName];
    if (!legBone || !footBone) continue;

    // Position the cuff 76% of the way down the shin bone toward the ankle
    const dir = footBone.position.clone();
    const len = dir.length();
    if (len < 0.05) continue;
    const anchor = dir.clone().multiplyScalar(0.76);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize()
    );

    const cuffGroup = new THREE.Group();
    cuffGroup.name = `CustomBoot_${legName}_${params.bootStyle}`;
    cuffGroup.position.copy(anchor);
    cuffGroup.quaternion.copy(quat);
    legBone.add(cuffGroup);
    created.push(cuffGroup);

    if (params.bootStyle === 'fur_cuff') {
      const furMat = makeMat(0xedeae2, { roughness: 0.94, metalness: 0.0 });
      addMesh(cuffGroup, new THREE.TorusGeometry(0.068, 0.022, 10, 18), furMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
    } else if (params.bootStyle === 'armored') {
      const greaveMat = makeMat(params.bootsColor, { roughness: 0.26, metalness: 0.84 });
      const trimMat = makeMat(params.accentColor, { roughness: 0.28, metalness: 0.82 });
      addMesh(cuffGroup, new THREE.CylinderGeometry(0.066, 0.076, 0.16, 14), greaveMat, [0, -0.04, 0]);
      addMesh(cuffGroup, new THREE.TorusGeometry(0.072, 0.009, 8, 16), trimMat, [0, 0.035, 0], [Math.PI / 2, 0, 0]);
    } else if (params.bootStyle === 'neon_trim') {
      const neonMat = makeMat(glowColor, {
        roughness: 0.18,
        metalness: 0.25,
        emissive: glowColor,
        emissiveIntensity: 1.65,
      });
      addMesh(cuffGroup, new THREE.TorusGeometry(0.066, 0.009, 8, 18), neonMat, [0, 0.015, 0], [Math.PI / 2, 0, 0]);
      addMesh(cuffGroup, new THREE.TorusGeometry(0.062, 0.007, 8, 18), neonMat, [0, -0.04, 0], [Math.PI / 2, 0, 0]);
    } else if (params.bootStyle === 'tactical') {
      const strapMat = makeMat(params.accentColor, { roughness: 0.65, metalness: 0.25 });
      addMesh(cuffGroup, new THREE.CylinderGeometry(0.064, 0.068, 0.055, 14), strapMat, [0, 0, 0]);
    }
  }

  return created;
}
