import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { getCharacterById } from '../data/gameData';
import { CharacterCustomization, CharacterId } from '../types/game';
import {
  instantiateRealisticHumanRig,
  preloadRealisticHumanAssets,
} from './HumanGltfLoader';
import { MaterialLibrary } from './MaterialLibrary';
import type { ActiveObstacle } from './ObstacleManager';
import {
  DeathFallDirection,
  PlayerAnimMode,
  PlayerAnimationController,
  PlayerRig,
} from './PlayerAnimationController';
import { RealisticHumanBuilder } from './RealisticHumanBuilder';

export const LANE_WIDTH = 2.6;
export const LANE_POSITIONS = [-LANE_WIDTH, 0, LANE_WIDTH];

export interface PlayerCollider {
  x: number;
  yBottom: number;
  yTop: number;
  z: number;
  halfWidth: number;
  halfDepth: number;
}

/**
 * Realistic full-body 67-bone rigged 3D adult male human controller.
 * Loads the sculpted PBR GLB human model + motion-captured Idle/Walk/Run/Jump/Fall/Crouch
 * animations from /models/ while preserving exact 3-lane physics, collision box,
 * camera tracking anchor, running direction (-Z), jump/double-jump, slide/roll, and coyote time.
 */
export class PlayerController {
  public readonly group = new THREE.Group();
  public rig: PlayerRig;
  public readonly animator = new PlayerAnimationController();

  public laneIndex = 1; // 0 = left, 1 = center, 2 = right
  public x = 0;
  public y = 0;
  public z = 0;
  public vy = 0;
  public vx = 0;

  public isGrounded = true;
  public isSliding = false;
  public slideTimer = 0;
  public jumpsUsed = 0;
  public coyoteTimer = 0;
  public isFallingIntoGap = false;
  public isDead = false;
  public invulnerableTimer = 0;
  public onDeathGroundHit: (() => void) | null = null;

  private deathElapsed = 0;
  private deathVelZ = 0;
  private deathVelX = 0;
  private deathGroundHitFired = false;

  private characterId: CharacterId = 'explorer';
  private skinId = 'explorer_classic';
  private customization?: CharacterCustomization;
  private outfitId?: string;
  private appearanceKey = '';
  private laneSwitchSpeed = 14.5;
  private swapSpinRemaining = 0;
  private hasMountedOnce = false;
  private readonly materials: MaterialLibrary;
  private readonly maxAnisotropy: number;
  private readonly humanBuilder: RealisticHumanBuilder;
  private readonly gltfLoader = new GLTFLoader();
  private customParts: THREE.Object3D[] = [];
  private readonly sunDir = new THREE.Vector3(18, 28, 22).normalize();
  private readonly sunTint = new THREE.Color(0xffe4b0);
  private loadToken = 0;
  private isDisposed = false;
  private readyPromise: Promise<void> = Promise.resolve();

  constructor(
    materials: MaterialLibrary,
    maxAnisotropy = 4,
    initialCharacterId: CharacterId = 'explorer',
    initialSkinId = 'explorer_classic',
    initialCustomization?: CharacterCustomization,
    initialOutfitId?: string
  ) {
    this.materials = materials;
    this.maxAnisotropy = Math.max(1, maxAnisotropy);
    this.humanBuilder = new RealisticHumanBuilder(this.maxAnisotropy);
    this.characterId = initialCharacterId;
    this.skinId = initialSkinId;
    this.customization = initialCustomization;
    this.outfitId = initialOutfitId;

    // Build emergency fallback rig kept hidden while local GLB loads so zero procedural flash occurs
    this.rig = this.buildHumanModel(this.characterId, this.skinId);
    this.rig.root.visible = false;
    this.group.add(this.rig.root);
    this.animator.bindRig(this.rig);

    this.appearanceKey = `${this.characterId}|${this.skinId}|${JSON.stringify(this.customization || {})}|${this.outfitId || ''}`;
    this.readyPromise = this.mountRealisticGltfHuman(
      this.characterId,
      this.skinId,
      this.customization,
      this.outfitId
    );
  }

