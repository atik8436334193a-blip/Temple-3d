import * as THREE from 'three';
import { ObstacleType } from '../types/game';
import { MaterialLibrary } from './MaterialLibrary';
import { LANE_POSITIONS, PlayerCollider } from './PlayerController';

export interface ActiveObstacle {
  id: number;
  type: ObstacleType;
  group: THREE.Group;
  lane: number;
  x: number;
  yMin: number;
  yMax: number;
  z: number;
  halfWidth: number;
  halfDepth: number;
  destroyed: boolean;
  nearMissAwarded: boolean;
  // Motion properties for dynamic traps
  swingPivot?: THREE.Group;
  boulderMesh?: THREE.Mesh;
  fallingMesh?: THREE.Mesh;
  phase: number;
  rollSpeed: number;
  fallStarted: boolean;
  fallY: number;
}

export interface CollisionOutcome {
  hit: boolean;
  shatteredObstacle: ActiveObstacle | null;
  nearMiss: boolean;
}

/**
 * Spawns composite multi-part 3D temple obstacles with guaranteed fair lane solutions,
 * animated moving hazards (rolling boulders, swinging blades, falling rocks, fire vents),
 * and accurate AABB collision + near-miss detection.
 */
export class ObstacleManager {
  public readonly group = new THREE.Group();
  private readonly obstacles: ActiveObstacle[] = [];
  private readonly materials: MaterialLibrary;
  private nextId = 1;
  private animTime = 0;

  constructor(materials: MaterialLibrary) {
    this.materials = materials;
  }

  public reset(): void {
    for (const obs of this.obstacles) {
      this.group.remove(obs.group);
      this.disposeObstacleGroup(obs.group);
    }
    this.obstacles.length = 0;
  }

