import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CoinManager } from './CoinManager';
import { ObstacleManager } from './ObstacleManager';
import { LANE_WIDTH } from './PlayerController';
import { PowerUpManager } from './PowerUpManager';

const SUBWAY_MODEL_URL = '/models/sub_way_surf_assets.glb';

// Measured from public/models/sub_way_surf_assets.glb:
// The 3 parallel rail centerlines sit at raw Z = 10.50, 12.70, 14.90 (2.20 raw units apart).
// Scaling by LANE_WIDTH / 2.20 aligns all 3 tracks dead-center under the game's lanes (-2.6, 0, +2.6).
const RAW_LANE_SPACING = 2.2;
const RAW_TRACK_CENTER_Z = 12.7;
const RAW_TRACK_SURFACE_Y = 1.366;
const RAW_TRACK_WIDTH = 5.8; // outer rails: 9.80..15.60

// How far ahead of the player to keep chunks spawned (prevents seeing the end of the road)
const VIEW_AHEAD_DISTANCE = 230;
// Recycle chunks once their far edge is this far behind the player
const RECYCLE_BEHIND_DISTANCE = 35;

type ChunkKind = 'cityA' | 'cityB' | 'cityC' | 'station' | 'skyline';

interface SubwayChunkBlueprint {
  kind: ChunkKind;
  template: THREE.Group;
  length: number; // world-space Z length after scaling
}

interface SubwayAssetsCache {
  normalizedFullModel: THREE.Group;
  computedScale: number;
  rawSize: THREE.Vector3;
  chunks: Record<ChunkKind, SubwayChunkBlueprint>;
  decorTrains: THREE.Object3D[];
}

interface ActiveSubwaySegment {
  group: THREE.Group;
  kind: ChunkKind;
  zStart: number;
  zEnd: number;
  isFallback?: boolean;
}

let cachedSubwayPromise: Promise<SubwayAssetsCache> | null = null;
let cachedSubwayResolved: SubwayAssetsCache | null = null;

function isPowerOfTwo(n: number): boolean {
  return Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
}

function shouldAvoidMipmaps(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /; wv\)|\bAndroid\b/i.test(navigator.userAgent);
}

function configureTexture(tex: THREE.Texture | null | undefined, maxAnisotropy: number, isColor: boolean): void {
  if (!tex) return;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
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

function findMeshByName(root: THREE.Object3D, targetName: string): THREE.Mesh | null {
  let found: THREE.Mesh | null = null;
  root.traverse((obj) => {
    if (!found && (obj as THREE.Mesh).isMesh && obj.name === targetName) {
      found = obj as THREE.Mesh;
    }
  });
  return found;
}

/**
 * Measures the exact track bed bounds along raw X and Z (filtering to the flat rail bed height
 * so overhanging buildings/roofs don't skew the seamless seam length or centerline).
 */
function measureRawBedBounds(mesh: THREE.Mesh): {
  xMin: number;
  xMax: number;
  zCenter: number;
  surfaceY: number;
} {
  mesh.updateWorldMatrix(true, false);
  const pos = mesh.geometry.getAttribute('position');
  const v = new THREE.Vector3();

  let xMin = Infinity;
  let xMax = -Infinity;
  let zSum = 0;
  let zCount = 0;
  let ySum = 0;
  let yCount = 0;

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    if (v.y >= 1.25 && v.y <= 1.55 && v.z >= 9.5 && v.z <= 16.0) {
      if (v.x < xMin) xMin = v.x;
      if (v.x > xMax) xMax = v.x;
      zSum += v.z;
      zCount += 1;
      ySum += v.y;
      yCount += 1;
    }
  }

  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || zCount === 0) {
    const box = new THREE.Box3().setFromObject(mesh);
    return {
      xMin: box.min.x,
      xMax: box.max.x,
      zCenter: RAW_TRACK_CENTER_Z,
      surfaceY: RAW_TRACK_SURFACE_Y,
    };
  }

  return {
    xMin,
    xMax,
    zCenter: zSum / zCount,
    surfaceY: ySum / yCount,
  };
}

/**
 * Clones one or more meshes from the un-transformed raw GLB scene into a normalized,
 * origin-centered, Y-surface-aligned, -Z-oriented seamless track chunk group whose
 * entering edge sits at local z = +length/2 and exiting edge sits at local z = -length/2.
 */