  public waitForReady(): Promise<void> {
    return this.readyPromise;
  }

  /**
   * Synchronizes the custom GLSL skin subsurface-scattering shader uniforms
   * with the active biome's directional sunlight direction and tint.
   */
  public setLighting(sunDir: THREE.Vector3, sunColor: THREE.Color): void {
    this.sunDir.copy(sunDir).normalize();
    this.sunTint.copy(sunColor);
    this.rig.skinUniforms.uSunDir.value.copy(this.sunDir);
    this.rig.skinUniforms.uSunTint.value.copy(this.sunTint);
  }

  /**
   * Optional GLTF/GLB loader hook for additional external animation clips.
   */
  public tryLoadExternalGltf(url?: string): void {
    if (!url) return;
    this.gltfLoader.load(
      url,
      (gltf) => {
        if (this.isDisposed) return;
        if (gltf?.scene) {
          gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          if (gltf.animations && gltf.animations.length > 0) {
            this.animator.bindRig(this.rig, gltf.animations);
          }
        }
      },
      undefined,
      () => {
        // Active human rig remains uninterrupted
      }
    );
  }

  /**
   * Loads (or instantiates from cache) the artist-sculpted 67-bone realistic male GLB
   * and binds its 6 motion-captured humanoid animation clips into PlayerAnimationController.
   */
  private mountRealisticGltfHuman(
    charId: CharacterId,
    skinId: string,
    customization?: CharacterCustomization,
    outfitId?: string
  ): Promise<void> {
    const token = ++this.loadToken;
    const gender = getCharacterById(charId).gender || 'male';
    return preloadRealisticHumanAssets(gender, charId)
      .then((assets) => {
        if (this.isDisposed || token !== this.loadToken) return;

        const { rig: gltfRig, clips } = instantiateRealisticHumanRig(
          assets,
          charId,
          skinId,
          this.materials,
          this.maxAnisotropy,
          customization,
          outfitId
        );
        gltfRig.skinUniforms.uSunDir.value.copy(this.sunDir);
        gltfRig.skinUniforms.uSunTint.value.copy(this.sunTint);

        this.disposeCurrentRig();
        this.rig = gltfRig;
        this.customParts = [gltfRig.root];
        this.group.add(gltfRig.root);
        this.animator.bindRig(gltfRig, clips);
        if (this.hasMountedOnce) {
          this.swapSpinRemaining = Math.PI * 2;
        }
        this.hasMountedOnce = true;
      })
      .catch(() => {
        if (this.isDisposed || token !== this.loadToken) return;
        // Graceful fallback if local GLB fetch is unavailable
        this.rig.root.visible = true;
      });
  }

  public setAppearance(
    characterId: CharacterId,
    skinId: string,
    customization?: CharacterCustomization,
    outfitId?: string
  ): void {
    const nextKey = `${characterId}|${skinId}|${JSON.stringify(customization || {})}|${outfitId || ''}`;
    this.characterId = characterId;
    this.skinId = skinId;
    this.customization = customization;
    this.outfitId = outfitId;
    this.laneSwitchSpeed =
      characterId === 'shadow_runner' || characterId === 'shadow_specter' || characterId === 'pixel_ren'
        ? 18.5
        : characterId === 'urban_freerunner' ||
            characterId === 'urban_street' ||
            characterId === 'zephyr_sprint' ||
            characterId === 'comic_nova'
          ? 17.0
          : characterId === 'female_explorer' ||
              characterId === 'zara_valkyrie' ||
              characterId === 'lily_swift'
            ? 16.0
            : 14.5;

    if (nextKey === this.appearanceKey) return;
    this.appearanceKey = nextKey;

    this.readyPromise = this.mountRealisticGltfHuman(characterId, skinId, customization, outfitId);
  }