  /**
   * Clears obstacles near the player when reviving or shattering with a shield.
   */
  public clearNearZ(playerZ: number, radius = 16): void {
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      if (Math.abs(obs.z - playerZ) < radius) {
        this.group.remove(obs.group);
        this.disposeObstacleGroup(obs.group);
        this.obstacles.splice(i, 1);
      }
    }
  }

  /**
   * Spawns a fair row of obstacles at world Z. Guarantees at least one passable path
   * (open lane, jumpable barrier, or slideable arch) and returns the recommended safe lane for coins.
   */
  public spawnFairRow(z: number, difficulty: number, isWaterSegment: boolean): {
    safeLane: number;
    hasLowJumpObstacleInSafeLane: boolean;
  } {
    const safeLane = Math.floor(Math.random() * 3);
    const blockedLanes = [0, 1, 2].filter((l) => l !== safeLane);

    // Choose whether to spawn 1 or 2 blocked lanes based on difficulty
    const blockCount = difficulty > 0.35 && Math.random() < 0.65 ? 2 : 1;
    const chosenBlocked = blockedLanes.slice(0, blockCount);

    for (const lane of chosenBlocked) {
      const pool: ObstacleType[] = isWaterSegment
        ? ['water_hazard', 'temple_wall', 'stone_barrier', 'fallen_tree']
        : difficulty > 0.45
          ? [
              'stone_barrier',
              'fallen_tree',
              'wooden_barricade',
              'temple_wall',
              'low_arch',
              'spikes',
              'rolling_boulder',
              'fire_trap',
              'swinging_blade',
              'falling_rock',
            ]
          : [
              'stone_barrier',
              'fallen_tree',
              'wooden_barricade',
              'temple_wall',
              'low_arch',
              'spikes',
              'fire_trap',
            ];

      const type = pool[Math.floor(Math.random() * pool.length)];
      this.createObstacle(type, lane, z);
    }

    // Occasionally place a jumpable or slideable obstacle in the safe lane (always fair!)
    let hasLowJumpObstacleInSafeLane = false;
    if (Math.random() < 0.32 + difficulty * 0.2) {
      if (Math.random() < 0.52) {
        const jumpable: ObstacleType[] = ['stone_barrier', 'fallen_tree', 'spikes', 'wooden_barricade'];
        this.createObstacle(jumpable[Math.floor(Math.random() * jumpable.length)], safeLane, z);
        hasLowJumpObstacleInSafeLane = true;
      } else {
        this.createObstacle('low_arch', safeLane, z);
      }
    }

    return { safeLane, hasLowJumpObstacleInSafeLane };
  }

  private createObstacle(type: ObstacleType, lane: number, z: number): void {
    const x = LANE_POSITIONS[lane];
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    let yMin = 0;
    let yMax = 1.15;
    let halfWidth = 0.95;
    let halfDepth = 0.55;
    let swingPivot: THREE.Group | undefined;
    let boulderMesh: THREE.Mesh | undefined;
    let fallingMesh: THREE.Mesh | undefined;
    let rollSpeed = 0;

    switch (type) {
      case 'stone_barrier': {
        // Multi-block carved ruin wall with beveled cap and moss trim
        const base = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.72, 0.78), this.materials.stoneRoadMat);
        base.position.y = 0.36;
        base.castShadow = true;
        base.receiveShadow = true;
        g.add(base);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.24, 0.92), this.materials.stoneTrimMat);
        cap.position.y = 0.84;
        cap.castShadow = true;
        g.add(cap);

        const ornament = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 0.85), this.materials.brassTrimMat);
        ornament.position.y = 0.45;
        g.add(ornament);
        yMax = 0.98;
        break;
      }

      case 'fallen_tree': {
        // Fallen mossy jungle log with side branch stubs & leaves
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 2.3, 10), this.materials.trunkMat);
        log.rotation.z = Math.PI / 2;
        log.position.y = 0.44;
        log.castShadow = true;
        g.add(log);

        const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.75, 7), this.materials.trunkMat);
        stub.position.set(0.55, 0.78, 0.15);
        stub.rotation.z = -0.5;
        g.add(stub);

        const moss = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), this.materials.foliageAltMat);
        moss.position.set(-0.4, 0.72, -0.1);
        moss.scale.set(1.5, 0.65, 1.1);
        g.add(moss);
        yMax = 0.92;
        break;
      }

      case 'wooden_barricade': {
        // Spiked timber temple barricade
        for (const sx of [-0.85, 0.85]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.15, 7), this.materials.trunkMat);
          post.position.set(sx, 0.58, 0);
          post.castShadow = true;
          g.add(post);
        }
        const plank1 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.26, 0.18), this.materials.woodPlankMat);
        plank1.position.set(0, 0.45, 0);
        plank1.castShadow = true;
        g.add(plank1);
        const plank2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.26, 0.18), this.materials.woodPlankMat);
        plank2.position.set(0, 0.86, 0);
        plank2.castShadow = true;
        g.add(plank2);
        const lash = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.95, 0.24), this.materials.ropeMat);
        lash.position.set(0, 0.55, 0);
        g.add(lash);
        yMax = 1.02;
        break;
      }

      case 'temple_wall': {
        // Tall impassable carved stone monolith pillar — must dodge left/right
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 1.25), this.materials.stoneDarkMat);
        plinth.position.y = 0.225;
        plinth.castShadow = true;
        g.add(plinth);

        const body = new THREE.Mesh(new THREE.BoxGeometry(1.78, 3.1, 1.05), this.materials.stoneRoadMat);
        body.position.y = 1.95;
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);

        const relief = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 1.12), this.materials.brassTrimMat);
        relief.position.y = 2.15;
        g.add(relief);

        const crown = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.35, 1.25), this.materials.stoneTrimMat);
        crown.position.y = 3.55;
        crown.castShadow = true;
        g.add(crown);
        yMax = 3.7;
        halfDepth = 0.62;
        break;
      }

      case 'low_arch': {
        // Overhead carved temple beam — must SLIDE underneath!
        for (const sx of [-1.05, 1.05]) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.2, 0.65), this.materials.stoneTrimMat);
          col.position.set(sx, 1.6, 0);
          col.castShadow = true;
          g.add(col);
        }
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.55, 0.85), this.materials.stoneRoadMat);
        lintel.position.y = 2.02;
        lintel.castShadow = true;
        g.add(lintel);

        // Hanging vines & gold warning band along bottom edge
        const warnBand = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.14, 0.9), this.materials.brassTrimMat);
        warnBand.position.y = 1.26;
        g.add(warnBand);

        yMin = 1.12; // Sliding player yTop is 0.85 -> safely slides under! Standing yTop is 1.78 -> hits!
        yMax = 3.1;
        halfWidth = 1.02;
        halfDepth = 0.5;
        break;
      }

      case 'spikes': {
        // Stone floor grate with gleaming steel spikes — jump over
        const slab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 1.0), this.materials.stoneDarkMat);
        slab.position.y = 0.08;
        g.add(slab);
        for (let sx = -0.7; sx <= 0.71; sx += 0.46) {
          for (const sz of [-0.22, 0.22]) {
            const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.78, 6), this.materials.steelBladeMat);
            spike.position.set(sx, 0.48, sz);
            spike.castShadow = true;
            g.add(spike);
          }
        }
        yMax = 0.86;
        halfDepth = 0.52;
        break;
      }

      case 'rolling_boulder': {
        // Carved ancient rolling stone sphere moving toward player!
        boulderMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), this.materials.stoneRoadMat);
        boulderMesh.position.y = 0.95;
        boulderMesh.castShadow = true;
        g.add(boulderMesh);

        const band = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.07, 6, 16), this.materials.brassTrimMat);
        boulderMesh.add(band);
        yMax = 1.9;
        halfWidth = 0.85;
        halfDepth = 0.85;
        rollSpeed = 6.5;
        break;
      }

      case 'fire_trap': {
        // Flaming stone temple burner vent
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.86, 0.3, 10), this.materials.stoneDarkMat);
        vent.position.y = 0.15;
        g.add(vent);

        const flame1 = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.35, 8), this.materials.fireMat);
        flame1.position.y = 0.85;
        g.add(flame1);

        const flame2 = new THREE.Mesh(
          new THREE.ConeGeometry(0.32, 0.95, 6),
          new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.9 })
        );
        flame2.position.y = 0.72;
        g.add(flame2);

        yMax = 1.2;
        halfWidth = 0.78;
        halfDepth = 0.65;
        break;
      }

      case 'swinging_blade': {
        // Tall overhead gantry with swinging temple pendulum axe
        const topBeam = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.35, 0.45), this.materials.stoneDarkMat);
        topBeam.position.y = 4.6;
        g.add(topBeam);

        swingPivot = new THREE.Group();
        swingPivot.position.set(0, 4.5, 0);
        g.add(swingPivot);

        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.1, 6), this.materials.stoneDarkMat);
        rod.position.y = -1.55;
        swingPivot.add(rod);

        const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.1, 14, 1, false, 0, Math.PI), this.materials.steelBladeMat);
        blade.rotation.z = Math.PI / 2;
        blade.rotation.y = Math.PI / 2;
        blade.position.y = -3.1;
        blade.castShadow = true;
        swingPivot.add(blade);

        yMin = 0.45;
        yMax = 2.15;
        halfWidth = 0.78;
        halfDepth = 0.38;
        break;
      }

      case 'falling_rock': {
        // Warning ground shadow + rock that drops when player approaches
        const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.85), this.materials.contactShadowMat);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.y = 0.04;
        g.add(shadow);

        fallingMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.86, 0), this.materials.stoneTrimMat);
        fallingMesh.position.y = 7.8;
        fallingMesh.castShadow = true;
        g.add(fallingMesh);

        yMax = 1.65;
        halfWidth = 0.8;
        halfDepth = 0.75;
        break;
      }

      case 'water_hazard': {
        // Swirling deep rapids & jagged reef rocks
        const swirl = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.14, 14), this.materials.waterMat);
        swirl.position.y = 0.08;
        g.add(swirl);
        for (const ox of [-0.45, 0.35]) {
          const rock = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 6), this.materials.stoneDarkMat);
          rock.position.set(ox, 0.48, ox * 0.4);
          rock.castShadow = true;
          g.add(rock);
        }
        yMax = 0.95;
        halfWidth = 0.88;
        halfDepth = 0.7;
        break;
      }
    }

    this.group.add(g);
    this.obstacles.push({
      id: this.nextId++,
      type,
      group: g,
      lane,
      x,
      yMin,
      yMax,
      z,
      halfWidth,
      halfDepth,
      destroyed: false,
      nearMissAwarded: false,
      swingPivot,
      boulderMesh,
      fallingMesh,
      phase: Math.random() * Math.PI * 2,
      rollSpeed,
      fallStarted: false,
      fallY: 7.8,
    });
  }

  public updateAndCollide(
    dt: number,
    player: PlayerCollider,
    isInvincibleOrBoost: boolean,
    onRockLand?: (x: number, z: number) => void
  ): CollisionOutcome {
    this.animTime += dt;
    let hit = false;
    let shatteredObstacle: ActiveObstacle | null = null;
    let nearMiss = false;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];

      // Cull obstacles well behind the player
      if (obs.z > player.z + 14 || obs.destroyed) {
        this.group.remove(obs.group);
        this.disposeObstacleGroup(obs.group);
        this.obstacles.splice(i, 1);
        continue;
      }

      // Animate dynamic obstacles
      if (obs.type === 'rolling_boulder' && obs.boulderMesh) {
        if (Math.abs(obs.z - player.z) < 48) {
          obs.z += obs.rollSpeed * dt;
          obs.group.position.z = obs.z;
          obs.boulderMesh.rotation.x += obs.rollSpeed * dt * 1.1;
        }
      } else if (obs.type === 'swinging_blade' && obs.swingPivot) {
        const angle = Math.sin(this.animTime * 2.5 + obs.phase) * 0.72;
        obs.swingPivot.rotation.z = angle;
        // Effective x shifts slightly with pendulum angle
        obs.x = LANE_POSITIONS[obs.lane] + Math.sin(angle) * 2.2;
      } else if (obs.type === 'falling_rock' && obs.fallingMesh) {
        const distZ = player.z - obs.z;
        if (!obs.fallStarted && distZ > 0 && distZ < 24) {
          obs.fallStarted = true;
        }
        if (obs.fallStarted && obs.fallY > 0.82) {
          obs.fallY = Math.max(0.82, obs.fallY - 19 * dt);
          obs.fallingMesh.position.y = obs.fallY;
          obs.fallingMesh.rotation.x += dt * 4;
          if (obs.fallY <= 0.83 && onRockLand) {
            onRockLand(obs.x, obs.z);
          }
        }
      } else if (obs.type === 'fire_trap') {
        const flicker = 0.86 + Math.sin(this.animTime * 16 + obs.phase) * 0.18;
        obs.group.scale.y = flicker;
      }

      // Falling rock isn't lethal until it nears ground level
      const effectiveYMin = obs.type === 'falling_rock' ? Math.max(0, obs.fallY - 0.8) : obs.yMin;
      const effectiveYMax = obs.type === 'falling_rock' ? obs.fallY + 0.8 : obs.yMax;

      // Precise AABB intersection
      const overlapX = Math.abs(player.x - obs.x) < player.halfWidth + obs.halfWidth;
      const overlapZ = Math.abs(player.z - obs.z) < player.halfDepth + obs.halfDepth;
      const overlapY = player.yTop > effectiveYMin + 0.08 && player.yBottom < effectiveYMax - 0.08;

      if (overlapX && overlapZ && overlapY) {
        if (isInvincibleOrBoost) {
          obs.destroyed = true;
          shatteredObstacle = obs;
        } else {
          hit = true;
          shatteredObstacle = obs;
        }
        continue;
      }

      // Near-miss bonus check when passing closely beside/over an obstacle
      if (!obs.nearMissAwarded && obs.z > player.z + 0.4 && obs.z < player.z + 2.5) {
        const closeX = Math.abs(player.x - obs.x) < obs.halfWidth + 1.1;
        if (closeX) {
          obs.nearMissAwarded = true;
          nearMiss = true;
        }
      }
    }

    return { hit, shatteredObstacle, nearMiss };
  }

  private disposeObstacleGroup(group: THREE.Group): void {
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry.dispose();
        // Keep shared library materials intact; only dispose custom temporary materials
        const mat = mesh.material;
        if (!Array.isArray(mat) && mat instanceof THREE.MeshBasicMaterial && mat.color.getHex() === 0xffe066) {
          mat.dispose();
        }
      }
    });
  }

  public dispose(): void {
    this.reset();
  }
}
