import * as THREE from 'three';
import { SegmentType } from '../types/game';
import { MaterialLibrary } from './MaterialLibrary';
import { CoinManager } from './CoinManager';
import { ObstacleManager } from './ObstacleManager';
import { PowerUpManager } from './PowerUpManager';

export const SEGMENT_LENGTH = 24;
const TRACK_WIDTH = 8.4;
const ACTIVE_SEGMENTS = 10;

interface TrackSegment {
  group: THREE.Group;
  type: SegmentType;
  zStart: number; // Closer to +Z (entering edge)
  zEnd: number;   // Further toward -Z (exiting edge)
  gapStartZ?: number;
  gapEndZ?: number;
  isTunnel: boolean;
  isWater: boolean;
  torchFlames: THREE.Mesh[];
}

/**
 * Modular procedural ancient temple track generator with recycled segments,
 * lush tropical trees, temple ruins, wooden suspension bridges, stone tunnels,
 * waterfalls, deep ravines, flickering braziers, and natural cliff perimeters.
 */
export class TrackGenerator {
  public readonly group = new THREE.Group();
  private readonly segments: TrackSegment[] = [];
  private readonly materials: MaterialLibrary;
  private nextSpawnZ = 16;
  private segmentCounter = 0;
  private flamePhase = 0;

  // Shared reusable geometries to minimize memory & draw overhead
  private readonly roadGeo = new THREE.BoxGeometry(TRACK_WIDTH, 1.4, SEGMENT_LENGTH);
  private readonly curbGeo = new THREE.BoxGeometry(0.65, 0.55, SEGMENT_LENGTH);
  private readonly cliffGeo = new THREE.BoxGeometry(26, 22, SEGMENT_LENGTH + 0.4);
  private readonly floorAbyssGeo = new THREE.PlaneGeometry(70, SEGMENT_LENGTH + 0.5);
  private readonly pillarBaseGeo = new THREE.BoxGeometry(1.5, 0.6, 1.5);
  private readonly pillarShaftGeo = new THREE.CylinderGeometry(0.46, 0.54, 6.2, 8);
  private readonly pillarCapGeo = new THREE.BoxGeometry(1.6, 0.5, 1.6);
  private readonly trunkGeo = new THREE.CylinderGeometry(0.32, 0.58, 6.5, 7);
  private readonly canopyBigGeo = new THREE.DodecahedronGeometry(2.5, 0);
  private readonly canopySmallGeo = new THREE.DodecahedronGeometry(1.7, 0);
  private readonly boulderGeo = new THREE.DodecahedronGeometry(1.4, 0);
  private readonly flameGeo = new THREE.ConeGeometry(0.24, 0.65, 6);
  private readonly brazierGeo = new THREE.CylinderGeometry(0.42, 0.25, 0.55, 8);
  private readonly sunbeamGeo = new THREE.PlaneGeometry(3.2, 18);

  constructor(materials: MaterialLibrary) {
    this.materials = materials;
  }

  public initMenuTrack(coins?: CoinManager): void {
    this.clearAll();
    this.nextSpawnZ = 16;
    this.segmentCounter = 0;

    // Build initial grand temple vista extending ahead of the explorer
    for (let i = 0; i < ACTIVE_SEGMENTS; i++) {
      const type: SegmentType =
        i === 0 ? 'temple' : i === 1 ? 'straight' : i === 2 ? 'temple' : i === 3 ? 'bridge' : 'straight';
      this.spawnSegment(type, false);
    }

    // Add welcoming gold coin trail along the live menu vista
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
    this.clearAll();
    this.nextSpawnZ = 16;
    this.segmentCounter = 0;

    for (let i = 0; i < ACTIVE_SEGMENTS; i++) {
      // First 2 segments are safe welcome runway with immediate inviting coins
      const safeIntro = i < 2;
      const type: SegmentType = safeIntro ? (i === 0 ? 'temple' : 'straight') : this.pickNextSegmentType();
      this.spawnSegment(type, !safeIntro, obstacles, coins, powerUps, 0.1, coinDensity);
      if (i === 0) {
        coins.spawnPattern(-7, 1, 'line', Math.max(1.2, coinDensity));
      } else if (i === 1) {
        coins.spawnPattern(-24, 1, 'bonus_wave', coinDensity);
      }
    }
  }