  public resetForRun(): void {
    this.laneIndex = 1;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vy = 0;
    this.vx = 0;
    this.isGrounded = true;
    this.isSliding = false;
    this.slideTimer = 0;
    this.jumpsUsed = 0;
    this.coyoteTimer = 0;
    this.isFallingIntoGap = false;
    this.isDead = false;
    this.invulnerableTimer = 0;
    this.deathElapsed = 0;
    this.deathVelZ = 0;
    this.deathVelX = 0;
    this.deathGroundHitFired = false;
    this.group.position.set(0, 0, 0);
    this.group.rotation.set(0, 0, 0);
    if (this.rig.modelPivot) {
      this.rig.modelPivot.rotation.set(0, Math.PI, 0, 'YXZ');
      this.rig.modelPivot.position.set(0, 0, 0);
    }
    this.animator.resetState();
    this.rig.jacketCloth?.reset();
  }

  public reviveAtSafePosition(): void {
    this.isDead = false;
    this.isFallingIntoGap = false;
    this.deathElapsed = 0;
    this.deathVelZ = 0;
    this.deathVelX = 0;
    this.deathGroundHitFired = false;
    this.y = 1.4;
    this.vy = 4.5;
    this.isGrounded = false;
    this.isSliding = false;
    this.slideTimer = 0;
    this.invulnerableTimer = 2.6;
    if (this.rig.modelPivot) {
      this.rig.modelPivot.rotation.set(0, Math.PI, 0, 'YXZ');
      this.rig.modelPivot.position.set(0, 0, 0);
    }
    this.animator.resetState();
    this.rig.jacketCloth?.reset();
  }

  public triggerDeath(
    fellIntoGap: boolean,
    obs?: ActiveObstacle | null,
    preCollisionSpeed = 19.5
  ): DeathFallDirection {
    this.isDead = true;
    this.isFallingIntoGap = fellIntoGap;
    this.isSliding = false;
    this.slideTimer = 0;
    this.deathElapsed = 0;
    this.deathGroundHitFired = false;

    let fallDir: DeathFallDirection = 'backward_knock';
    let lateralBias = this.vx !== 0 ? Math.sign(this.vx) : 1;

    if (fellIntoGap) {
      fallDir = 'void_fall';
      this.deathVelZ = -Math.max(4.5, preCollisionSpeed * 0.42);
      this.deathVelX = this.vx * 0.35;
    } else if (obs) {
      const dx = this.x - obs.x;
      if (Math.abs(dx) > 0.08) {
        lateralBias = Math.sign(dx);
      }

      const isLowTrip =
        obs.type === 'stone_barrier' ||
        obs.type === 'fallen_tree' ||
        obs.type === 'wooden_barricade' ||
        obs.type === 'spikes' ||
        obs.type === 'water_hazard';

      if (isLowTrip) {
        fallDir = 'forward_trip';
        // Carry stumble momentum forward (-Z) past the low barrier with slight upward trip hop
        this.deathVelZ = -THREE.MathUtils.clamp(preCollisionSpeed * 0.24, 3.8, 5.8);
        this.deathVelX = lateralBias * 0.9 + this.vx * 0.15;
        if (this.isGrounded) {
          this.vy = 3.2;
          this.isGrounded = false;
        }
      } else if (Math.abs(dx) > obs.halfWidth * 0.42 || Math.abs(this.vx) > 2.8) {
        // Grazing side collision -> deflect diagonally sideways off the obstacle edge
        const sideDir = Math.abs(dx) > 0.12 ? Math.sign(dx) : -Math.sign(this.vx || 1);
        fallDir = sideDir < 0 ? 'side_left' : 'side_right';
        lateralBias = sideDir;
        this.deathVelX = sideDir * 3.4;
        this.deathVelZ = 2.4; // Slight rebound backward (+Z) clear of obstacle face
      } else {
        // Direct center impact -> recoil & stagger backward (+Z) in front of obstacle
        fallDir = 'backward_knock';
        this.deathVelZ = THREE.MathUtils.clamp(preCollisionSpeed * 0.17, 2.8, 4.6);
        this.deathVelX = dx * 0.65 + (Math.random() - 0.5) * 0.45;
      }
    } else {
      this.deathVelZ = 3.0;
      this.deathVelX = 0;
    }

    this.animator.triggerDeath(fallDir, lateralBias);
    return fallDir;
  }