function buildNormalizedChunk(
  rawScene: THREE.Object3D,
  kind: ChunkKind,
  primaryMeshName: string,
  extraMeshNames: string[],
  scale: number
): SubwayChunkBlueprint {
  const primary = findMeshByName(rawScene, primaryMeshName);
  const group = new THREE.Group();
  group.name = `subway_chunk_${kind}`;

  if (!primary) {
    return { kind, template: group, length: 45 };
  }

  const bed = measureRawBedBounds(primary);
  const rawLen = Math.max(10, bed.xMax - bed.xMin);
  const rawMidX = (bed.xMin + bed.xMax) * 0.5;
  const worldLen = rawLen * scale;

  // Pivot applies the exact orientation (-PI/2 around Y maps raw -X -> -Z forward) and uniform scale.
  const inner = new THREE.Group();
  inner.rotation.y = -Math.PI / 2;
  inner.scale.setScalar(scale);

  // Offset in raw coordinates BEFORE rotation so:
  //   rawMidX   -> local z = 0
  //   bed.zCenter -> local x = 0
  //   bed.surfaceY -> local y = 0 (player runs directly on top of the rails!)
  const offsetGroup = new THREE.Group();
  offsetGroup.position.set(-rawMidX, -bed.surfaceY, -bed.zCenter);

  const allNames = [primaryMeshName, ...extraMeshNames];
  for (const name of allNames) {
    const src = findMeshByName(rawScene, name);
    if (!src) continue;
    src.updateWorldMatrix(true, false);
    const cloned = new THREE.Mesh(src.geometry, src.material);
    cloned.name = `${name}_decor`;
    cloned.applyMatrix4(src.matrixWorld);
    cloned.castShadow = false;
    cloned.receiveShadow = true;
    cloned.frustumCulled = true;
    offsetGroup.add(cloned);
  }

  inner.add(offsetGroup);
  group.add(inner);
  group.updateMatrixWorld(true);

  return {
    kind,
    template: group,
    length: worldLen,
  };
}

/**
 * Loads the Subway Surfers GLB once, performs full normalization (center X/Z, lowest point y=0,
 * scale to match the 3-lane road width, rotate long axis along -Z), logs the computed scale,
 * and builds modular seamless chunk blueprints + decorative train props.
 */
