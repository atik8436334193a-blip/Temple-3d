import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LANE_POSITIONS } from './PlayerController';

interface CoinInstance {
  active: boolean;
  x: number;
  y: number;
  z: number;
  baseY: number;
  phase: number;
  pulledByMagnet: boolean;
  visual: THREE.Group | null;
}

const MAX_COINS = 360;
const COIN_MODEL_URL = '/models/gold_dragon_coin_001_rag.glb';
// Matches the previous CylinderGeometry(0.42, 0.42, 0.11, 14) outer diameter
const OLD_COIN_DIAMETER = 0.84;

let cachedCoinTemplatePromise: Promise<THREE.Group> | null = null;

function isPowerOfTwo(n: number): boolean {
  return Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
}

function shouldAvoidMipmaps(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /; wv\)|\bAndroid\b/i.test(navigator.userAgent);
}

function configureTextureFiltering(tex: THREE.Texture | null | undefined, maxAnisotropy: number): void {
  if (!tex) return;
  const img = tex.image as
    | { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }
    | null
    | undefined;
  const w = img?.naturalWidth || img?.width || 0;
  const h = img?.naturalHeight || img?.height || 0;
  const isNpotOrEmpty = w <= 0 || h <= 0 || !isPowerOfTwo(w) || !isPowerOfTwo(h);
  if (isNpotOrEmpty || shouldAvoidMipmaps()) {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    if (isNpotOrEmpty) {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
    }
    tex.anisotropy = 1;
  } else {
    tex.anisotropy = Math.max(1, Math.min(4, maxAnisotropy));
  }
  tex.needsUpdate = true;
}

function loadCoinTemplateOnce(hasSceneEnvironment: boolean, maxAnisotropy: number): Promise<THREE.Group> {
  if (!cachedCoinTemplatePromise) {
    const loader = new GLTFLoader();
    cachedCoinTemplatePromise = new Promise<THREE.Group>((resolve, reject) => {
      loader.load(
        COIN_MODEL_URL,
        (gltf) => {
          const model = gltf.scene;
          model.updateMatrixWorld(true);

          // Keep the model's original gold PBR material and textures untouched; ensure correct color spaces.
          model.traverse((obj) => {
            if (!(obj as THREE.Mesh).isMesh) return;
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = false;
            mesh.receiveShadow = false;

            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const rawMat of materials) {
              if (!(rawMat as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue;
              const mat = rawMat as THREE.MeshStandardMaterial;

              if (mat.map) {
                mat.map.colorSpace = THREE.SRGBColorSpace;
                configureTextureFiltering(mat.map, maxAnisotropy);
              }
              if (mat.metalnessMap) {
                mat.metalnessMap.colorSpace = THREE.NoColorSpace;
                configureTextureFiltering(mat.metalnessMap, maxAnisotropy);
              }
              if (mat.roughnessMap) {
                mat.roughnessMap.colorSpace = THREE.NoColorSpace;
                configureTextureFiltering(mat.roughnessMap, maxAnisotropy);
              }
              if (mat.normalMap) {
                mat.normalMap.colorSpace = THREE.NoColorSpace;
                configureTextureFiltering(mat.normalMap, maxAnisotropy);
              }

              mat.transparent = false;
              mat.opacity = 1;
              mat.depthWrite = true;
              mat.side = THREE.DoubleSide;

              // Only when the scene has no PMREM environment map (e.g. software WebGL/emulator),
              // supply subtle ambient bounce from the coin's own baseColor texture so metallic PBR
              // gold never renders dark/black while avoiding HalfFloat CubeTexture PMREM errors.
              if (!hasSceneEnvironment && mat.map && !mat.emissiveMap) {
                mat.emissiveMap = mat.map;
                mat.emissive.setHex(0xffffff);
                mat.emissiveIntensity = 0.55;
              }

              mat.needsUpdate = true;
            }
          });

          // Measure bounding box, scale to match the old coin size, and center on origin.
          const rawBox = new THREE.Box3().setFromObject(model);
          const rawSize = new THREE.Vector3();
          const rawCenter = new THREE.Vector3();
          rawBox.getSize(rawSize);
          rawBox.getCenter(rawCenter);

          const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z);
          const scaleFactor = maxDim > 0 ? OLD_COIN_DIAMETER / maxDim : 1;

          model.scale.setScalar(scaleFactor);
          model.position.set(
            -rawCenter.x * scaleFactor,
            -rawCenter.y * scaleFactor,
            -rawCenter.z * scaleFactor
          );

          const template = new THREE.Group();
          template.name = 'gold_dragon_coin_template';
          template.add(model);
          template.updateMatrixWorld(true);
          resolve(template);
        },
        undefined,
        (err) => {
          cachedCoinTemplatePromise = null;
          reject(err);
        }
      );
    });
  }
  return cachedCoinTemplatePromise;
}