  public moveLane(delta: -1 | 1): boolean {
    if (this.isDead || this.isFallingIntoGap) return false;
    const next = THREE.MathUtils.clamp(this.laneIndex + delta, 0, 2);
    if (next === this.laneIndex) return false;
    this.laneIndex = next;
    return true;
  }

  public jump(hasJumpBoost: boolean): { jumped: boolean; isDouble: boolean } {
    if (this.isDead || this.isFallingIntoGap) return { jumped: false, isDouble: false };
    const maxJumps = hasJumpBoost ? 2 : 2;
    const canFirstJump = this.isGrounded || this.coyoteTimer > 0;

    if (canFirstJump && this.jumpsUsed === 0) {
      this.isSliding = false;
      this.slideTimer = 0;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.jumpsUsed = 1;
      this.vy = hasJumpBoost ? 14.8 : 12.2;
      return { jumped: true, isDouble: false };
    }

    if (!this.isGrounded && this.jumpsUsed < maxJumps) {
      this.isSliding = false;
      this.slideTimer = 0;
      this.jumpsUsed = 2;
      this.vy = hasJumpBoost ? 13.4 : 10.6;
      return { jumped: true, isDouble: true };
    }

    return { jumped: false, isDouble: false };
  }

  public slide(): boolean {
    if (this.isDead || this.isFallingIntoGap) return false;
    if (!this.isGrounded) {
      this.vy = Math.min(this.vy, -24);
    }
    this.isSliding = true;
    this.slideTimer = 0.72;
    this.animator.triggerSlide();
    return true;
  }

  public updateMenuIdle(dt: number): void {
    this.group.position.set(0, 0, 0);
    // Face toward the showcase menu camera (+Z), with smooth celebratory spin on outfit/character swap
    if (this.swapSpinRemaining > 0.01) {
      const step = Math.min(this.swapSpinRemaining, dt * 11.5);
      this.swapSpinRemaining -= step;
      this.group.rotation.y = Math.PI + this.swapSpinRemaining;
    } else {
      this.swapSpinRemaining = 0;
      this.group.rotation.y = THREE.MathUtils.lerp(
        this.group.rotation.y,
        Math.PI,
        1 - Math.exp(-8 * dt)
      );
    }
    this.animator.update(this.rig, 'idle', dt, 0, 0, 0, false, false, false);
  }