function loadSubwayAssetsOnce(
  hasSceneEnvironment: boolean,
  maxAnisotropy: number
): Promise<SubwayAssetsCache> {
  if (!cachedSubwayPromise) {
    const loader = new GLTFLoader();
    cachedSubwayPromise = new Promise<SubwayAssetsCache>((resolve, reject) => {
      loader.load(
        SUBWAY_MODEL_URL,
        (gltf) => {
          const rawScene = gltf.scene;
          rawScene.updateMatrixWorld(true);

          // 1. Configure materials & textures for crisp daylight rendering on both HW and SW WebGL
          rawScene.traverse((obj) => {
            if (!(obj as THREE.Mesh).isMesh) return;
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = false;
            mesh.receiveShadow = true;

            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const rawMat of mats) {
              if (!(rawMat as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue;
              const mat = rawMat as THREE.MeshStandardMaterial;

              configureTexture(mat.map, maxAnisotropy, true);
              configureTexture(mat.metalnessMap, maxAnisotropy, false);
              configureTexture(mat.roughnessMap, maxAnisotropy, false);
              configureTexture(mat.normalMap, maxAnisotropy, false);

              mat.side = THREE.DoubleSide;
              mat.transparent = false;
              mat.opacity = 1;
              mat.depthWrite = true;

              // Gently lift textures when running without a PMREM environment map (e.g. emulator)
              if (!hasSceneEnvironment && mat.map && !mat.emissiveMap) {
                mat.emissiveMap = mat.map;
                mat.emissive.setHex(0xffffff);
                mat.emissiveIntensity = 0.28;
              }
              mat.needsUpdate = true;
            }
          });

          // 2. Compute raw bounding box & normalize the full model per specification:
          //    center X and Z on origin, lowest point at y = 0, scale to match 3-lane road width,
          //    rotate so the long axis runs along -Z (player running direction).
          const rawBox = new THREE.Box3().setFromObject(rawScene);
          const rawSize = new THREE.Vector3();
          const rawCenter = new THREE.Vector3();
          rawBox.getSize(rawSize);
          rawBox.getCenter(rawCenter);

          const trackWidthScale = LANE_WIDTH / RAW_LANE_SPACING;
          const computedScale = trackWidthScale;

          console.log(
            `[SubwayRush] Loaded ${SUBWAY_MODEL_URL} — raw size: ${rawSize.x.toFixed(2)} x ${rawSize.y.toFixed(2)} x ${rawSize.z.toFixed(2)}, ` +
              `raw 3-lane width: ${RAW_TRACK_WIDTH.toFixed(2)}, computed scale: ${computedScale.toFixed(4)} ` +
              `(scaled 3-lane width: ${(RAW_TRACK_WIDTH * computedScale).toFixed(2)}m, lane spacing: ${(RAW_LANE_SPACING * computedScale).toFixed(2)}m)`
          );

          // Full normalized clone (centered X/Z, min.y = 0, rotated -PI/2 around Y -> long axis on -Z)
          const normalizedFullModel = new THREE.Group();
          normalizedFullModel.name = 'subway_rush_normalized_model';
          const fullPivot = rawScene.clone(true);
          fullPivot.position.set(-rawCenter.x, -rawBox.min.y, -rawCenter.z);
          const fullRot = new THREE.Group();
          fullRot.add(fullPivot);
          fullRot.rotation.y = -Math.PI / 2;
          fullRot.scale.setScalar(computedScale);
          normalizedFullModel.add(fullRot);

          // 3. Extract modular seamless track chunk blueprints directly from the loaded GLB.
          //    Each chunk keeps the rails centered at x=0, track surface at y=0, and connects end-to-end with zero gap.
          const chunks: Record<ChunkKind, SubwayChunkBlueprint> = {
            cityA: buildNormalizedChunk(
              rawScene,
              'cityA',
              'StaticMeshActor_237_Material_6_0',
              [],
              computedScale
            ),
            cityB: buildNormalizedChunk(
              rawScene,
              'cityB',
              'StaticMeshActor_236_Material_6_0',
              [],
              computedScale
            ),
            cityC: buildNormalizedChunk(
              rawScene,
              'cityC',
              'StaticMeshActor_238_Material_6_0',
              [],
              computedScale
            ),
            station: buildNormalizedChunk(
              rawScene,
              'station',
              'StaticMeshActor_256_Material_6_0',
              [
                'StaticMeshActor_260_Material_6_0',
                'StaticMeshActor_261_Material_6_0',
                'StaticMeshActor_280_Material_6_0',
              ],
              computedScale
            ),
            skyline: buildNormalizedChunk(
              rawScene,
              'skyline',
              'StaticMeshActor_247_Material_6_0',
              [],
              computedScale
            ),
          };

          // 4. Extract iconic train car meshes strictly as decoration (zero collision).
          //    They are placed on parallel outer siding tracks beside the wide skyline chunk
          //    so players see the Subway Surfers trains while sprinting cleanly through the 3 lanes.
          const decorTrainNames = [
            'bp_MovingTrain_Child_Child_Child_C_5_Material_7_0',
            'StaticMeshActor_274_Material_7_0',
            'StaticMeshActor_278_Material_7_0',
            'StaticMeshActor_270_Material_7_0',
          ];
          const decorTrains: THREE.Object3D[] = [];
          for (const tName of decorTrainNames) {
            const src = findMeshByName(rawScene, tName);
            if (!src) continue;
            src.updateWorldMatrix(true, false);
            const m = new THREE.Mesh(src.geometry, src.material);
            m.applyMatrix4(src.matrixWorld);
            const box = new THREE.Box3().setFromObject(m);
            const ctr = new THREE.Vector3();
            box.getCenter(ctr);

            const holder = new THREE.Group();
            const inner = new THREE.Group();
            const shifted = new THREE.Group();
            shifted.position.set(-ctr.x, -box.min.y, -ctr.z);
            shifted.add(m);
            inner.add(shifted);
            inner.rotation.y = -Math.PI / 2;
            inner.scale.setScalar(computedScale);
            holder.add(inner);
            holder.name = `decor_train_${tName}`;
            decorTrains.push(holder);
          }

          console.log(
            '[SubwayRush] Ready chunks:',
            Object.values(chunks)
              .map((c) => `${c.kind}=${c.length.toFixed(2)}m`)
              .join(', '),
            `| decor trains: ${decorTrains.length}`
          );

          const cache: SubwayAssetsCache = {
            normalizedFullModel,
            computedScale,
            rawSize,
            chunks,
            decorTrains,
          };
          cachedSubwayResolved = cache;
          resolve(cache);
        },
        undefined,
        (err) => {
          cachedSubwayPromise = null;
          console.error('[SubwayRush] Failed to load GLB:', err);
          reject(err);
        }
      );
    });
  }
  return cachedSubwayPromise;
}

/**
 * Endless track generator for the "Subway Rush" world powered by public/models/sub_way_surf_assets.glb.
 * Completely independent from the existing Ancient Jungle Temple TrackGenerator so the original
 * world remains 100% untouched. Reuses the exact same segment spawn/recycle pattern,
 * coin spawning, obstacle spawning, and power-up spawning for infinite runs.
 */
export class SubwayTrackGenerator {
  public readonly group = new THREE.Group();
  private readonly segments: ActiveSubwaySegment[] = [];
  private readonly hasSceneEnvironment: boolean;
  private readonly maxAnisotropy: number;
  private nextSpawnZ = 16;
  private chunkCounter = 0;
  private disposed = false;
  private assetsReady = false;
  private isLoading = false;
  private onReadyUpgradePending = false;

  // Lightweight urban fallback strip shown only for the split second while GLB loads the very first time
  private readonly fallbackRoadGeo = new THREE.BoxGeometry(8.8, 1.0, 46);
  private readonly fallbackRoadMat = new THREE.MeshStandardMaterial({
    color: 0x5c626a,
    roughness: 0.9,
    metalness: 0.08,
  });
  private readonly fallbackRailGeo = new THREE.BoxGeometry(0.14, 0.08, 46);
  private readonly fallbackRailMat = new THREE.MeshStandardMaterial({
    color: 0xc2cbd4,
    roughness: 0.35,
    metalness: 0.85,
  });
  private readonly fallbackCurbGeo = new THREE.BoxGeometry(1.1, 0.55, 46);
  private readonly fallbackCurbMat = new THREE.MeshStandardMaterial({
    color: 0xd9dce0,
    roughness: 0.85,
    metalness: 0.05,
  });

  // Seamless repeating chunk cycle mixing urban tracks, grand station overpass, and open skyline
  private readonly chunkCycle: ChunkKind[] = [
    'cityA',
    'cityB',
    'cityC',
    'station',
    'cityB',
    'cityA',
    'skyline',
    'cityC',
  ];

  // Track last run context so if GLB finishes loading mid-menu or mid-run, we immediately swap in real meshes
  private lastMode: 'menu' | 'run' = 'menu';
  private lastCoinsRef?: CoinManager;

  constructor(hasSceneEnvironment: boolean, maxAnisotropy: number) {
    this.hasSceneEnvironment = hasSceneEnvironment;
    this.maxAnisotropy = maxAnisotropy;
    this.group.name = 'subway_rush_track_group';
    this.group.visible = false;
  }

  public isLoaded(): boolean {
    return this.assetsReady && cachedSubwayResolved !== null;
  }

  private loadPromise: Promise<void> | null = null;

  /**
   * Triggers lazy one-time GLB loading when the user first selects/previews Subway Rush.
   * Returns a Promise that resolves once ready (never rejects so boot stays crash-safe).
   */
  public ensureLoaded(): Promise<void> {
    if (cachedSubwayResolved) {
      this.assetsReady = true;
      return Promise.resolve();
    }
    if (this.loadPromise) return this.loadPromise;
    this.isLoading = true;

    this.loadPromise = loadSubwayAssetsOnce(this.hasSceneEnvironment, this.maxAnisotropy)
      .then(() => {
        if (this.disposed) return;
        this.isLoading = false;
        this.assetsReady = true;
        if (this.onReadyUpgradePending) {
          this.onReadyUpgradePending = false;
          this.upgradeFallbacksInPlace();
        }
      })
      .catch(() => {
        this.isLoading = false;
        this.loadPromise = null;
      });
    return this.loadPromise;
  }

  public initMenuTrack(coins?: CoinManager): void {
    this.lastMode = 'menu';
    this.lastCoinsRef = coins;
    this.clearAll();
    this.nextSpawnZ = 18;
    this.chunkCounter = 0;
    this.ensureLoaded();

    // Fill menu vista straight ahead with seamless city track chunks
    while (this.nextSpawnZ > -VIEW_AHEAD_DISTANCE) {
      this.spawnNextChunk(false);
    }

    if (coins) {
      coins.spawnPattern(-6.5, 1, 'line', 1.2);
      coins.spawnPattern(-26, 0, 'diagonal', 1.1);
      coins.spawnPattern(-46, 1, 'arc', 1.0);
    }
  }

  public resetForRun(
    obstacles: ObstacleManager,
    coins: CoinManager,
    powerUps: PowerUpManager,
    coinDensity: number
  ): void {
    this.lastMode = 'run';
    this.lastCoinsRef = coins;
    this.clearAll();
    this.nextSpawnZ = 18;
    this.chunkCounter = 0;
    this.ensureLoaded();

    // Keep the first chunk entrance safe & welcoming, then spawn gameplay rows along the entire track ahead
    let chunkIdx = 0;
    while (this.nextSpawnZ > -VIEW_AHEAD_DISTANCE) {
      const seg = this.spawnNextChunk(true, obstacles, coins, powerUps, 0.1, coinDensity, chunkIdx === 0);
      if (chunkIdx === 0 && seg) {
        coins.spawnPattern(-7, 1, 'line', Math.max(1.2, coinDensity));
        coins.spawnPattern(-24, 1, 'bonus_wave', coinDensity);
      }
      chunkIdx += 1;
    }
  }

  public update(
    playerZ: number,
    difficulty: number,
    obstacles: ObstacleManager,
    coins: CoinManager,
    powerUps: PowerUpManager,
    coinDensity: number
  ): void {
    // 1. Recycle chunks whose far edge has passed well behind the player
    while (this.segments.length > 0 && this.segments[0].zEnd > playerZ + RECYCLE_BEHIND_DISTANCE) {
      const old = this.segments.shift()!;
      this.group.remove(old.group);
    }

    // 2. Spawn new seamless chunks ahead forever — never ends for any distance!
    while (this.nextSpawnZ > playerZ - VIEW_AHEAD_DISTANCE) {
      this.spawnNextChunk(true, obstacles, coins, powerUps, difficulty, coinDensity, false);
    }
  }

  private pickChunkKind(): ChunkKind {
    // Start with clean straight city tracks so the first impression is iconic Subway Surfers!
    if (this.chunkCounter === 0) return 'cityA';
    if (this.chunkCounter === 1) return 'cityB';
    return this.chunkCycle[this.chunkCounter % this.chunkCycle.length];
  }

  private spawnNextChunk(
    populateGameplay: boolean,
    obstacles?: ObstacleManager,
    coins?: CoinManager,
    powerUps?: PowerUpManager,
    difficulty = 0.2,
    coinDensity = 1.0,
    isSafeStartChunk = false
  ): ActiveSubwaySegment {
    const kind = this.pickChunkKind();
    this.chunkCounter += 1;

    const zStart = this.nextSpawnZ;
    let group: THREE.Group;
    let length: number;
    let isFallback = false;

    if (cachedSubwayResolved) {
      const bp = cachedSubwayResolved.chunks[kind];
      length = bp.length;
      group = bp.template.clone(true);

      // Add decorative parked subway trains strictly outside the 3 playable lanes on wide skyline chunks
      // (zero collision, purely visual Subway Surfers atmosphere!)
      if (kind === 'skyline' && cachedSubwayResolved.decorTrains.length > 0) {
        this.attachDecorativeTrains(group, length, cachedSubwayResolved.decorTrains);
      }
    } else {
      isFallback = true;
      this.onReadyUpgradePending = true;
      length = 46;
      group = this.createFallbackChunk();
    }

    const zEnd = zStart - length;
    const zMid = (zStart + zEnd) * 0.5;
    this.nextSpawnZ = zEnd;

    group.position.set(0, 0, zMid);
    this.group.add(group);

    const seg: ActiveSubwaySegment = { group, kind, zStart, zEnd, isFallback };
    this.segments.push(seg);

    // Populate the exact same existing obstacles, gold dragon coins, and power-ups on top of the subway track
    if (populateGameplay && obstacles && coins && powerUps) {
      this.populateChunkGameplay(
        zStart,
        zEnd,
        obstacles,
        coins,
        powerUps,
        difficulty,
        coinDensity,
        isSafeStartChunk
      );
    }

    return seg;
  }

  private populateChunkGameplay(
    zStart: number,
    zEnd: number,
    obstacles: ObstacleManager,
    coins: CoinManager,
    powerUps: PowerUpManager,
    difficulty: number,
    coinDensity: number,
    isSafeStartChunk: boolean
  ): void {
    // Space obstacle rows ~12.5m apart (matching the original 24m temple segment's 2 rows per segment rhythm)
    const rowSpacing = 12.5;
    const startOffset = isSafeStartChunk ? 36 : 6.5;

    for (let z = zStart - startOffset; z > zEnd + 5.5; z -= rowSpacing) {
      const row = obstacles.spawnFairRow(z, difficulty, false);
      const pattern =
        coinDensity > 1.8 && Math.random() < 0.45
          ? 'bonus_wave'
          : row.hasLowJumpObstacleInSafeLane
            ? 'arc'
            : Math.random() < 0.35
              ? 'diagonal'
              : 'line';

      coins.spawnPattern(z + 4.0, row.safeLane, pattern, coinDensity);

      if (Math.random() < 0.22) {
        powerUps.spawnRandomPickup(z + 5.4, row.safeLane);
      }
    }
  }

  /**
   * Adds cloned Subway Surfers train cars along the outer parallel siding area of the wide skyline chunk.
   * Purely decorative — never registered in ObstacleManager.
   */
  private attachDecorativeTrains(
    chunkGroup: THREE.Group,
    chunkLength: number,
    trainTemplates: THREE.Object3D[]
  ): void {
    const offsets = [
      { side: -1, xDist: 7.4, zOff: -chunkLength * 0.22, idx: 0 },
      { side: 1, xDist: 7.4, zOff: chunkLength * 0.08, idx: 1 },
      { side: -1, xDist: 10.6, zOff: chunkLength * 0.2, idx: 2 },
      { side: 1, xDist: 7.4, zOff: -chunkLength * 0.32, idx: 3 },
    ];
    for (const o of offsets) {
      const tmpl = trainTemplates[o.idx % trainTemplates.length];
      if (!tmpl) continue;
      const tClone = tmpl.clone(true);
      tClone.position.set(o.side * o.xDist, 0, o.zOff);
      chunkGroup.add(tClone);
    }
  }

  private createFallbackChunk(): THREE.Group {
    const g = new THREE.Group();
    const road = new THREE.Mesh(this.fallbackRoadGeo, this.fallbackRoadMat);
    road.position.y = -0.5;
    road.receiveShadow = true;
    g.add(road);

    for (const laneX of [-LANE_WIDTH, 0, LANE_WIDTH]) {
      for (const railOff of [-0.72, 0.72]) {
        const rail = new THREE.Mesh(this.fallbackRailGeo, this.fallbackRailMat);
        rail.position.set(laneX + railOff, 0.04, 0);
        g.add(rail);
      }
    }

    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(this.fallbackCurbGeo, this.fallbackCurbMat);
      curb.position.set(side * 4.9, 0.275, 0);
      g.add(curb);
    }

    return g;
  }

  /**
   * Seamlessly replaces any temporary fallback chunks with the real loaded GLB chunks
   * keeping their exact Z coordinates intact so there is zero gap or jump.
   */
  private upgradeFallbacksInPlace(): void {
    if (!cachedSubwayResolved) return;

    const hasFallbacks = this.segments.some((s) => s.isFallback);
    if (!hasFallbacks) return;

    const firstZStart = this.segments[0]?.zStart ?? 18;
    const targetEndZ = this.segments[this.segments.length - 1]?.zEnd ?? firstZStart - VIEW_AHEAD_DISTANCE;

    // Remove old fallback visuals cleanly
    for (const seg of this.segments) {
      this.group.remove(seg.group);
    }
    this.segments.length = 0;

    // Rebuild the exact same visible span with seamless real Subway GLB chunks
    this.nextSpawnZ = firstZStart;
    this.chunkCounter = 0;
    while (this.nextSpawnZ > targetEndZ) {
      this.spawnNextChunk(false);
    }

    if (this.lastMode === 'menu' && this.lastCoinsRef) {
      // Coins are already spawned in the right spots; nothing extra needed
    }
  }

  public getEnvironmentFlagsAt(_z: number): { overGap: boolean; inTunnel: boolean; onWater: boolean } {
    // Subway tracks are solid continuous ground with zero ravine gaps or water sheets
    return { overGap: false, inTunnel: false, onWater: false };
  }

  public clearAll(): void {
    for (const seg of this.segments) {
      this.group.remove(seg.group);
    }
    this.segments.length = 0;
  }

  public dispose(): void {
    this.disposed = true;
    this.clearAll();
    this.fallbackRoadGeo.dispose();
    this.fallbackRoadMat.dispose();
    this.fallbackRailGeo.dispose();
    this.fallbackRailMat.dispose();
    this.fallbackCurbGeo.dispose();
    this.fallbackCurbMat.dispose();
  }
}
