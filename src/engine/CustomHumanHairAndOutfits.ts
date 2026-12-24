import * as THREE from 'three';
import { ArchetypeProfile, attachOutlineClone } from './CustomHumanArchetypes';

interface BuilderContext {
  is2D: boolean;
  toonGradient: THREE.DataTexture | null;
  outlineMat: THREE.Material | null;
}

function makeArchetypeMat(
  ctx: BuilderContext,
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
): THREE.Material {
  if (ctx.is2D && ctx.toonGradient) {
    return new THREE.MeshToonMaterial({
      color,
      gradientMap: ctx.toonGradient,
      emissive: options.emissive !== undefined ? new THREE.Color(options.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: options.emissiveIntensity ?? 0,
      transparent: options.transparent ?? false,
      opacity: options.opacity ?? 1,
      side: options.side ?? THREE.FrontSide,
    });
  }
  return new THREE.MeshStandardMaterial({
    color,
    roughness: options.roughness ?? 0.68,
    metalness: options.metalness ?? 0.08,
    emissive: options.emissive !== undefined ? new THREE.Color(options.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: options.emissiveIntensity ?? 0,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    side: options.side ?? THREE.FrontSide,
    envMapIntensity: 1.0,
  });
}

function addPart(
  ctx: BuilderContext,
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos?: [number, number, number],
  rot?: [number, number, number],
  scale?: [number, number, number],
  skipOutline = false
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (ctx.is2D && ctx.outlineMat && !skipOutline) {
    attachOutlineClone(mesh, ctx.outlineMat);
  }
  return mesh;
}

/**
 * Attaches character-specific 3D hairstyles, sculpted facial hair, eyewear, and headbands
 * to the Head bone, aligned mathematically with sculptArchetypeGeometry's head scaling.
 */
export function attachArchetypeHair(
  headBone: THREE.Bone,
  isMale: boolean,
  profile: ArchetypeProfile,
  toonGradient: THREE.DataTexture | null,
  outlineMat: THREE.Material | null
): THREE.Group {
  const ctx: BuilderContext = {
    is2D: profile.is2DStyle,
    toonGradient,
    outlineMat,
  };

  const group = new THREE.Group();
  group.name = `ArchetypeHair_${profile.hairStyle}`;
  group.scale.setScalar(profile.headScale);
  group.position.set(0, 0, 0.02 * (1 - profile.headScale));
  headBone.add(group);

  const eyeY = isMale ? 0.078 : 0.071;
  const crownY = isMale ? 0.145 : 0.141;

  const mainHairMat = makeArchetypeMat(ctx, profile.hairColors.main, { roughness: 0.78, metalness: 0.04 });
  const tipHairMat = makeArchetypeMat(ctx, profile.hairColors.tip ?? profile.hairColors.main, {
    roughness: 0.72,
    metalness: 0.04,
  });
  const streakMat = makeArchetypeMat(ctx, profile.hairColors.streak ?? profile.hairColors.main, {
    roughness: 0.74,
    metalness: 0.05,
  });
  const brassMat = makeArchetypeMat(ctx, 0xd8a848, { roughness: 0.28, metalness: 0.8 });
  const darkMetalMat = makeArchetypeMat(ctx, 0x1e222b, { roughness: 0.36, metalness: 0.68 });
  const crimsonMat = makeArchetypeMat(ctx, 0xd9383a, { roughness: 0.65 });
  const goldMat = makeArchetypeMat(ctx, 0xf2c249, { roughness: 0.26, metalness: 0.85 });

  switch (profile.hairStyle) {
    case 'spiked_fade': {
      // Shaved sides + thick sculpted dark top fade & jagged crown spikes
      addPart(ctx, group, new THREE.SphereGeometry(0.098, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), mainHairMat, [0, crownY - 0.015, 0.004], [-0.12, 0, 0], [0.95, 0.85, 1.06]);
      for (let i = -2; i <= 2; i++) {
        addPart(ctx, group, new THREE.ConeGeometry(0.032, 0.072, 7), mainHairMat, [i * 0.026, crownY + 0.052, 0.032 - Math.abs(i) * 0.014], [0.35, 0, -i * 0.14]);
      }
      addPart(ctx, group, new THREE.BoxGeometry(0.11, 0.038, 0.09), mainHairMat, [0, crownY + 0.026, 0.01], [0.18, 0, 0]);
      break;
    }

    case 'elder_sidepart_beard': {
      // Distinguished silver side-part waves + full multi-layer sculpted silver beard & mustache + round brass spectacles
      addPart(ctx, group, new THREE.SphereGeometry(0.106, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.54), mainHairMat, [0, crownY - 0.012, -0.004], [-0.15, 0, 0], [1.0, 0.92, 1.06]);
      addPart(ctx, group, new THREE.SphereGeometry(0.068, 14, 10), streakMat, [-0.038, crownY + 0.025, 0.035], [0.2, 0, 0.28], [1.1, 0.5, 1.25]);
      addPart(ctx, group, new THREE.SphereGeometry(0.055, 12, 10), mainHairMat, [0.048, crownY + 0.015, 0.032], [0.18, 0, -0.25], [0.95, 0.45, 1.15]);
      addPart(ctx, group, new THREE.CylinderGeometry(0.092, 0.082, 0.085, 14, 1, false, Math.PI * 0.65, Math.PI * 0.7), mainHairMat, [0, crownY - 0.05, -0.028]);

      // Full sculpted 3D beard + mustache
      addPart(ctx, group, new THREE.ConeGeometry(0.068, 0.115, 12), streakMat, [0, -0.028, 0.068], [Math.PI + 0.14, 0, 0], [1.08, 1.0, 0.76]);
      addPart(ctx, group, new THREE.SphereGeometry(0.058, 14, 10), mainHairMat, [0, 0.008, 0.062], [0, 0, 0], [1.22, 0.72, 0.85]);
      for (const s of [-1, 1]) {
        addPart(ctx, group, new THREE.CapsuleGeometry(0.012, 0.032, 4, 8), streakMat, [s * 0.025, 0.032, 0.095], [0, 0, s * 1.22]);
      }

      // Round brass spectacles on nose bridge
      const lensMat = makeArchetypeMat(ctx, 0xdcf4ff, { roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.34 });
      for (const s of [-1, 1]) {
        addPart(ctx, group, new THREE.TorusGeometry(0.018, 0.0028, 8, 18), brassMat, [s * 0.031, eyeY, 0.108]);
        addPart(ctx, group, new THREE.CylinderGeometry(0.016, 0.016, 0.002, 16), lensMat, [s * 0.031, eyeY, 0.108], [Math.PI / 2, 0, 0], undefined, true);
        addPart(ctx, group, new THREE.BoxGeometry(0.003, 0.003, 0.098), brassMat, [s * 0.054, eyeY + 0.003, 0.06]);
      }
      addPart(ctx, group, new THREE.CylinderGeometry(0.0022, 0.0022, 0.026, 8), brassMat, [0, eyeY + 0.004, 0.109], [0, 0, Math.PI / 2]);
      break;
    }

    case 'curly_fade': {
      // High-top cluster of natural curls over clean tapered sides
      addPart(ctx, group, new THREE.CylinderGeometry(0.088, 0.092, 0.06, 16), mainHairMat, [0, crownY + 0.005, -0.002]);
      const curlOffsets: Array<[number, number, number, number]> = [
        [0, 0.048, 0.035, 0.034], [-0.042, 0.04, 0.028, 0.031], [0.042, 0.04, 0.028, 0.031],
        [-0.028, 0.058, -0.012, 0.033], [0.028, 0.058, -0.012, 0.033], [0, 0.064, 0.008, 0.035],
        [-0.058, 0.022, -0.02, 0.028], [0.058, 0.022, -0.02, 0.028], [0, 0.036, -0.048, 0.034],
        [-0.038, 0.026, 0.052, 0.026], [0.038, 0.026, 0.052, 0.026], [0, 0.042, 0.062, 0.028],
      ];
      for (let i = 0; i < curlOffsets.length; i++) {
        const [cx, cy, cz, r] = curlOffsets[i];
        addPart(ctx, group, new THREE.SphereGeometry(r, 10, 8), i % 3 === 0 ? tipHairMat : mainHairMat, [cx, crownY + cy, cz]);
      }
      break;
    }

    case 'samurai_topknot': {
      // Pulled-back dark hair, forehead headband, tight chonmage topknot bun, trailing ribbon, and trimmed goatee
      addPart(ctx, group, new THREE.SphereGeometry(0.103, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), mainHairMat, [0, crownY - 0.016, -0.004], [-0.16, 0, 0], [0.98, 0.9, 1.06]);
      addPart(ctx, group, new THREE.SphereGeometry(0.038, 12, 10), mainHairMat, [0, crownY + 0.052, -0.052]);
      addPart(ctx, group, new THREE.CylinderGeometry(0.022, 0.019, 0.045, 10), mainHairMat, [0, crownY + 0.065, -0.024], [0.9, 0, 0]);
      addPart(ctx, group, new THREE.TorusGeometry(0.032, 0.006, 8, 16), crimsonMat, [0, crownY + 0.042, -0.044], [0.9, 0, 0]);
      addPart(ctx, group, new THREE.TorusGeometry(0.1, 0.01, 8, 24), crimsonMat, [0, eyeY + 0.046, 0.002], [Math.PI / 2 - 0.14, 0, 0], [0.98, 1.08, 1]);
      for (const s of [-1, 1]) {
        addPart(ctx, group, new THREE.BoxGeometry(0.016, 0.12, 0.004), crimsonMat, [s * 0.022, eyeY - 0.02, -0.12], [-0.35, 0, s * 0.2]);
      }
      // Subtle sensei goatee & mustache
      addPart(ctx, group, new THREE.ConeGeometry(0.018, 0.045, 8), mainHairMat, [0, -0.018, 0.088], [Math.PI + 0.1, 0, 0]);
      addPart(ctx, group, new THREE.BoxGeometry(0.042, 0.008, 0.012), mainHairMat, [0, 0.03, 0.096]);
      break;
    }

    case 'braided_ponytail': {
      // Sculpted braided crown + sleek sweeping high ponytail behind head + gold hair cuff
      addPart(ctx, group, new THREE.SphereGeometry(0.104, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), mainHairMat, [0, crownY - 0.016, -0.004], [-0.14, 0, 0], [0.98, 0.94, 1.06]);
      for (const s of [-1, 1]) {
        addPart(ctx, group, new THREE.TorusGeometry(0.088, 0.013, 8, 18, Math.PI * 0.8), mainHairMat, [s * 0.022, crownY + 0.015, 0.015], [Math.PI / 2 - 0.25, s * 0.45, 0]);
      }
      addPart(ctx, group, new THREE.TorusGeometry(0.024, 0.007, 8, 14), goldMat, [0, crownY + 0.022, -0.095], [0.75, 0, 0]);
      // Flowing layered ponytail
      addPart(ctx, group, new THREE.ConeGeometry(0.042, 0.24, 12), mainHairMat, [0, crownY - 0.065, -0.155], [-2.55, 0, 0]);
      addPart(ctx, group, new THREE.ConeGeometry(0.03, 0.16, 10), tipHairMat, [0, crownY - 0.15, -0.205], [-2.85, 0, 0]);
      break;
    }

    case 'sleek_bob': {
      // Chin-length sleek asymmetrical bob with swept bangs + twin rose-gold hair clips
      addPart(ctx, group, new THREE.SphereGeometry(0.11, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), mainHairMat, [0, crownY - 0.016, -0.004], [-0.14, 0, 0], [1.04, 0.95, 1.08]);
      for (const s of [-1, 1]) {
        addPart(ctx, group, new THREE.CylinderGeometry(0.032, 0.024, 0.17, 10), s === 1 ? tipHairMat : mainHairMat, [s * 0.084, eyeY - 0.015, 0.01], [0.06, 0, s * -0.12], [0.65, 1, 1.25]);
      }
      addPart(ctx, group, new THREE.CylinderGeometry(0.096, 0.088, 0.135, 14, 1, false, Math.PI * 0.58, Math.PI * 0.84), mainHairMat, [0, eyeY - 0.015, -0.022]);
      // Swept bangs
      addPart(ctx, group, new THREE.BoxGeometry(0.13, 0.042, 0.046), mainHairMat, [-0.01, eyeY + 0.068, 0.078], [0.22, -0.18, -0.16]);
      // Gold bobby clips
      addPart(ctx, group, new THREE.BoxGeometry(0.032, 0.006, 0.008), goldMat, [0.062, eyeY + 0.056, 0.072], [0, -0.45, -0.18]);
      addPart(ctx, group, new THREE.BoxGeometry(0.028, 0.006, 0.008), goldMat, [0.066, eyeY + 0.044, 0.07], [0, -0.45, -0.18]);
      break;
    }

    case 'silver_chignon': {
      // Regal sculpted dark-silver side waves + low braided chignon bun + brass hairpin
      addPart(ctx, group, new THREE.SphereGeometry(0.106, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), mainHairMat, [0, crownY - 0.014, -0.006], [-0.15, 0, 0], [1.02, 0.94, 1.08]);
      for (const s of [-1, 1]) {
        addPart(ctx, group, new THREE.SphereGeometry(0.05, 12, 10), streakMat, [s * 0.056, crownY - 0.004, 0.035], [0.15, 0, s * -0.3], [0.75, 0.55, 1.25]);
      }
      addPart(ctx, group, new THREE.SphereGeometry(0.048, 14, 12), mainHairMat, [0, eyeY - 0.025, -0.105], [0, 0, 0], [1.15, 0.95, 0.85]);
      addPart(ctx, group, new THREE.TorusGeometry(0.04, 0.01, 8, 16), streakMat, [0, eyeY - 0.025, -0.105]);
      addPart(ctx, group, new THREE.CylinderGeometry(0.003, 0.002, 0.14, 8), goldMat, [0, eyeY - 0.02, -0.11], [0, 0, 1.18]);
      break;
    }

    case 'anime_spikes': {
      // Bold spiky cel-shaded jet-black & crimson-tipped anime hero hair with ink outlines
      addPart(ctx, group, new THREE.SphereGeometry(0.104, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mainHairMat, [0, crownY - 0.016, -0.004], [-0.15, 0, 0], [1.02, 0.94, 1.06]);
      const spikes: Array<[number, number, number, number, number, number, number, boolean]> = [
        [0, 0.052, 0.068, 0.034, 0.11, 0.82, 0, false],
        [-0.048, 0.042, 0.062, 0.03, 0.105, 0.72, 0.42, true],
        [0.048, 0.042, 0.062, 0.03, 0.105, 0.72, -0.42, false],
        [-0.082, 0.015, 0.025, 0.03, 0.125, 0.25, 0.95, false],
        [0.082, 0.015, 0.025, 0.03, 0.125, 0.25, -0.95, true],
        [-0.055, 0.055, -0.035, 0.036, 0.135, -0.65, 0.55, false],
        [0.055, 0.055, -0.035, 0.036, 0.135, -0.65, -0.55, false],
        [0, 0.065, -0.052, 0.04, 0.145, -0.82, 0, true],
        // Front sweeping anime bangs down toward brows
        [-0.032, -0.012, 0.088, 0.02, 0.082, 2.65, 0.28, false],
        [0.026, -0.014, 0.09, 0.018, 0.078, 2.68, -0.22, true],
      ];
      for (const [sx, sy, sz, rad, len, rx, rz, useTip] of spikes) {
        addPart(ctx, group, new THREE.ConeGeometry(rad, len, 6), useTip ? tipHairMat : mainHairMat, [sx, crownY + sy, sz], [rx, 0, rz]);
      }
      break;
    }

    case 'comic_twintails': {
      // Vibrant cyan bob + sweeping comic-book twin-tails with magenta tips + forehead comic goggles
      addPart(ctx, group, new THREE.SphereGeometry(0.106, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), mainHairMat, [0, crownY - 0.014, -0.004], [-0.14, 0, 0], [1.02, 0.94, 1.07]);
      // Side bangs
      for (const s of [-1, 1]) {
        addPart(ctx, group, new THREE.ConeGeometry(0.022, 0.095, 7), mainHairMat, [s * 0.055, eyeY + 0.035, 0.076], [2.5, 0, s * -0.25]);
        // Twin-tail base cuff & long swept cone
        addPart(ctx, group, new THREE.TorusGeometry(0.02, 0.006, 6, 12), tipHairMat, [s * 0.095, crownY - 0.005, -0.055], [0, s * 0.5, 0]);
        addPart(ctx, group, new THREE.ConeGeometry(0.038, 0.22, 8), mainHairMat, [s * 0.135, crownY - 0.075, -0.115], [-2.55, 0, s * 0.36]);
        addPart(ctx, group, new THREE.ConeGeometry(0.026, 0.12, 8), tipHairMat, [s * 0.172, crownY - 0.165, -0.16], [-2.75, 0, s * 0.42]);
      }
      // Stylish forehead comic goggles
      const cyanLensMat = makeArchetypeMat(ctx, 0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.35 });
      addPart(ctx, group, new THREE.TorusGeometry(0.098, 0.01, 6, 20), darkMetalMat, [0, eyeY + 0.068, 0.008], [Math.PI / 2 - 0.22, 0, 0], [1.06, 1.1, 1]);
      for (const s of [-1, 1]) {
        addPart(ctx, group, new THREE.CylinderGeometry(0.026, 0.026, 0.018, 12), darkMetalMat, [s * 0.036, eyeY + 0.086, 0.082], [Math.PI / 2 - 0.28, 0, 0]);
        addPart(ctx, group, new THREE.CylinderGeometry(0.02, 0.02, 0.021, 12), cyanLensMat, [s * 0.036, eyeY + 0.086, 0.083], [Math.PI / 2 - 0.28, 0, 0], undefined, true);
      }
      break;
    }

    case 'cartoon_aviator': {
      // Chunky tousled cartoon tufts + leather aviator flight cap + oversized brass cartoon goggles
      const capMat = makeArchetypeMat(ctx, 0x6b3a1e, { roughness: 0.72 });
      const amberLensMat = makeArchetypeMat(ctx, 0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 0.25 });
      addPart(ctx, group, new THREE.SphereGeometry(0.109, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), capMat, [0, crownY - 0.016, -0.006], [-0.14, 0, 0], [1.03, 0.96, 1.07]);
      // Side earflaps
      for (const s of [-1, 1]) {
        addPart(ctx, group, new THREE.BoxGeometry(0.024, 0.08, 0.056), capMat, [s * 0.098, eyeY - 0.008, -0.004], [0, 0, s * -0.14]);
      }
      // Tousled cartoon hair tufts peeking from front brim
      for (const [tx, rz] of [[-0.035, 0.28], [0.005, -0.05], [0.042, -0.32]]) {
        addPart(ctx, group, new THREE.ConeGeometry(0.024, 0.068, 7), mainHairMat, [tx, eyeY + 0.056, 0.082], [1.95, 0, rz]);
      }
      // Big expressive brass cartoon goggles on forehead
      addPart(ctx, group, new THREE.TorusGeometry(0.102, 0.011, 6, 20), darkMetalMat, [0, eyeY + 0.066, 0.004], [Math.PI / 2 - 0.24, 0, 0], [1.06, 1.12, 1]);
      for (const s of [-1, 1]) {
        addPart(ctx, group, new THREE.CylinderGeometry(0.032, 0.032, 0.022, 14), brassMat, [s * 0.04, eyeY + 0.088, 0.082], [Math.PI / 2 - 0.28, 0, 0]);
        addPart(ctx, group, new THREE.CylinderGeometry(0.024, 0.024, 0.025, 14), amberLensMat, [s * 0.04, eyeY + 0.088, 0.083], [Math.PI / 2 - 0.28, 0, 0], undefined, true);
      }
      break;
    }
  }

  return group;
}

/**
 * Attaches distinct 3D collars, flowing coat tails, samurai sashes, scarves, pauldrons,
 * belts, and backpacks onto character bones for authentic silhouette differentiation.
 */
export function attachArchetypeOutfitDetails(
  boneMap: Record<string, THREE.Bone>,
  profile: ArchetypeProfile,
  colors: { jacket: number; pants: number; accent: number; pack?: number },
  toonGradient: THREE.DataTexture | null,
  outlineMat: THREE.Material | null
): THREE.Group[] {
  const ctx: BuilderContext = {
    is2D: profile.is2DStyle,
    toonGradient,
    outlineMat,
  };

  const created: THREE.Group[] = [];
  const hips = boneMap.Hips;
  const spine2 = boneMap.Spine2 || boneMap.Spine1 || boneMap.Spine || hips;
  if (!hips || !spine2) return created;

  const chestGroup = new THREE.Group();
  chestGroup.name = `ArchetypeChest_${profile.outfitStyle}`;
  spine2.add(chestGroup);
  created.push(chestGroup);

  const hipsGroup = new THREE.Group();
  hipsGroup.name = `ArchetypeHips_${profile.outfitStyle}`;
  hips.add(hipsGroup);
  created.push(hipsGroup);

  const jacketMat = makeArchetypeMat(ctx, colors.jacket, { roughness: 0.62, metalness: 0.12 });
  const accentMat = makeArchetypeMat(ctx, colors.accent, { roughness: 0.42, metalness: 0.35 });
  const leatherMat = makeArchetypeMat(ctx, colors.pack ?? 0x3b271a, { roughness: 0.7, metalness: 0.12 });
  const steelMat = makeArchetypeMat(ctx, 0x9aa4b2, { roughness: 0.28, metalness: 0.8 });
  const goldMat = makeArchetypeMat(ctx, 0xf2c249, { roughness: 0.26, metalness: 0.82 });

  const bulkOff = Math.max(0, profile.sculpt.chestBulk);

  const attachForearmCuff = (color: number, len: number, thick = 0.048) => {
    const mat = makeArchetypeMat(ctx, color, { roughness: 0.58 });
    for (const [fName, hName] of [['LeftForeArm', 'LeftHand'], ['RightForeArm', 'RightHand']]) {
      const forearm = boneMap[fName];
      const hand = boneMap[hName];
      if (!forearm || !hand) continue;
      const dir = hand.position.clone();
      if (dir.length() < 0.05) continue;
      const g = new THREE.Group();
      g.position.copy(dir.clone().multiplyScalar(0.66));
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      forearm.add(g);
      created.push(g);
      addPart(ctx, g, new THREE.CylinderGeometry(thick * 0.92, thick, len, 12), mat);
    }
  };

  switch (profile.outfitStyle) {
    case 'heavy_vest': {
      // Heavy armored shoulder pauldrons + tactical chest rig + utility belt
      for (const s of [-1, 1]) {
        addPart(ctx, chestGroup, new THREE.SphereGeometry(0.088, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), jacketMat, [s * (0.2 + bulkOff), 0.105, 0], [0, 0, s * -0.35], [1.05, 0.72, 1.12]);
        addPart(ctx, chestGroup, new THREE.BoxGeometry(0.05, 0.22, 0.24 + bulkOff * 2), leatherMat, [s * (0.075 + bulkOff * 0.4), 0.04, 0], [0, 0, s * 0.08]);
      }
      addPart(ctx, chestGroup, new THREE.BoxGeometry(0.18, 0.07, 0.03), accentMat, [0, 0.05, 0.125 + bulkOff]);
      addPart(ctx, hipsGroup, new THREE.CylinderGeometry(0.165, 0.172, 0.055, 16), leatherMat, [0, 0.03, 0], undefined, [1.08, 1, 0.85]);
      addPart(ctx, hipsGroup, new THREE.BoxGeometry(0.055, 0.046, 0.025), steelMat, [0, 0.03, 0.15]);
      attachForearmCuff(colors.accent, 0.12, 0.052);
      break;
    }

    case 'safari_trench': {
      // Turned-up trench lapels, long flared safari coat tails behind Hips, leather field satchel
      addPart(ctx, chestGroup, new THREE.CylinderGeometry(0.1, 0.115, 0.075, 14, 1, true, Math.PI * 0.35, Math.PI * 1.3), jacketMat, [0, 0.135, -0.01]);
      addPart(ctx, hipsGroup, new THREE.CylinderGeometry(0.155, 0.16, 0.042, 16), leatherMat, [0, 0.035, 0], undefined, [1.04, 1, 0.84]);
      addPart(ctx, hipsGroup, new THREE.BoxGeometry(0.042, 0.038, 0.022), goldMat, [0, 0.035, 0.145]);
      // Trailing open trench coat panels
      for (const s of [-1, 1]) {
        addPart(ctx, hipsGroup, new THREE.BoxGeometry(0.16, 0.46, 0.02), jacketMat, [s * 0.092, -0.21, -0.115], [0.22, s * -0.18, s * 0.08]);
      }
      addPart(ctx, hipsGroup, new THREE.BoxGeometry(0.22, 0.48, 0.02), jacketMat, [0, -0.22, -0.138], [0.24, 0, 0]);
      // Side expedition satchel
      addPart(ctx, hipsGroup, new THREE.BoxGeometry(0.06, 0.14, 0.13), leatherMat, [-0.19, -0.04, -0.01], [0, 0, 0.12]);
      break;
    }

    case 'hoodie_vest': {
      // Draped sleeveless athletic hood behind neck + glowing accent trim + wrist wraps
      addPart(ctx, chestGroup, new THREE.SphereGeometry(0.095, 14, 10), jacketMat, [0, 0.11, -0.12], [0.42, 0, 0], [1.15, 0.72, 0.92]);
      addPart(ctx, chestGroup, new THREE.TorusGeometry(0.088, 0.022, 8, 18), accentMat, [0, 0.125, 0.005], [Math.PI / 2 + 0.16, 0, 0]);
      attachForearmCuff(colors.accent, 0.09, 0.044);
      break;
    }

    case 'martial_gi': {
      // Diagonal crossed karate/kimono collar lapels + knotted vermilion obi sash + flowing side tabs
      for (const s of [-1, 1]) {
        addPart(ctx, chestGroup, new THREE.BoxGeometry(0.042, 0.26, 0.025), accentMat, [s * 0.03, 0.05, 0.112 + bulkOff], [0, 0, s * -0.26]);
      }
      addPart(ctx, hipsGroup, new THREE.CylinderGeometry(0.155, 0.158, 0.07, 16), accentMat, [0, 0.04, 0], undefined, [1.05, 1, 0.86]);
      addPart(ctx, hipsGroup, new THREE.SphereGeometry(0.035, 10, 8), accentMat, [0.06, 0.04, 0.14]);
      addPart(ctx, hipsGroup, new THREE.BoxGeometry(0.038, 0.22, 0.015), accentMat, [0.048, -0.075, 0.145], [-0.14, 0, -0.12]);
      addPart(ctx, hipsGroup, new THREE.BoxGeometry(0.038, 0.2, 0.015), accentMat, [0.088, -0.065, 0.135], [-0.14, 0, -0.24]);
      // Side kimono hakama flaps
      for (const s of [-1, 1]) {
        addPart(ctx, hipsGroup, new THREE.BoxGeometry(0.02, 0.34, 0.2), jacketMat, [s * 0.175, -0.14, -0.01], [0, 0, s * 0.15]);
      }
      attachForearmCuff(0xf5eedc, 0.13, 0.046);
      break;
    }

    case 'warrior_tunic': {
      // Asymmetric single gold warrior pauldron + diagonal sash + twin emerald-gold hip tassets
      addPart(ctx, chestGroup, new THREE.SphereGeometry(0.085, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), goldMat, [-0.185, 0.105, 0], [0, 0, 0.42], [1.05, 0.7, 1.1]);
      addPart(ctx, chestGroup, new THREE.BoxGeometry(0.045, 0.32, 0.22), accentMat, [0, 0.04, 0.005], [0, 0, 0.58]);
      addPart(ctx, hipsGroup, new THREE.CylinderGeometry(0.15, 0.155, 0.05, 16), goldMat, [0, 0.032, 0], undefined, [1.05, 1, 0.85]);
      for (const s of [-1, 1]) {
        addPart(ctx, hipsGroup, new THREE.BoxGeometry(0.022, 0.3, 0.17), jacketMat, [s * 0.165, -0.12, -0.015], [0.08, 0, s * 0.18]);
        addPart(ctx, hipsGroup, new THREE.BoxGeometry(0.025, 0.04, 0.175), goldMat, [s * 0.172, -0.25, -0.015], [0.08, 0, s * 0.18]);
      }
      attachForearmCuff(0xf2c249, 0.11, 0.045);
      break;
    }

    case 'cropped_bomber': {
      // Ribbed high bomber collar + compact crossbody utility sling + sleek ankle cuffs
      addPart(ctx, chestGroup, new THREE.TorusGeometry(0.082, 0.024, 8, 18), accentMat, [0, 0.125, 0.004], [Math.PI / 2 + 0.12, 0, 0]);
      addPart(ctx, chestGroup, new THREE.BoxGeometry(0.13, 0.16, 0.07), leatherMat, [0.03, 0.01, -0.145], [0.1, 0, -0.25]);
      addPart(ctx, hipsGroup, new THREE.CylinderGeometry(0.148, 0.152, 0.04, 16), accentMat, [0, 0.04, 0], undefined, [1.04, 1, 0.84]);
      attachForearmCuff(colors.accent, 0.08, 0.042);
      break;
    }

    case 'aristocrat_tailcoat': {
      // Ivory ruffled silk cravat + brass shoulder epaulettes + long swallow-tail coat panels
      const cravatMat = makeArchetypeMat(ctx, 0xf6f0e4, { roughness: 0.72 });
      addPart(ctx, chestGroup, new THREE.ConeGeometry(0.05, 0.14, 8), cravatMat, [0, 0.06, 0.112], [Math.PI + 0.18, 0, 0]);
      for (const s of [-1, 1]) {
        addPart(ctx, chestGroup, new THREE.BoxGeometry(0.085, 0.018, 0.05), goldMat, [s * 0.17, 0.125, 0], [0, 0, s * -0.18]);
        // Swallow-tail coat tails
        addPart(ctx, hipsGroup, new THREE.ConeGeometry(0.085, 0.56, 4), jacketMat, [s * 0.075, -0.26, -0.135], [Math.PI + 0.24, Math.PI / 4, s * 0.06], [1.2, 1, 0.25]);
      }
      addPart(ctx, hipsGroup, new THREE.CylinderGeometry(0.148, 0.152, 0.045, 16), goldMat, [0, 0.035, 0], undefined, [1.04, 1, 0.84]);
      break;
    }

    case 'anime_tech_scarf': {
      // High-collar anime tech cowl + billowing 2-tail crimson scarf trailing smoothly behind
      const scarfMat = makeArchetypeMat(ctx, colors.accent, { roughness: 0.7 });
      addPart(ctx, chestGroup, new THREE.CylinderGeometry(0.11, 0.122, 0.095, 14, 1, true, Math.PI * 0.25, Math.PI * 1.5), jacketMat, [0, 0.13, -0.005]);
      addPart(ctx, chestGroup, new THREE.TorusGeometry(0.105, 0.032, 8, 18), scarfMat, [0, 0.125, 0.008], [Math.PI / 2 + 0.18, 0, 0]);
      addPart(ctx, chestGroup, new THREE.BoxGeometry(0.105, 0.42, 0.018), scarfMat, [-0.035, -0.06, -0.22], [-0.45, 0, 0.16]);
      addPart(ctx, chestGroup, new THREE.BoxGeometry(0.085, 0.34, 0.016), scarfMat, [0.055, -0.03, -0.2], [-0.52, 0, -0.22]);
      attachForearmCuff(colors.accent, 0.1, 0.046);
      break;
    }

    case 'comic_flight': {
      // Popped comic bomber collar + bright golden utility belt with star buckle + cuffed gauntlets
      addPart(ctx, chestGroup, new THREE.CylinderGeometry(0.102, 0.112, 0.075, 14, 1, true, Math.PI * 0.35, Math.PI * 1.3), jacketMat, [0, 0.13, -0.006]);
      addPart(ctx, hipsGroup, new THREE.CylinderGeometry(0.152, 0.156, 0.055, 16), goldMat, [0, 0.035, 0], undefined, [1.06, 1, 0.85]);
      addPart(ctx, hipsGroup, new THREE.OctahedronGeometry(0.034, 0), accentMat, [0, 0.036, 0.145], [0, 0, Math.PI / 4], [1.1, 1.1, 0.5]);
      attachForearmCuff(colors.accent, 0.1, 0.045);
      break;
    }

    case 'cartoon_explorer': {
      // Chunky rolled cartoon neckerchief + compact round explorer backpack with brass compass + big belt buckle
      const neckerchiefMat = makeArchetypeMat(ctx, colors.accent, { roughness: 0.7 });
      addPart(ctx, chestGroup, new THREE.TorusGeometry(0.095, 0.028, 8, 18), neckerchiefMat, [0, 0.125, 0.008], [Math.PI / 2 + 0.18, 0, 0]);
      addPart(ctx, chestGroup, new THREE.ConeGeometry(0.042, 0.11, 7), neckerchiefMat, [0, 0.065, 0.11], [Math.PI + 0.25, 0, 0]);
      // Round cartoon backpack
      addPart(ctx, chestGroup, new THREE.BoxGeometry(0.22, 0.24, 0.13), leatherMat, [0, 0.02, -0.175]);
      addPart(ctx, chestGroup, new THREE.CylinderGeometry(0.055, 0.055, 0.2, 12), neckerchiefMat, [0, 0.155, -0.165], [0, 0, Math.PI / 2]);
      addPart(ctx, chestGroup, new THREE.CylinderGeometry(0.042, 0.042, 0.02, 14), goldMat, [0, 0.02, -0.245], [Math.PI / 2, 0, 0]);
      // Big cartoon belt buckle
      addPart(ctx, hipsGroup, new THREE.CylinderGeometry(0.158, 0.162, 0.06, 16), leatherMat, [0, 0.032, 0], undefined, [1.06, 1, 0.86]);
      addPart(ctx, hipsGroup, new THREE.BoxGeometry(0.07, 0.055, 0.026), goldMat, [0, 0.032, 0.15]);
      break;
    }
  }

  return created;
}