  public updateGameplay(
    dt: number,
    forwardSpeed: number,
    overGap: boolean,
    hasShield: boolean,
    hasMagnet: boolean,
    hasSpeedBoost: boolean,
    hasGlider: boolean
  ): { fellIntoVoid: boolean; landed: boolean } {
    // Face forward along the running track (-Z)
    this.group.rotation.y = THREE.MathUtils.lerp(this.group.rotation.y, 0, 1 - Math.exp(-14 * dt));

    if (this.invulnerableTimer > 0) {
      this.invulnerableTimer = Math.max(0, this.invulnerableTimer - dt);
    }

    // Lateral & forward/backward physics: smooth lane tracking when alive, collision momentum when dead
    if (this.isDead) {
      this.deathElapsed += dt;
      const friction = !this.isFallingIntoGap && this.deathElapsed > 0.78 ? 8.5 : 3.2;
      const decay = Math.exp(-friction * dt);
      this.deathVelX *= decay;
      this.deathVelZ *= decay;
      this.x = THREE.MathUtils.clamp(this.x + this.deathVelX * dt, -3.35, 3.35);
      this.z += this.deathVelZ * dt;
      this.vx = this.deathVelX;

      if (!this.isFallingIntoGap && !this.deathGroundHitFired && this.deathElapsed >= 0.78) {
        this.deathGroundHitFired = true;
        if (this.onDeathGroundHit) this.onDeathGroundHit();
      }
    } else {
      const targetX = LANE_POSITIONS[this.laneIndex];
      const prevX = this.x;
      this.x = THREE.MathUtils.damp(this.x, targetX, this.laneSwitchSpeed, dt);
      this.vx = (this.x - prevX) / Math.max(0.0001, dt);

      // Slide timer
      if (this.isSliding) {
        this.slideTimer -= dt;
        if (this.slideTimer <= 0) {
          this.isSliding = false;
          this.slideTimer = 0;
        }
      }

      // Advance forward along -Z
      this.z -= forwardSpeed * dt;
    }

    let landed = false;
    const gravity = hasGlider && this.vy < 0 ? 7.5 : 33.0;

    if (hasGlider && !this.isFallingIntoGap) {
      const hoverHeight = 1.75;
      this.y = THREE.MathUtils.damp(this.y, hoverHeight, 7, dt);
      this.vy = 0;
      this.isGrounded = false;
      this.jumpsUsed = 0;
    } else if (overGap && this.y <= 0.05 && !hasSpeedBoost) {
      this.isGrounded = false;
      if (this.coyoteTimer > 0) {
        this.coyoteTimer -= dt;
      } else {
        this.isFallingIntoGap = true;
      }
      this.vy -= gravity * dt;
      this.y += this.vy * dt;
    } else {
      this.vy -= gravity * dt;
      this.y += this.vy * dt;

      if (!overGap || hasSpeedBoost) {
        if (this.y <= 0) {
          if (!this.isGrounded && this.vy < -3) {
            this.animator.triggerLandSquash();
            landed = true;
          }
          this.y = 0;
          this.vy = 0;
          this.isGrounded = true;
          this.isFallingIntoGap = false;
          this.jumpsUsed = 0;
          this.coyoteTimer = 0.11;
        } else {
          this.isGrounded = false;
        }
      }
    }

    this.group.position.set(this.x, this.y, this.z);

    let animMode: PlayerAnimMode = 'run';
    if (this.isDead) {
      animMode = this.isFallingIntoGap ? 'fall' : 'stumble';
    } else if (this.isFallingIntoGap) {
      animMode = 'fall';
    } else if (hasGlider) {
      animMode = 'glide';
    } else if (!this.isGrounded) {
      animMode = this.jumpsUsed >= 2 ? 'double_jump' : 'jump';
    } else if (this.isSliding) {
      animMode = 'slide';
    }

    this.animator.update(
      this.rig,
      animMode,
      dt,
      forwardSpeed,
      this.vx,
      Math.max(0, this.y),
      hasShield || this.invulnerableTimer > 0,
      hasMagnet,
      hasSpeedBoost,
      this.vy
    );

    const fellIntoVoid = this.y < -6.5;
    return { fellIntoVoid, landed };
  }

  public getCollider(): PlayerCollider {
    return {
      x: this.x,
      yBottom: this.y,
      yTop: this.y + (this.isSliding ? 0.85 : 1.78),
      z: this.z,
      halfWidth: 0.38,
      halfDepth: 0.36,
    };
  }

  private buildHumanModel(charId: CharacterId, skinId: string): PlayerRig {
    const rig = this.humanBuilder.build(charId, skinId, this.materials);
    this.customParts = [rig.root];
    return rig;
  }

  private disposeCurrentRig(): void {
    const disposedMaterials = new Set<THREE.Material>();
    for (const obj of this.customParts) {
      this.group.remove(obj);
      obj.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          if (!mesh.userData?.sharedGltfGeometry) {
            mesh.geometry.dispose();
          }
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            if (mat && mat !== this.materials.contactShadowMat && !disposedMaterials.has(mat)) {
              disposedMaterials.add(mat);
              mat.dispose();
            }
          }
        }
      });
    }
    this.customParts = [];
  }

  public dispose(): void {
    this.isDisposed = true;
    this.animator.dispose();
    this.disposeCurrentRig();
    this.humanBuilder.dispose();
  }
}