  public update(
    dt: number,
    playerZ: number,
    difficulty: number,
    obstacles: ObstacleManager,
    coins: CoinManager,
    powerUps: PowerUpManager,
    coinDensity: number
  ): void {
    this.flamePhase += dt * 11;

    // Flicker torch flames
    for (const seg of this.segments) {
      for (let i = 0; i < seg.torchFlames.length; i++) {
        const f = seg.torchFlames[i];
        f.scale.y = 0.85 + Math.sin(this.flamePhase + i * 2.1) * 0.22;
        f.scale.x = 0.9 + Math.cos(this.flamePhase * 0.8 + i) * 0.12;
      }
    }

    // Recycle segments behind camera and generate new segments ahead
    while (this.segments.length > 0 && this.segments[0].zEnd > playerZ + 22) {
      const old = this.segments.shift()!;
      this.group.remove(old.group);
    }

    while (this.segments.length < ACTIVE_SEGMENTS) {
      const type = this.pickNextSegmentType();
      this.spawnSegment(type, true, obstacles, coins, powerUps, difficulty, coinDensity);
    }
  }

  public getEnvironmentFlagsAt(z: number): { overGap: boolean; inTunnel: boolean; onWater: boolean } {
    for (const seg of this.segments) {
      if (z <= seg.zStart && z >= seg.zEnd) {
        const overGap =
          seg.gapStartZ !== undefined &&
          seg.gapEndZ !== undefined &&
          z <= seg.gapStartZ &&
          z >= seg.gapEndZ;
        return { overGap, inTunnel: seg.isTunnel, onWater: seg.isWater };
      }
    }
    return { overGap: false, inTunnel: false, onWater: false };
  }

  private pickNextSegmentType(): SegmentType {
    const types: SegmentType[] = [
      'straight',
      'temple',
      'bridge',
      'tunnel',
      'water',
      'mountain',
      'gap',
      'left_turn',
      'right_turn',
    ];
    // Prevent back-to-back gaps for fair gameplay
    const last = this.segments[this.segments.length - 1]?.type;
    let pick = types[Math.floor(Math.random() * types.length)];
    if (last === 'gap' && pick === 'gap') pick = 'straight';
    return pick;
  }

  private spawnSegment(
    type: SegmentType,
    populateGameplay: boolean,
    obstacles?: ObstacleManager,
    coins?: CoinManager,
    powerUps?: PowerUpManager,
    difficulty = 0.2,
    coinDensity = 1.0
  ): void {
    const zStart = this.nextSpawnZ;
    const zEnd = zStart - SEGMENT_LENGTH;
    const zMid = (zStart + zEnd) * 0.5;
    this.nextSpawnZ = zEnd;
    this.segmentCounter += 1;

    const g = new THREE.Group();
    g.position.set(0, 0, zMid);

    const torchFlames: THREE.Mesh[] = [];
    let gapStartZ: number | undefined;
    let gapEndZ: number | undefined;
    const isTunnel = type === 'tunnel';
    const isWater = type === 'water';

    // 1. Road Deck Construction per Segment Type
    if (type === 'gap') {
      // Broken ancient bridge with a jumpable 5.4m ravine gap in the middle!
      const halfDeckLen = (SEGMENT_LENGTH - 5.2) / 2;
      const frontDeck = new THREE.Mesh(
        new THREE.BoxGeometry(TRACK_WIDTH, 1.4, halfDeckLen),
        this.materials.stoneRoadMat
      );
      frontDeck.position.set(0, -0.7, SEGMENT_LENGTH / 2 - halfDeckLen / 2);
      frontDeck.receiveShadow = true;
      g.add(frontDeck);

      const backDeck = new THREE.Mesh(
        new THREE.BoxGeometry(TRACK_WIDTH, 1.4, halfDeckLen),
        this.materials.stoneRoadMat
      );
      backDeck.position.set(0, -0.7, -(SEGMENT_LENGTH / 2 - halfDeckLen / 2));
      backDeck.receiveShadow = true;
      g.add(backDeck);

      // Broken timber warning edge planks
      const edgeWarn = new THREE.Mesh(
        new THREE.BoxGeometry(TRACK_WIDTH + 0.2, 0.18, 0.55),
        this.materials.brassTrimMat
      );
      edgeWarn.position.set(0, 0.04, 2.75);
      g.add(edgeWarn);

      gapStartZ = zMid + 2.3;
      gapEndZ = zMid - 2.3;

      // Flowing river / lava deep below the ravine
      const abyssWater = new THREE.Mesh(this.floorAbyssGeo, this.materials.waterMat);
      abyssWater.rotation.x = -Math.PI / 2;
      abyssWater.position.y = -7.2;
      g.add(abyssWater);
    } else if (type === 'bridge') {
      // Wooden suspension bridge with rope handrails & wooden posts
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(TRACK_WIDTH - 0.3, 0.55, SEGMENT_LENGTH),
        this.materials.woodPlankMat
      );
      deck.position.y = -0.275;
      deck.receiveShadow = true;
      g.add(deck);

      for (const side of [-1, 1]) {
        const ropeTop = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.06, SEGMENT_LENGTH, 6),
          this.materials.ropeMat
        );
        ropeTop.rotation.x = Math.PI / 2;
        ropeTop.position.set(side * (TRACK_WIDTH / 2 - 0.1), 1.35, 0);
        g.add(ropeTop);

