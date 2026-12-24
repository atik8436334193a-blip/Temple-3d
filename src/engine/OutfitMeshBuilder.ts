import * as THREE from 'three';
import {
  BeltStyle,
  GauntletStyle,
  OutfitPattern,
  PremiumOutfitDefinition,
} from '../types/game';

interface CachedPatternSet {
  albedo: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture | null;
}

const patternTextureCache = new Map<string, CachedPatternSet>();

function hexToCss(hex: number): string {
  return `#${(hex & 0xffffff).toString(16).padStart(6, '0')}`;
}

function makeOutfitMat(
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
    roughness: options.roughness ?? 0.5,
    metalness: options.metalness ?? 0.35,
    emissive:
      options.emissive !== undefined
        ? new THREE.Color(options.emissive)
        : new THREE.Color(0x000000),
    emissiveIntensity: options.emissiveIntensity ?? 0,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    side: options.side ?? THREE.FrontSide,
    envMapIntensity: 1.15,
  });
}

function addPart(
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

/**
 * Generates high-contrast procedural 256x256 PBR albedo & emissive pattern textures
 * for each of the 16 premium outfits (cached cleanly across swaps).
 */
export function getOutfitPatternTextures(
  pattern: OutfitPattern,
  primaryHex: number,
  accentHex: number,
  emissiveHex: number | undefined,
  maxAnisotropy: number
): CachedPatternSet | null {
  if (pattern === 'none') return null;
  const key = `${pattern}_${primaryHex}_${accentHex}_${emissiveHex ?? 'none'}`;
  const existing = patternTextureCache.get(key);
  if (existing) return existing;

  const size = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;

  const primaryCss = hexToCss(primaryHex);
  const accentCss = hexToCss(accentHex);
  const glowCss = hexToCss(emissiveHex ?? accentHex);

  // Base fill
  ctx.fillStyle = primaryCss;
  ctx.fillRect(0, 0, size, size);

  // Emissive canvas (only populated for glowing patterns)
  const needsEmissive = emissiveHex !== undefined;
  let eCanvas: HTMLCanvasElement | null = null;
  let eCtx: CanvasRenderingContext2D | null = null;
  if (needsEmissive) {
    eCanvas = document.createElement('canvas');
    eCanvas.width = size;
    eCanvas.height = size;
    eCtx = eCanvas.getContext('2d')!;
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);
  }

  // Subtle fabric micro-grain
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < size; y += 4) {
    for (let x = (y % 8 === 0 ? 0 : 2); x < size; x += 6) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  switch (pattern) {
    case 'leather_stitch': {
      // Quilted leather panels + brass double stitching
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 2;
      for (let i = -size; i < size * 2; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + size, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i, size);
        ctx.lineTo(i + size, 0);
        ctx.stroke();
      }
      ctx.strokeStyle = accentCss;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(10, 10, size - 20, size - 20);
      ctx.beginPath();
      ctx.moveTo(size / 2, 0);
      ctx.lineTo(size / 2, size);
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    }

    case 'tactical_ripstop': {
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1;
      for (let i = 0; i < size; i += 12) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
      }
      // Ballistic MOLLE bands
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      for (let y = 24; y < size; y += 48) {
        ctx.fillRect(0, y, size, 14);
      }
      ctx.fillStyle = accentCss;
      ctx.fillRect(0, 72, size, 4);
      ctx.fillRect(0, 180, size, 4);
      if (eCtx) {
        eCtx.fillStyle = glowCss;
        eCtx.fillRect(0, 72, size, 4);
        eCtx.fillRect(0, 180, size, 4);
      }
      break;
    }

    case 'street_neon': {
      // Bold diagonal street-tech stripes + glowing neon accents
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      for (let i = -size; i < size * 2; i += 44) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 18, 0);
        ctx.lineTo(i - 60, size);
        ctx.lineTo(i - 78, size);
        ctx.closePath();
        ctx.fill();
      }
      const drawStripes = (c: CanvasRenderingContext2D, color: string) => {
        c.strokeStyle = color;
        c.lineWidth = 6;
        c.beginPath();
        c.moveTo(0, 56);
        c.lineTo(size, 56);
        c.moveTo(0, 196);
        c.lineTo(size, 196);
        c.stroke();
        c.lineWidth = 4;
        for (let x = 16; x < size; x += 64) {
          c.beginPath();
          c.moveTo(x, 108);
          c.lineTo(x + 22, 130);
          c.lineTo(x, 152);
          c.stroke();
        }
      };
      drawStripes(ctx, accentCss);
      if (eCtx) drawStripes(eCtx, glowCss);
      break;
    }

    case 'shadow_weave': {
      // Carbon hex stealth armor weave + subtle glowing seam lines
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1.5;
      for (let y = 0; y < size + 24; y += 22) {
        for (let x = 0; x < size + 24; x += 26) {
          const ox = (Math.floor(y / 22) % 2) * 13;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            const px = x + ox + Math.cos(a) * 11;
            const py = y + Math.sin(a) * 11;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
      const drawBladeSeams = (c: CanvasRenderingContext2D, color: string) => {
        c.strokeStyle = color;
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(0, 96);
        c.lineTo(size * 0.5, 134);
        c.lineTo(size, 96);
        c.moveTo(0, 174);
        c.lineTo(size * 0.5, 212);
        c.lineTo(size, 174);
        c.stroke();
      };
      drawBladeSeams(ctx, accentCss);
      if (eCtx) drawBladeSeams(eCtx, glowCss);
      break;
    }

    case 'crimson_phantom': {
      // Deep crimson brocade with glowing blood-sigil arcs
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      for (let y = 0; y < size; y += 32) {
        ctx.fillRect(0, y, size, 12);
      }
      const drawSigils = (c: CanvasRenderingContext2D, color: string) => {
        c.strokeStyle = color;
        c.lineWidth = 3.5;
        for (let y = 32; y < size; y += 64) {
          for (let x = 32; x < size; x += 64) {
            c.beginPath();
            c.moveTo(x, y - 18);
            c.lineTo(x + 14, y);
            c.lineTo(x, y + 18);
            c.lineTo(x - 14, y);
            c.closePath();
            c.stroke();
          }
        }
      };
      drawSigils(ctx, accentCss);
      if (eCtx) drawSigils(eCtx, glowCss);
      break;
    }

    case 'samurai_scale': {
      // Overlapping lacquered lamellar plates + gold odoshi cord lacing
      for (let row = 0; row < 12; row++) {
        const y = row * 22;
        ctx.fillStyle = row % 2 === 0 ? 'rgba(0,0,0,0.34)' : 'rgba(255,255,255,0.06)';
        ctx.fillRect(0, y, size, 18);
        ctx.strokeStyle = accentCss;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, y + 18);
        ctx.lineTo(size, y + 18);
        ctx.stroke();
        for (let x = (row % 2) * 16; x < size; x += 32) {
          ctx.fillStyle = accentCss;
          ctx.fillRect(x, y + 4, 4, 10);
          if (eCtx) {
            eCtx.fillStyle = glowCss;
            eCtx.fillRect(x, y + 4, 3, 8);
          }
        }
      }
      break;
    }

    case 'cyber_circuit': {
      // High-contrast cyberpunk PCB circuit traces & neon nodes
      const drawTraces = (c: CanvasRenderingContext2D, color: string, width: number) => {
        c.strokeStyle = color;
        c.fillStyle = color;
        c.lineWidth = width;
        const routes = [
          [[0, 36], [54, 36], [78, 60], [160, 60], [184, 36], [256, 36]],
          [[0, 112], [44, 112], [72, 140], [190, 140], [218, 112], [256, 112]],
          [[0, 198], [88, 198], [116, 224], [256, 224]],
          [[64, 0], [64, 84], [96, 116], [96, 256]],
          [[188, 0], [188, 92], [156, 124], [156, 256]],
        ];
        for (const pts of routes) {
          c.beginPath();
          pts.forEach(([x, y], idx) => (idx === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
          c.stroke();
          for (const [x, y] of pts) {
            c.beginPath();
            c.arc(x, y, 4.5, 0, Math.PI * 2);
            c.fill();
          }
        }
      };
      drawTraces(ctx, accentCss, 3.5);
      if (eCtx) drawTraces(eCtx, glowCss, 3.5);
      break;
    }

    case 'exo_panel': {
      // Sleek pearlescent sci-fi exo-armor plating seams + glowing power lines
      ctx.strokeStyle = 'rgba(20,30,45,0.42)';
      ctx.lineWidth = 3;
      ctx.strokeRect(8, 8, size - 16, size - 16);
      ctx.beginPath();
      ctx.moveTo(0, 84);
      ctx.lineTo(size, 84);
      ctx.moveTo(0, 172);
      ctx.lineTo(size, 172);
      ctx.moveTo(128, 0);
      ctx.lineTo(128, size);
      ctx.stroke();
      const drawPower = (c: CanvasRenderingContext2D, color: string) => {
        c.strokeStyle = color;
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(24, 46);
        c.lineTo(104, 46);
        c.moveTo(152, 46);
        c.lineTo(232, 46);
        c.moveTo(24, 212);
        c.lineTo(232, 212);
        c.stroke();
      };
      drawPower(ctx, accentCss);
      if (eCtx) drawPower(eCtx, glowCss);
      break;
    }

    case 'frost_crystal': {
      // Dragon-scale crystal facets + luminous frost fissures
      for (let y = 0; y < size + 32; y += 30) {
        for (let x = 0; x < size + 32; x += 32) {
          const ox = (Math.floor(y / 30) % 2) * 16;
          ctx.fillStyle = (x + y) % 60 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,25,55,0.22)';
          ctx.beginPath();
          ctx.moveTo(x + ox, y - 16);
          ctx.lineTo(x + ox + 16, y);
          ctx.lineTo(x + ox, y + 16);
          ctx.lineTo(x + ox - 16, y);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = accentCss;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          if (eCtx && (x + y) % 64 === 0) {
            eCtx.strokeStyle = glowCss;
            eCtx.lineWidth = 2;
            eCtx.beginPath();
            eCtx.moveTo(x + ox, y - 14);
            eCtx.lineTo(x + ox + 14, y);
            eCtx.lineTo(x + ox, y + 14);
            eCtx.stroke();
          }
        }
      }
      break;
    }

    case 'lightning': {
      // Jagged high-voltage storm bolts coursing across dark indigo armor
      const drawBolts = (c: CanvasRenderingContext2D, color: string, lw: number) => {
        c.strokeStyle = color;
        c.lineWidth = lw;
        const bolts = [
          [[20, 0], [52, 48], [28, 86], [76, 144], [46, 198], [88, 256]],
          [[140, 0], [116, 62], [164, 110], [122, 174], [174, 224], [150, 256]],
          [[220, 0], [198, 54], [238, 118], [202, 186], [244, 256]],
        ];
        for (const bolt of bolts) {
          c.beginPath();
          bolt.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
          c.stroke();
        }
      };
      drawBolts(ctx, accentCss, 4.5);
      if (eCtx) drawBolts(eCtx, glowCss, 4.5);
      break;
    }

    case 'gold_filigree': {
      // Brushed metallic sheen bands + embossed royal warrior filigree
      const grad = ctx.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0, 'rgba(255,250,210,0.28)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.12)');
      grad.addColorStop(1, 'rgba(255,245,190,0.32)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = accentCss;
      ctx.lineWidth = 3;
      for (let y = 32; y < size; y += 64) {
        for (let x = 32; x < size; x += 64) {
          ctx.beginPath();
          ctx.arc(x, y, 20, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x - 24, y);
          ctx.lineTo(x + 24, y);
          ctx.moveTo(x, y - 24);
          ctx.lineTo(x, y + 24);
          ctx.stroke();
        }
      }
      if (eCtx) {
        eCtx.strokeStyle = glowCss;
        eCtx.lineWidth = 2;
        eCtx.strokeRect(12, 12, size - 24, size - 24);
      }
      break;
    }

    case 'royal_brocade': {
      // Imperial gold diamond brocade weave
      ctx.strokeStyle = accentCss;
      ctx.lineWidth = 2.5;
      for (let y = 0; y <= size; y += 32) {
        for (let x = 0; x <= size; x += 32) {
          ctx.beginPath();
          ctx.moveTo(x, y - 14);
          ctx.lineTo(x + 14, y);
          ctx.lineTo(x, y + 14);
          ctx.lineTo(x - 14, y);
          ctx.closePath();
          ctx.stroke();
          ctx.fillStyle = accentCss;
          ctx.fillRect(x - 3, y - 3, 6, 6);
        }
      }
      if (eCtx) {
        eCtx.fillStyle = glowCss;
        for (let y = 32; y < size; y += 64) {
          for (let x = 32; x < size; x += 64) {
            eCtx.fillRect(x - 3, y - 3, 6, 6);
          }
        }
      }
      break;
    }

    case 'temple_glyph': {
      // Ancient carved temple stone borders + luminous jade rune bands
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 4;
      for (let y = 0; y < size; y += 64) {
        ctx.strokeRect(4, y + 4, size - 8, 56);
      }
      const drawGlyphs = (c: CanvasRenderingContext2D, color: string) => {
        c.strokeStyle = color;
        c.lineWidth = 3;
        for (let y = 32; y < size; y += 64) {
          for (let x = 24; x < size; x += 48) {
            c.strokeRect(x - 12, y - 12, 24, 24);
            c.beginPath();
            c.moveTo(x - 6, y);
            c.lineTo(x + 6, y);
            c.moveTo(x, y - 6);
            c.lineTo(x, y + 6);
            c.stroke();
          }
        }
      };
      drawGlyphs(ctx, accentCss);
      if (eCtx) drawGlyphs(eCtx, glowCss);
      break;
    }

    case 'magma_crack': {
      // Cracked volcanic rock plates glowing with incandescent lava rivers
      const drawCracks = (c: CanvasRenderingContext2D, color: string, lw: number) => {
        c.strokeStyle = color;
        c.lineWidth = lw;
        const fissures = [
          [[0, 28], [46, 56], [88, 34], [142, 74], [198, 42], [256, 70]],
          [[0, 128], [62, 108], [116, 152], [178, 122], [224, 162], [256, 138]],
          [[0, 214], [54, 236], [122, 198], [186, 232], [256, 206]],
          [[88, 34], [116, 152], [122, 198]],
          [[198, 42], [178, 122], [186, 232]],
        ];
        for (const f of fissures) {
          c.beginPath();
          f.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
          c.stroke();
        }
      };
      drawCracks(ctx, '#ff9d2e', 7);
      drawCracks(ctx, '#fff099', 2.5);
      if (eCtx) {
        drawCracks(eCtx, glowCss, 7);
        drawCracks(eCtx, '#ffe680', 2.5);
      }
      break;
    }

    case 'mystic_rune': {
      // Celestial arcane circles & glowing starlight rune lines
      const drawArcane = (c: CanvasRenderingContext2D, color: string) => {
        c.strokeStyle = color;
        c.lineWidth = 2.5;
        for (const [cx, cy, r] of [
          [64, 64, 34],
          [192, 64, 34],
          [64, 192, 34],
          [192, 192, 34],
          [128, 128, 46],
        ]) {
          c.beginPath();
          c.arc(cx, cy, r, 0, Math.PI * 2);
          c.stroke();
          c.beginPath();
          c.moveTo(cx, cy - r);
          c.lineTo(cx + r * 0.86, cy + r * 0.5);
          c.lineTo(cx - r * 0.86, cy + r * 0.5);
          c.closePath();
          c.stroke();
        }
      };
      drawArcane(ctx, accentCss);
      if (eCtx) drawArcane(eCtx, glowCss);
      break;
    }

    case 'prismatic_legend': {
      // Cosmic obsidian & solar-gold chevrons + glowing celestial veins
      ctx.fillStyle = 'rgba(255,215,90,0.16)';
      for (let y = 0; y < size; y += 48) {
        ctx.beginPath();
        ctx.moveTo(0, y + 24);
        ctx.lineTo(size / 2, y);
        ctx.lineTo(size, y + 24);
        ctx.lineTo(size, y + 36);
        ctx.lineTo(size / 2, y + 12);
        ctx.lineTo(0, y + 36);
        ctx.closePath();
        ctx.fill();
      }
      const drawChevrons = (c: CanvasRenderingContext2D, color: string) => {
        c.strokeStyle = color;
        c.lineWidth = 4;
        for (let y = 24; y < size; y += 64) {
          c.beginPath();
          c.moveTo(0, y + 24);
          c.lineTo(size / 2, y - 4);
          c.lineTo(size, y + 24);
          c.stroke();
        }
      };
      drawChevrons(ctx, accentCss);
      if (eCtx) drawChevrons(eCtx, glowCss);
      break;
    }
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(2, 2);
  albedo.anisotropy = Math.max(1, maxAnisotropy);
  albedo.needsUpdate = true;

  let emissive: THREE.CanvasTexture | null = null;
  if (eCanvas) {
    emissive = new THREE.CanvasTexture(eCanvas);
    emissive.colorSpace = THREE.SRGBColorSpace;
    emissive.wrapS = THREE.RepeatWrapping;
    emissive.wrapT = THREE.RepeatWrapping;
    emissive.repeat.set(2, 2);
    emissive.anisotropy = Math.max(1, maxAnisotropy);
    emissive.needsUpdate = true;
  }

  const result = { albedo, emissive };
  patternTextureCache.set(key, result);
  return result;
}

/**
 * Attaches real 3D gauntlets / forearm armor / assassin wrist blades / cyber bands
 * directly onto LeftForeArm & RightForeArm aligned along the forearm->hand bone vector.
 */
export function attachGauntlets(
  boneMap: Record<string, THREE.Bone>,
  outfit: PremiumOutfitDefinition
): THREE.Group[] {
  const style: GauntletStyle = outfit.gauntletStyle;
  if (style === 'none') return [];

  const created: THREE.Group[] = [];
  const pairs: Array<[string, string, number]> = [
    ['LeftForeArm', 'LeftHand', 1],
    ['RightForeArm', 'RightHand', -1],
  ];

  const primaryMat = makeOutfitMat(outfit.jacketColor, {
    roughness: outfit.roughness,
    metalness: outfit.metalness,
  });
  const accentMat = makeOutfitMat(outfit.accentColor, {
    roughness: 0.25,
    metalness: Math.max(0.55, outfit.metalness),
  });
  const glowColor = outfit.emissiveColor ?? outfit.accentColor;
  const glowMat = makeOutfitMat(glowColor, {
    roughness: 0.18,
    metalness: 0.2,
    emissive: glowColor,
    emissiveIntensity: Math.max(1.2, outfit.emissiveIntensity ?? 1.2),
  });

  for (const [forearmName, handName, side] of pairs) {
    const forearm = boneMap[forearmName];
    const hand = boneMap[handName];
    if (!forearm || !hand) continue;

    const dir = hand.position.clone();
    const len = dir.length();
    if (len < 0.05) continue;

    const anchor = dir.clone().multiplyScalar(0.62);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize()
    );

    const g = new THREE.Group();
    g.name = `OutfitGauntlet_${forearmName}_${style}`;
    g.position.copy(anchor);
    g.quaternion.copy(quat);
    forearm.add(g);
    created.push(g);

    switch (style) {
      case 'leather_bracer': {
        addPart(g, new THREE.CylinderGeometry(0.044, 0.052, 0.14, 14), primaryMat);
        addPart(g, new THREE.TorusGeometry(0.047, 0.007, 8, 16), accentMat, [0, 0.035, 0], [Math.PI / 2, 0, 0]);
        addPart(g, new THREE.TorusGeometry(0.051, 0.007, 8, 16), accentMat, [0, -0.035, 0], [Math.PI / 2, 0, 0]);
        break;
      }
      case 'tactical_glove': {
        addPart(g, new THREE.CylinderGeometry(0.044, 0.05, 0.12, 14), primaryMat);
        addPart(g, new THREE.BoxGeometry(0.024, 0.09, 0.045), accentMat, [side * 0.042, 0, 0]);
        break;
      }
      case 'cyber_band': {
        addPart(g, new THREE.CylinderGeometry(0.045, 0.05, 0.13, 14), primaryMat);
        addPart(g, new THREE.TorusGeometry(0.05, 0.008, 8, 18), glowMat, [0, 0.04, 0], [Math.PI / 2, 0, 0]);
        addPart(g, new THREE.TorusGeometry(0.053, 0.007, 8, 18), glowMat, [0, -0.03, 0], [Math.PI / 2, 0, 0]);
        break;
      }
      case 'assassin_blade': {
        addPart(g, new THREE.CylinderGeometry(0.044, 0.053, 0.16, 14), primaryMat);
        // Sculpted forearm assassin blade extending slightly past wrist
        addPart(g, new THREE.BoxGeometry(0.012, 0.24, 0.036), accentMat, [side * 0.056, 0.07, 0]);
        addPart(g, new THREE.BoxGeometry(0.016, 0.18, 0.012), glowMat, [side * 0.064, 0.06, 0]);
        break;
      }
      case 'armored_gauntlet': {
        addPart(g, new THREE.CylinderGeometry(0.048, 0.058, 0.17, 14), accentMat);
        addPart(g, new THREE.TorusGeometry(0.057, 0.01, 8, 16), primaryMat, [0, -0.065, 0], [Math.PI / 2, 0, 0]);
        addPart(g, new THREE.TorusGeometry(0.05, 0.008, 8, 16), glowMat, [0, 0.065, 0], [Math.PI / 2, 0, 0]);
        break;
      }
      case 'energy_coil': {
        addPart(g, new THREE.CylinderGeometry(0.044, 0.05, 0.14, 14), primaryMat);
        for (const yOff of [-0.045, 0, 0.045]) {
          addPart(g, new THREE.TorusGeometry(0.06, 0.007, 8, 18), glowMat, [0, yOff, 0], [Math.PI / 2 + 0.18, 0, 0]);
        }
        break;
      }
      case 'dragon_claw': {
        addPart(g, new THREE.CylinderGeometry(0.048, 0.058, 0.17, 14), primaryMat);
        for (const yOff of [-0.03, 0.03, 0.09]) {
          addPart(
            g,
            new THREE.ConeGeometry(0.016, 0.07, 6),
            glowMat,
            [side * 0.06, yOff, 0],
            [0, 0, side * -1.15]
          );
        }
        break;
      }
    }
  }

  return created;
}