/**
 * Ancient gold dragon coin manager supporting trails, jump arcs, diagonal paths,
 * bonus triple-lane waves, and smooth Coin Magnet attraction physics.
 * Loads the GLB once before gameplay starts and clones every coin from that loaded model.
 */
export class CoinManager {
  public readonly group: THREE.Group;
  private readonly coins: CoinInstance[] = [];
  private cursor = 0;
  private spinAngle = 0;
  private template: THREE.Group | null = null;
  private disposed = false;
  private readonly hasSceneEnvironment: boolean;
  private readonly maxAnisotropy: number;
  private loadPromise: Promise<void> | null = null;

  constructor(hasSceneEnvironment = true, maxAnisotropy = 4) {
    this.hasSceneEnvironment = hasSceneEnvironment;
    this.maxAnisotropy = maxAnisotropy;
    this.group = new THREE.Group();
    this.group.name = 'coins_group';

    for (let i = 0; i < MAX_COINS; i++) {
      this.coins.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        baseY: 1.0,
        phase: i * 0.45,
        pulledByMagnet: false,
        visual: null,
      });
    }
  }

  public ensureLoaded(): Promise<void> {
    if (this.template) return Promise.resolve();
    if (!this.loadPromise) {
      this.loadPromise = loadCoinTemplateOnce(this.hasSceneEnvironment, this.maxAnisotropy)
        .then((template) => {
          if (this.disposed) return;
          this.template = template;
          // Pre-allocate an initial pool of hidden clones during loading so no hitch occurs mid-run
          const warmCount = Math.min(MAX_COINS, 48);
          for (let i = 0; i < warmCount; i++) {
            this.ensureVisual(this.coins[i]);
          }
          for (let i = 0; i < MAX_COINS; i++) {
            const c = this.coins[i];
            if (c.active) {
              this.syncCoinVisual(c);
            }
          }
        })
        .catch((err) => {
          this.loadPromise = null;
          console.error('Failed to load gold dragon coin GLB:', err);
        });
    }
    return this.loadPromise;
  }

  private ensureVisual(c: CoinInstance): THREE.Group | null {
    if (c.visual) return c.visual;
    if (!this.template) return null;
    const clone = this.template.clone(true);
    clone.visible = false;
    this.group.add(clone);
    c.visual = clone;
    return clone;
  }

  private syncCoinVisual(c: CoinInstance): void {
    const visual = this.ensureVisual(c);
    if (!visual) return;
    visual.position.set(c.x, c.y, c.z);
    visual.rotation.set(0, this.spinAngle + c.phase, 0);
    visual.visible = true;
  }

  private hideCoinVisual(c: CoinInstance): void {
    if (!c.visual) return;
    c.visual.visible = false;
    c.visual.position.set(0, -100, 0);
  }

  public reset(): void {
    for (let i = 0; i < MAX_COINS; i++) {
      const c = this.coins[i];
      c.active = false;
      c.pulledByMagnet = false;
      this.hideCoinVisual(c);
    }
  }

  public spawnCoin(x: number, y: number, z: number): void {
    // Reuse oldest or inactive slot
    for (let tries = 0; tries < MAX_COINS; tries++) {
      const idx = (this.cursor + tries) % MAX_COINS;
      if (!this.coins[idx].active) {
        this.activateSlot(idx, x, y, z);
        this.cursor = (idx + 1) % MAX_COINS;
        return;
      }
    }
    this.activateSlot(this.cursor, x, y, z);
    this.cursor = (this.cursor + 1) % MAX_COINS;
  }

  private activateSlot(idx: number, x: number, y: number, z: number): void {
    const c = this.coins[idx];
    c.active = true;
    c.x = x;
    c.y = y;
    c.baseY = y;
    c.z = z;
    c.pulledByMagnet = false;
    this.syncCoinVisual(c);
  }

  /**
   * Spawn a coin formation aligned to a safe lane or jump arc along a segment.
   */
  public spawnPattern(
    zStart: number,
    safeLane: number,
    pattern: 'line' | 'arc' | 'diagonal' | 'bonus_wave',
    densityMultiplier = 1.0
  ): void {
    const xLane = LANE_POSITIONS[safeLane];

    if (pattern === 'arc') {
      const count = 5;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const arcY = 1.05 + Math.sin(t * Math.PI) * 1.95;
        this.spawnCoin(xLane, arcY, zStart - i * 1.95);
      }
      return;
    }

    if (pattern === 'diagonal') {
      const endLane = safeLane === 0 ? 2 : safeLane === 2 ? 0 : Math.random() < 0.5 ? 0 : 2;
      const count = Math.round(5 * Math.min(1.4, densityMultiplier));
      for (let i = 0; i < count; i++) {
        const t = i / Math.max(1, count - 1);
        const x = THREE.MathUtils.lerp(LANE_POSITIONS[safeLane], LANE_POSITIONS[endLane], t);
        this.spawnCoin(x, 1.05, zStart - i * 2.1);
      }
      return;
    }

    if (pattern === 'bonus_wave') {
      const rows = densityMultiplier > 1.5 ? 6 : 4;
      for (let r = 0; r < rows; r++) {
        for (let lane = 0; lane < 3; lane++) {
          this.spawnCoin(LANE_POSITIONS[lane], 1.05, zStart - r * 2.2);
        }
      }
      return;
    }

    // Standard coin line
    const count = Math.min(10, Math.round(6 * densityMultiplier));
    for (let i = 0; i < count; i++) {
      this.spawnCoin(xLane, 1.05, zStart - i * 2.1);
    }
  }

  public updatePreview(dt: number): void {
    this.spinAngle += dt * 3.2;
    for (let i = 0; i < MAX_COINS; i++) {
      const c = this.coins[i];
      if (!c.active) continue;
      c.y = c.baseY + Math.sin(this.spinAngle * 1.2 + c.phase) * 0.14;
      this.syncCoinVisual(c);
    }
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    magnetActive: boolean,
    magnetRange: number,
    onCollect: (x: number, y: number, z: number, fromMagnet: boolean) => void
  ): void {
    this.spinAngle += dt * 3.4;
    const collectRadiusSq = 1.32 * 1.32;
    const magnetRangeSq = magnetRange * magnetRange;

    for (let i = 0; i < MAX_COINS; i++) {
      const c = this.coins[i];
      if (!c.active) continue;

      // Cull behind player
      if (c.z > playerZ + 12) {
        c.active = false;
        this.hideCoinVisual(c);
        continue;
      }

      const dx = playerX - c.x;
      const dy = playerY + 1.05 - c.y;
      const dz = playerZ - c.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (magnetActive && distSq < magnetRangeSq) {
        c.pulledByMagnet = true;
        const pull = 1 - Math.exp(-15 * dt);
        c.x += dx * pull;
        c.y += dy * pull;
        c.z += dz * pull;
      } else {
        c.y = c.baseY + Math.sin(this.spinAngle * 1.2 + c.phase) * 0.14;
      }

      const ndx = playerX - c.x;
      const ndy = playerY + 1.0 - c.y;
      const ndz = playerZ - c.z;
      if (ndx * ndx + ndy * ndy + ndz * ndz < collectRadiusSq) {
        c.active = false;
        this.hideCoinVisual(c);
        onCollect(c.x, c.y, c.z, c.pulledByMagnet);
        continue;
      }

      this.syncCoinVisual(c);
    }
  }

  public dispose(): void {
    this.disposed = true;
    for (let i = 0; i < MAX_COINS; i++) {
      const c = this.coins[i];
      if (c.visual) {
        this.group.remove(c.visual);
        c.visual = null;
      }
    }
    this.template = null;
  }
}