        const ropeMid = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, SEGMENT_LENGTH, 6),
          this.materials.ropeMat
        );
        ropeMid.rotation.x = Math.PI / 2;
        ropeMid.position.set(side * (TRACK_WIDTH / 2 - 0.1), 0.72, 0);
        g.add(ropeMid);

        for (let pz = -SEGMENT_LENGTH / 2 + 2; pz <= SEGMENT_LENGTH / 2 - 2; pz += 6) {
          const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.16, 2.2, 7),
            this.materials.trunkMat
          );
          post.position.set(side * (TRACK_WIDTH / 2 - 0.1), 0.65, pz);
          post.castShadow = true;
          g.add(post);
        }
      }

      const river = new THREE.Mesh(this.floorAbyssGeo, this.materials.waterMat);
      river.rotation.x = -Math.PI / 2;
      river.position.y = -6.8;
      g.add(river);
    } else {
      // Solid stone temple road + raised mossy stone curbs
      const road = new THREE.Mesh(this.roadGeo, this.materials.stoneRoadMat);
      road.position.y = -0.7;
      road.receiveShadow = true;
      g.add(road);

      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(this.curbGeo, this.materials.stoneTrimMat);
        curb.position.set(side * (TRACK_WIDTH / 2 + 0.25), 0.25, 0);
        curb.receiveShadow = true;
        curb.castShadow = true;
        g.add(curb);
      }

      // Shallow flowing water sheet on water segments
      if (type === 'water') {
        const shallow = new THREE.Mesh(
          new THREE.PlaneGeometry(TRACK_WIDTH - 0.2, SEGMENT_LENGTH),
          this.materials.waterMat
        );
        shallow.rotation.x = -Math.PI / 2;
        shallow.position.y = 0.04;
        g.add(shallow);
      }

      // Flanking jungle/canyon terrain ledges (natural perimeter so track never floats in a void)
      for (const side of [-1, 1]) {
        const cliff = new THREE.Mesh(this.cliffGeo, this.materials.terrainMat);
        cliff.position.set(side * (TRACK_WIDTH / 2 + 13.4), -9.6, 0);
        cliff.receiveShadow = true;
        g.add(cliff);
      }
    }

    // 2. Architectural Features per Segment Type
    if (type === 'tunnel') {
      // Carved stone temple tunnel vault with interior torch sconces
      for (let tz = -SEGMENT_LENGTH / 2 + 3; tz <= SEGMENT_LENGTH / 2 - 3; tz += 6) {
        for (const side of [-1, 1]) {
          const wall = new THREE.Mesh(
            new THREE.BoxGeometry(1.3, 6.2, 5.8),
            this.materials.stoneDarkMat
          );
          wall.position.set(side * (TRACK_WIDTH / 2 + 0.8), 3.0, tz);
          wall.receiveShadow = true;
          g.add(wall);
        }
        const roof = new THREE.Mesh(
          new THREE.BoxGeometry(TRACK_WIDTH + 3.0, 1.25, 6.0),
          this.materials.stoneTrimMat
        );
        roof.position.set(0, 5.95, tz);
        g.add(roof);
      }
      this.addTorchBrazier(g, -(TRACK_WIDTH / 2 + 0.1), 0, torchFlames);
      this.addTorchBrazier(g, TRACK_WIDTH / 2 + 0.1, 0, torchFlames);
    } else if (type === 'temple' || type === 'left_turn' || type === 'right_turn') {
      // Colonnade temple pillars + golden frieze arch + flickering braziers + sunbeams
      for (const pz of [-6, 6]) {
        for (const side of [-1, 1]) {
          this.addTemplePillar(g, side * (TRACK_WIDTH / 2 + 1.2), pz);
        }
      }
      const archBeam = new THREE.Mesh(
        new THREE.BoxGeometry(TRACK_WIDTH + 3.8, 0.95, 1.35),
        this.materials.stoneTrimMat
      );
      archBeam.position.set(0, 6.6, -6);
      archBeam.castShadow = true;
      g.add(archBeam);

      const archGold = new THREE.Mesh(
        new THREE.BoxGeometry(TRACK_WIDTH + 1.6, 0.25, 1.45),
        this.materials.brassTrimMat
      );
      archGold.position.set(0, 6.2, -6);
      g.add(archGold);

      this.addTorchBrazier(g, -(TRACK_WIDTH / 2 + 0.85), 2, torchFlames);
      this.addTorchBrazier(g, TRACK_WIDTH / 2 + 0.85, 2, torchFlames);

      // Scenic turn signifier monoliths for left_turn / right_turn
      if (type === 'left_turn' || type === 'right_turn') {
        const dir = type === 'left_turn' ? -1 : 1;
        const chevron = new THREE.Mesh(
          new THREE.ConeGeometry(0.55, 1.3, 4),
          this.materials.brassTrimMat
        );
        chevron.rotation.z = -dir * Math.PI * 0.5;
        chevron.position.set(dir * (TRACK_WIDTH / 2 + 1.5), 3.4, 0);
        g.add(chevron);
      }

      // Volumetric sunbeam shaft
      const beam = new THREE.Mesh(this.sunbeamGeo, this.materials.sunbeamMat);
      beam.position.set((this.segmentCounter % 2 === 0 ? 1 : -1) * 2.2, 6.5, 0);
      beam.rotation.z = 0.28;
      beam.rotation.y = 0.35;
      g.add(beam);
    } else if (type === 'mountain' || type === 'water') {
      // Cascading cliffside waterfall + mossy giant rocks
      const wfSide = this.segmentCounter % 2 === 0 ? 1 : -1;
      const cliffWall = new THREE.Mesh(
        new THREE.BoxGeometry(8, 17, 14),
        this.materials.stoneDarkMat
      );
      cliffWall.position.set(wfSide * (TRACK_WIDTH / 2 + 9.5), 4.5, -2);
      g.add(cliffWall);

      const waterfall = new THREE.Mesh(
        new THREE.PlaneGeometry(3.8, 16),
        this.materials.waterMat
      );
      waterfall.position.set(wfSide * (TRACK_WIDTH / 2 + 5.4), 4.0, -2);
      waterfall.rotation.y = -wfSide * Math.PI / 2;
      g.add(waterfall);
    }

    // 3. Lush Jungle Trees & Rocks along outer flanks (except inside solid tunnel walls)
    if (type !== 'tunnel' && type !== 'bridge' && type !== 'gap') {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          const tx = side * (TRACK_WIDTH / 2 + 3.2 + Math.random() * 4.2);
          const tz = (i === 0 ? -5.5 : 5.5) + (Math.random() - 0.5) * 3.0;
          this.addCompositeTree(g, tx, tz, 0.85 + Math.random() * 0.45);
        }
        // Ground boulder outcrop
        const rock = new THREE.Mesh(this.boulderGeo, this.materials.stoneDarkMat);
        rock.position.set(side * (TRACK_WIDTH / 2 + 2.3 + Math.random() * 1.8), 0.7, (Math.random() - 0.5) * 14);
        rock.scale.set(0.8 + Math.random() * 0.6, 0.6 + Math.random() * 0.5, 0.8 + Math.random() * 0.6);
        rock.rotation.set(Math.random(), Math.random(), Math.random());
        g.add(rock);
      }
    }

    this.group.add(g);
    this.segments.push({
      group: g,
      type,
      zStart,
      zEnd,
      gapStartZ,
      gapEndZ,
      isTunnel,
      isWater,
      torchFlames,
    });

    // 4. Populate Gameplay Obstacles, Coins & Power-Ups fairly
    if (populateGameplay && obstacles && coins && powerUps) {
      if (type === 'gap') {
        // Place a helpful coin jump arc directly across the ravine!
        const safeLane = Math.floor(Math.random() * 3);
        coins.spawnPattern(zMid + 4.2, safeLane, 'arc', coinDensity);
        return;
      }

      // Spawn 1 or 2 fair obstacle rows spaced generously apart along the 24m segment
      const row1Z = zStart - 6.5;
      const row1 = obstacles.spawnFairRow(row1Z, difficulty, isWater);

      // Spawn coins in safe lane (arc if jumpable barrier, line/diagonal/wave otherwise)
      const coinPattern =
        coinDensity > 1.8 && Math.random() < 0.45
          ? 'bonus_wave'
          : row1.hasLowJumpObstacleInSafeLane
            ? 'arc'
            : Math.random() < 0.35
              ? 'diagonal'
              : 'line';
      coins.spawnPattern(row1Z + 4.0, row1.safeLane, coinPattern, coinDensity);

      if (difficulty > 0.22 || Math.random() < 0.72) {
        const row2Z = zStart - 18.0;
        const row2 = obstacles.spawnFairRow(row2Z, difficulty, isWater);
        if (Math.random() < 0.65) {
          coins.spawnPattern(
            row2Z + 3.5,
            row2.safeLane,
            row2.hasLowJumpObstacleInSafeLane ? 'arc' : 'line',
            coinDensity
          );
        }
        if (Math.random() < 0.24) {
          powerUps.spawnRandomPickup(row2Z + 5.2, row2.safeLane);
        }
      } else if (Math.random() < 0.22) {
        powerUps.spawnRandomPickup(zEnd + 5.0, row1.safeLane);
      }
    }
  }

  private addTemplePillar(parent: THREE.Group, x: number, z: number): void {
    const base = new THREE.Mesh(this.pillarBaseGeo, this.materials.stoneDarkMat);
    base.position.set(x, 0.3, z);
    parent.add(base);

    const shaft = new THREE.Mesh(this.pillarShaftGeo, this.materials.stoneRoadMat);
    shaft.position.set(x, 3.6, z);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    parent.add(shaft);

    const cap = new THREE.Mesh(this.pillarCapGeo, this.materials.stoneTrimMat);
    cap.position.set(x, 6.8, z);
    parent.add(cap);
  }

  private addTorchBrazier(parent: THREE.Group, x: number, z: number, flames: THREE.Mesh[]): void {
    const stand = new THREE.Mesh(this.brazierGeo, this.materials.stoneDarkMat);
    stand.position.set(x, 1.35, z);
    parent.add(stand);

    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, 1.1, 6),
      this.materials.stoneTrimMat
    );
    post.position.set(x, 0.55, z);
    parent.add(post);

    const flame = new THREE.Mesh(this.flameGeo, this.materials.fireMat);
    flame.position.set(x, 1.9, z);
    parent.add(flame);
    flames.push(flame);
  }

  private addCompositeTree(parent: THREE.Group, x: number, z: number, scale: number): void {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);

    const trunk = new THREE.Mesh(this.trunkGeo, this.materials.trunkMat);
    trunk.position.y = 3.2;
    trunk.rotation.z = (Math.random() - 0.5) * 0.14;
    trunk.castShadow = true;
    tree.add(trunk);

    const c1 = new THREE.Mesh(this.canopyBigGeo, this.materials.foliageMat);
    c1.position.set(0, 6.4, 0);
    c1.scale.set(1.2, 0.72, 1.2);
    c1.castShadow = true;
    tree.add(c1);

    const c2 = new THREE.Mesh(this.canopySmallGeo, this.materials.foliageAltMat);
    c2.position.set(1.3, 5.6, 0.7);
    c2.scale.set(1.1, 0.7, 1.1);
    tree.add(c2);

    const c3 = new THREE.Mesh(this.canopySmallGeo, this.materials.foliageMat);
    c3.position.set(-1.2, 5.8, -0.6);
    c3.scale.set(1.05, 0.7, 1.05);
    tree.add(c3);

    parent.add(tree);
  }

  private clearAll(): void {
    for (const seg of this.segments) {
      this.group.remove(seg.group);
    }
    this.segments.length = 0;
  }

  public dispose(): void {
    this.clearAll();
    const geos = [
      this.roadGeo,
      this.curbGeo,
      this.cliffGeo,
      this.floorAbyssGeo,
      this.pillarBaseGeo,
      this.pillarShaftGeo,
      this.pillarCapGeo,
      this.trunkGeo,
      this.canopyBigGeo,
      this.canopySmallGeo,
      this.boulderGeo,
      this.flameGeo,
      this.brazierGeo,
      this.sunbeamGeo,
    ];
    for (const g of geos) g.dispose();
  }
}