/**
 * Attaches real 3D waist belts, pouches, royal sashes, and armored hip faulds directly onto Hips.
 */
export function attachOutfitBelt(
  boneMap: Record<string, THREE.Bone>,
  outfit: PremiumOutfitDefinition
): THREE.Group | null {
  const style: BeltStyle = outfit.beltStyle;
  if (style === 'none') return null;

  const hips = boneMap.Hips;
  if (!hips) return null;

  const g = new THREE.Group();
  g.name = `OutfitBelt_${style}`;
  // Slight elevation above hip pivot to sit right on the natural waistline
  g.position.set(0, 0.06, 0);
  hips.add(g);

  const primaryMat = makeOutfitMat(outfit.jacketColor, {
    roughness: outfit.roughness,
    metalness: outfit.metalness,
  });
  const accentMat = makeOutfitMat(outfit.accentColor, {
    roughness: 0.25,
    metalness: Math.max(0.6, outfit.metalness),
  });
  const leatherMat = makeOutfitMat(0x3a2415, { roughness: 0.72, metalness: 0.1 });
  const glowColor = outfit.emissiveColor ?? outfit.accentColor;
  const glowMat = makeOutfitMat(glowColor, {
    roughness: 0.2,
    metalness: 0.25,
    emissive: glowColor,
    emissiveIntensity: Math.max(1.2, outfit.emissiveIntensity ?? 1.2),
  });

  switch (style) {
    case 'expedition_belt': {
      addPart(g, new THREE.CylinderGeometry(0.168, 0.172, 0.062, 20), leatherMat, [0, 0, 0], [0, 0, 0], [1.05, 1, 0.82]);
      addPart(g, new THREE.BoxGeometry(0.072, 0.068, 0.024), accentMat, [0, 0, 0.142]);
      for (const s of [-1, 1]) {
        addPart(g, new THREE.BoxGeometry(0.052, 0.09, 0.072), leatherMat, [s * 0.18, -0.025, 0.01]);
      }
      break;
    }

    case 'tactical_rig': {
      addPart(g, new THREE.CylinderGeometry(0.168, 0.172, 0.068, 20), primaryMat, [0, 0, 0], [0, 0, 0], [1.06, 1, 0.84]);
      addPart(g, new THREE.BoxGeometry(0.068, 0.056, 0.026), glowMat, [0, 0, 0.145]);
      for (const s of [-1, 1]) {
        addPart(g, new THREE.BoxGeometry(0.058, 0.095, 0.088), primaryMat, [s * 0.184, -0.02, 0]);
        addPart(g, new THREE.BoxGeometry(0.04, 0.02, 0.092), accentMat, [s * 0.184, 0.012, 0]);
      }
      break;
    }

    case 'royal_sash': {
      const velvetMat = makeOutfitMat(outfit.capeColor ?? outfit.jacketColor, {
        roughness: 0.72,
        metalness: 0.1,
      });
      addPart(g, new THREE.TorusGeometry(0.162, 0.028, 10, 24), velvetMat, [0, 0, 0], [Math.PI / 2, 0, 0], [1.06, 0.82, 1]);
      addPart(g, new THREE.OctahedronGeometry(0.036, 0), accentMat, [0, 0, 0.146]);
      // Draped royal front tabard strip
      addPart(g, new THREE.BoxGeometry(0.11, 0.28, 0.018), velvetMat, [0, -0.15, 0.138], [-0.08, 0, 0]);
      addPart(g, new THREE.BoxGeometry(0.116, 0.026, 0.022), accentMat, [0, -0.28, 0.15], [-0.08, 0, 0]);
      break;
    }

    case 'armored_fauld': {
      addPart(g, new THREE.CylinderGeometry(0.17, 0.182, 0.078, 20), accentMat, [0, 0, 0], [0, 0, 0], [1.06, 1, 0.85]);
      // Armored hip tassets flanking left/right thighs
      for (const s of [-1, 1]) {
        addPart(g, new THREE.BoxGeometry(0.036, 0.2, 0.16), primaryMat, [s * 0.192, -0.11, 0], [0, 0, s * 0.18]);
        addPart(g, new THREE.BoxGeometry(0.042, 0.024, 0.166), accentMat, [s * 0.196, -0.18, 0], [0, 0, s * 0.18]);
      }
      addPart(g, new THREE.OctahedronGeometry(0.036, 0), glowMat, [0, 0, 0.15]);
      break;
    }

    case 'cyber_belt': {
      addPart(g, new THREE.CylinderGeometry(0.168, 0.172, 0.06, 20), primaryMat, [0, 0, 0], [0, 0, 0], [1.06, 1, 0.84]);
      addPart(g, new THREE.TorusGeometry(0.164, 0.008, 8, 28), glowMat, [0, 0, 0], [Math.PI / 2, 0, 0], [1.07, 0.85, 1]);
      addPart(g, new THREE.BoxGeometry(0.082, 0.052, 0.028), glowMat, [0, 0, 0.146]);
      break;
    }

    case 'mystic_cord': {
      addPart(g, new THREE.TorusGeometry(0.162, 0.018, 10, 24), accentMat, [0, 0, 0], [Math.PI / 2, 0, 0], [1.06, 0.84, 1]);
      addPart(g, new THREE.OctahedronGeometry(0.038, 0), glowMat, [0, -0.02, 0.15]);
      addPart(g, new THREE.TorusGeometry(0.048, 0.006, 8, 18), glowMat, [0, -0.02, 0.15]);
      break;
    }
  }

  return g;
}

/**
 * Adds subtle sculpted glowing back/shoulder energy trim for Epic & Legendary suits.
 */
export function attachOutfitAura(
  boneMap: Record<string, THREE.Bone>,
  outfit: PremiumOutfitDefinition
): THREE.Group | null {
  if (!outfit.auraColor) return null;
  const chest = boneMap.Spine2 || boneMap.Spine1 || boneMap.Spine;
  if (!chest) return null;

  const g = new THREE.Group();
  g.name = `OutfitAura_${outfit.id}`;
  chest.add(g);

  const auraMat = makeOutfitMat(outfit.auraColor, {
    roughness: 0.15,
    metalness: 0.2,
    emissive: outfit.auraColor,
    emissiveIntensity: 1.75,
    transparent: true,
    opacity: 0.72,
  });

  // Floating arcane energy ring framing the upper back & shoulders
  addPart(g, new THREE.TorusGeometry(0.27, 0.008, 8, 32), auraMat, [0, 0.14, -0.19]);
  for (const s of [-1, 1]) {
    addPart(g, new THREE.OctahedronGeometry(0.022, 0), auraMat, [s * 0.27, 0.14, -0.19]);
  }
  return g;
}
