import * as THREE from 'three';
import { BIOMES, getBiomeById, getModeById, MISSIONS } from '../data/gameData';
import { AudioManager } from '../systems/AudioManager';
import {
  BiomeId,
  GameSettings,
  GameState,
  HudSnapshot,
  RunStats,
  SaveData,
} from '../types/game';
import { CameraController } from './CameraController';
import { CoinManager } from './CoinManager';
import { InputAction, InputManager } from './InputManager';
import { MaterialLibrary } from './MaterialLibrary';
import { ActiveObstacle, ObstacleManager } from './ObstacleManager';
import { ParticleSystem } from './ParticleSystem';
import { PlayerController } from './PlayerController';
import { PowerUpManager } from './PowerUpManager';
import { SceneManager } from './SceneManager';
import { SubwayTrackGenerator } from './SubwayTrackGenerator';
import { TrackGenerator } from './TrackGenerator';

export { PlayerController };

const _sunDirTemp = new THREE.Vector3(18, 28, 22).normalize();

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onRunEnded: (stats: RunStats) => void;
  onPauseToggle: () => void;
  onBiomeShift: (biomeName: string) => void;
  onWebglError: (message: string) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Android Emulator|Goldfish|ranchu|virgl/i.test(gpu);
  } catch {
    return true;
  }
}

function yieldToFrame(): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(done);
      // Fallback ensures backgrounded/throttled WebViews never stall loading
      window.setTimeout(done, 48);
    } else {
      window.setTimeout(done, 0);
    }
  });
}

function getMobileDprCap(qualityCap = 1.5): number {
  const raw = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  return Math.min(raw, qualityCap, 1.5);
}

/**
 * Core real-time Three.js 3D Endless Runner Engine.
 * Orchestrates async preloading, shader compilation, warm-up rendering, software-WebGL pacing,
 * delta-time physics, world generation, collisions, power-ups, hitstop, camera chase, and audio.
 */
export class GameEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private sceneManager!: SceneManager;
  private materials!: MaterialLibrary;
  private cameraController!: CameraController;
  private player!: PlayerController;
  private track!: TrackGenerator;
  private subwayTrack!: SubwayTrackGenerator;
  private obstacles!: ObstacleManager;
  private coins!: CoinManager;
  private powerUps!: PowerUpManager;
  private particles!: ParticleSystem;
  public readonly input: InputManager;
  public readonly audio: AudioManager;

  private save: SaveData;
  private gameState: GameState = 'LOADING';
  private activeBiomeId: BiomeId = 'jungle_temple';
  private lastMenuBiomeId: BiomeId | null = null;
  private isDisposed = false;
  private isInitialized = false;
  private loopStarted = false;
  private contextLost = false;
  private pageHidden = false;
  private firstFrameLogged = false;
  private frameId = 0;
  private lastTimestamp = 0;
  private hudEmitAccum = 0;
  private fpsSamples = 0;
  private fpsTimer = 0;
  private measuredFps = 60;

  // Run simulation state
  private runScore = 0;
  private runDistance = 0;
  private runCoins = 0;
  private runJumps = 0;
  private runSlides = 0;
  private runPowerUps = 0;
  private runMagnetCoins = 0;
  private runDuration = 0;
  private runSpeed = 18;
  private hadCollision = false;
  private revivesUsed = 0;
  private hitstopTimer = 0;
  private deathDelayTimer = 0;
  private nearMissBanner = '';
  private nearMissTimer = 0;
  private nextBiomeShiftDist = 1200;
  private modeTimeRemaining: number | undefined = undefined;
  private modeCompleted = false;

  // Action input buffer so swiping just before landing executes seamlessly
  private bufferedAction: InputAction | null = null;
  private bufferedActionTimer = 0;

  private readonly onResizeBound: () => void;
  private readonly onContextLostBound: (e: Event) => void;
  private readonly onContextRestoredBound: () => void;
  private readonly onVisibilityChangeBound: () => void;

  constructor(container: HTMLElement, initialSave: SaveData, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.save = initialSave;
    this.activeBiomeId = initialSave.selectedBiome;
    this.isSoftwareGl = detectSoftwareWebGL();

    const lowEndDevice =
      (typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4) <= 2;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !lowEndDevice,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : getMobileDprCap(1.5));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !lowEndDevice;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.audio = new AudioManager();
    this.input = new InputManager();

    this.onResizeBound = () => this.handleResize();
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.cancelScheduledFrame();
      this.callbacks.onWebglError('Graphics context lost. Restoring scene...');
    };
    this.onContextRestoredBound = () => {
      this.contextLost = false;
      try {
        if (this.isInitialized) {
          this.sceneManager.applyBiome(getBiomeById(this.activeBiomeId), this.materials);
          this.syncPlayerSkinLighting();
          this.renderer.compile(this.sceneManager.scene, this.cameraController.camera);
          this.renderer.render(this.sceneManager.scene, this.cameraController.camera);
        }
        this.callbacks.onWebglError('');
        this.lastTimestamp = performance.now();
        if (this.loopStarted && !this.pageHidden && !this.isDisposed) {
          this.scheduleNextFrame();
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to restore graphics context.';
        this.callbacks.onWebglError(message);
      }
    };
    this.onVisibilityChangeBound = () => {
      this.pageHidden = typeof document !== 'undefined' && document.hidden;
      if (this.pageHidden) {
        this.cancelScheduledFrame();
      } else if (this.loopStarted && !this.contextLost && !this.isDisposed) {
        this.lastTimestamp = performance.now();
        this.scheduleNextFrame();
      }
    };

    window.addEventListener('resize', this.onResizeBound);
    document.addEventListener('visibilitychange', this.onVisibilityChangeBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound);
  }

  public async initialize(
    initialSave: SaveData,
    onProgress: (done: number, total: number, label: string) => void
  ): Promise<void> {
    if (this.isInitialized || this.isDisposed) return;

    const totalSteps = 11;
    let done = 0;
    const report = async (label: string) => {
      done += 1;
      onProgress(done, totalSteps, label);
      await yieldToFrame();
    };

    try {
      this.save = initialSave;
      this.activeBiomeId = initialSave.selectedBiome;
      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      const maxAnisotropy = Math.min(4, Math.max(1, this.renderer.capabilities.getMaxAnisotropy()));

      // 1. Renderer & GPU limits confirmed
      await report('Preparing Temple World');

      // 2. Shared procedural textures & materials
      this.materials = new MaterialLibrary(maxAnisotropy);
      if (this.isDisposed) return;
      await report('Preparing Temple World');

      // 3. Scene, sky dome, lighting & camera
      this.sceneManager = new SceneManager(this.renderer, this.isSoftwareGl);
      this.cameraController = new CameraController(w / h);
      if (this.isDisposed) return;
      await report('Preparing Temple World');

      // 4. Audio settings
      this.audio.applySettings(initialSave.settings);
      if (this.isDisposed) return;
      await report('Preparing Temple World');

      // 5. Track generators (only active biome will be populated)
      this.track = new TrackGenerator(this.materials);
      this.subwayTrack = new SubwayTrackGenerator(
        Boolean(this.sceneManager.scene.environment),
        maxAnisotropy
      );
      this.sceneManager.scene.add(this.track.group);
      this.sceneManager.scene.add(this.subwayTrack.group);
      if (this.isDisposed) return;
      await report('Preparing Temple World');

      // 6. Obstacles, power-ups & particle pools
      this.obstacles = new ObstacleManager(this.materials);
      this.powerUps = new PowerUpManager();
      this.particles = new ParticleSystem(this.materials);
      this.sceneManager.scene.add(this.obstacles.group);
      this.sceneManager.scene.add(this.powerUps.group);
      this.sceneManager.scene.add(this.particles.group);
      if (this.isDisposed) return;
      await report('Preparing Temple World');

      // 7. Coin 3D model & pool preload
      this.coins = new CoinManager(Boolean(this.sceneManager.scene.environment), maxAnisotropy);
      this.sceneManager.scene.add(this.coins.group);
      await this.coins.ensureLoaded();
      if (this.isDisposed) return;
      await report('Preparing Temple World');

      // 8. Active biome assets (only preload Subway GLB if it is the selected world)
      if (this.isSubwayActive()) {
        await this.subwayTrack.ensureLoaded();
      }
      if (this.isDisposed) return;
      await report('Preparing Temple World');

      // 9. Selected player 3D character GLB & motion-capture animations
      const skinId = initialSave.selectedSkins[initialSave.selectedCharacter] || '';
      const custom = initialSave.characterCustomizations?.[initialSave.selectedCharacter];
      const outfitId = initialSave.equippedOutfits?.[initialSave.selectedCharacter];
      this.player = new PlayerController(
        this.materials,
        maxAnisotropy,
        initialSave.selectedCharacter,
        skinId,
        custom,
        outfitId
      );
      this.sceneManager.scene.add(this.player.group);
      this.wirePlayerCallbacks();
      await this.player.waitForReady();
      if (this.isDisposed) return;
      await report('Preparing Temple World');

      // 10. Assemble active world vista, lights & compile ALL shaders
      this.applySaveConfigInternal(initialSave);
      this.syncActiveWorldVisibility(this.activeBiomeId);
      this.initMenuTrackForActiveWorld();
      this.player.resetForRun();
      this.player.updateMenuIdle(0.016);
      this.coins.updatePreview(0.016);
      this.sceneManager.followPlayer(0);
      this.cameraController.updateMenu(0.016, this.player.group.position);
      this.particles.update(0.016, 0);

      this.input.attach(this.renderer.domElement);
      this.input.onAction((action) => this.handleAction(action));

      try {
        this.renderer.compile(this.sceneManager.scene, this.cameraController.camera);
      } catch (err) {
        console.warn('Shader pre-compile warning:', err);
      }
      if (this.isDisposed) return;
      await report('Preparing Temple World');

      // 11. Full warm-up render behind the opaque loading overlay before reveal
      this.renderer.render(this.sceneManager.scene, this.cameraController.camera);
      this.isInitialized = true;
      try {
        console.timeEnd('loading_end');
      } catch {
        // Ignore missing console timer
      }
      await report('Preparing Temple World');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to initialize temple world.';
      this.callbacks.onWebglError(msg);
      throw err;
    }
  }

  public startLoop(): void {
    if (this.isDisposed || !this.isInitialized || this.loopStarted) return;
    this.loopStarted = true;
    this.lastTimestamp = performance.now();
    if (!this.contextLost && !this.pageHidden) {
      this.scheduleNextFrame();
    }
  }

  private cancelScheduledFrame(): void {
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
      this.frameId = 0;
    }
  }

  private wirePlayerCallbacks(): void {
    this.player.animator.onFootstep = () => {
      if (this.gameState === 'PLAYING' && this.player.isGrounded) {
        const flags = this.isSubwayActive()
          ? this.subwayTrack.getEnvironmentFlagsAt(this.player.z)
          : this.track.getEnvironmentFlagsAt(this.player.z);
        this.audio.playFootstep(flags.onWater);
        if (flags.onWater) {
          this.particles.emitBurst(this.player.x, 0.15, this.player.z, 0x8be9f0, 3, 2.5, 0.7, 9);
        } else {
          this.particles.emitBurst(this.player.x, 0.1, this.player.z, 0xb8a98a, 2, 1.8, 0.55, 6);
        }
      }
    };

    this.player.onDeathGroundHit = () => {
      if (this.gameState === 'PLAYING' && this.player.isDead && !this.player.isFallingIntoGap) {
        this.audio.playGroundThud();
        this.cameraController.triggerShake(0.32);
        this.vibrate(50);
        this.particles.emitBurst(this.player.x, 0.12, this.player.z, 0xb8a482, 16, 4.6, 0.85, 9);
      }
    };
  }

  public applySaveConfig(save: SaveData): void {
    this.save = save;
    if (!this.isInitialized) return;
    this.applySaveConfigInternal(save);
    if (this.gameState === 'MENU' && this.lastMenuBiomeId !== this.activeBiomeId) {
      this.coins.reset();
      this.initMenuTrackForActiveWorld();
    }
  }

  private applySaveConfigInternal(save: SaveData): void {
    const skinId = save.selectedSkins[save.selectedCharacter] || '';
    const custom = save.characterCustomizations?.[save.selectedCharacter];
    const outfitId = save.equippedOutfits?.[save.selectedCharacter];
    this.player.setAppearance(save.selectedCharacter, skinId, custom, outfitId);
    this.activeBiomeId = save.selectedBiome;
    this.sceneManager.applyBiome(getBiomeById(this.activeBiomeId), this.materials);
    this.syncActiveWorldVisibility(this.activeBiomeId);
    this.syncPlayerSkinLighting();
    this.applySettings(save.settings);
  }

  public previewBiome(biomeId: BiomeId): void {
    if (!this.isInitialized) return;
    const changed = this.activeBiomeId !== biomeId;
    this.activeBiomeId = biomeId;
    this.sceneManager.applyBiome(getBiomeById(biomeId), this.materials);
    this.syncActiveWorldVisibility(biomeId);
    this.syncPlayerSkinLighting();
    this.audio.setBiome(biomeId);
    if (changed && this.gameState === 'MENU') {
      this.coins.reset();
      this.initMenuTrackForActiveWorld();
    }
  }

  private isSubwayActive(): boolean {
    return this.activeBiomeId === 'subway_rush';
  }

  private syncActiveWorldVisibility(biomeId: BiomeId): void {
    const useSubway = biomeId === 'subway_rush';
    this.subwayTrack.group.visible = useSubway;
    this.track.group.visible = !useSubway;
    if (useSubway) {
      this.track.clearAll();
      void this.subwayTrack.ensureLoaded();
    } else {
      this.subwayTrack.clearAll();
    }
  }

  private initMenuTrackForActiveWorld(): void {
    this.lastMenuBiomeId = this.activeBiomeId;
    if (this.isSubwayActive()) {
      this.subwayTrack.initMenuTrack(this.coins);
    } else {
      this.track.initMenuTrack(this.coins);
    }
  }

  private syncPlayerSkinLighting(): void {
    _sunDirTemp
      .copy(this.sceneManager.sunLight.position)
      .sub(this.sceneManager.sunLight.target.position)
      .normalize();
    this.player.setLighting(_sunDirTemp, this.sceneManager.sunLight.color);
  }

  public applySettings(settings: GameSettings): void {
    this.audio.applySettings(settings);
    if (!this.cameraController || !this.sceneManager) return;
    this.cameraController.setSensitivity(settings.cameraSensitivity);
    this.input.setInvertHorizontal(settings.invertHorizontal);
    this.sceneManager.applyShadowQuality(settings.shadowQuality, this.renderer);

    if (!this.isSoftwareGl) {
      const cap =
        settings.graphicsQuality === 'low' ? 1.0 : settings.graphicsQuality === 'medium' ? 1.25 : 1.5;
      this.renderer.setPixelRatio(getMobileDprCap(cap));
    }
  }

  public setGameState(state: GameState): void {
    this.gameState = state;
    this.input.setEnabled(state === 'PLAYING' || state === 'PAUSED');
    if (!this.isInitialized) return;
    if (state === 'MENU') {
      this.audio.stopDeathVoice();
      this.player.resetForRun();
      this.obstacles.reset();
      this.coins.reset();
      this.powerUps.reset(this.save);
      this.particles.clear();
      this.activeBiomeId = this.save.selectedBiome;
      this.syncActiveWorldVisibility(this.activeBiomeId);
      this.initMenuTrackForActiveWorld();
      this.sceneManager.applyBiome(getBiomeById(this.save.selectedBiome), this.materials);
      this.syncPlayerSkinLighting();
    }
  }

  public startRun(save: SaveData, useHeadstart = false): void {
    this.save = save;
    this.audio.unlock();
    this.audio.stopDeathVoice();
    this.audio.startMusic(save.selectedBiome);

    const modeDef = getModeById(save.selectedMode);
    this.activeBiomeId = save.selectedBiome;
    this.syncActiveWorldVisibility(this.activeBiomeId);
    this.sceneManager.applyBiome(getBiomeById(this.activeBiomeId), this.materials);
    this.syncPlayerSkinLighting();

    this.player.resetForRun();
    this.obstacles.reset();
    this.coins.reset();
    this.powerUps.reset(save);
    this.particles.clear();
    if (this.isSubwayActive()) {
      this.subwayTrack.resetForRun(this.obstacles, this.coins, this.powerUps, modeDef.coinDensityMultiplier);
    } else {
      this.track.resetForRun(this.obstacles, this.coins, this.powerUps, modeDef.coinDensityMultiplier);
    }

    const startBonusLvl = save.upgrades.starting_bonus || 0;
    this.runScore = startBonusLvl * 250;
    this.runDistance = 0;
    this.runCoins = 0;
    this.runJumps = 0;
    this.runSlides = 0;
    this.runPowerUps = 0;
    this.runMagnetCoins = 0;
    this.runDuration = 0;
    this.runSpeed = 19.5 * modeDef.speedMultiplier;
    this.hadCollision = false;
    this.revivesUsed = 0;
    this.hitstopTimer = 0;
    this.deathDelayTimer = 0;
    this.nearMissBanner = '';
    this.nearMissTimer = 0;
    this.nextBiomeShiftDist = 1200;
    this.modeCompleted = false;
    this.modeTimeRemaining = modeDef.timeLimitSeconds;

    if (useHeadstart) {
      this.powerUps.activate('speed_boost', save, 4.5);
      this.powerUps.activate('shield', save, 8);
    }

    this.cameraController.startRunIntro();
    this.gameState = 'PLAYING';
    this.input.setEnabled(true);
    this.emitHudSnapshot();
  }

  public reviveRun(): void {
    this.revivesUsed += 1;
    this.deathDelayTimer = 0;
    this.hitstopTimer = 0;
    this.audio.stopDeathVoice();
    this.player.reviveAtSafePosition();
    this.obstacles.clearNearZ(this.player.z, 22);
    this.powerUps.activate('shield', this.save, 6.0);
    this.particles.emitBurst(this.player.x, 1.2, this.player.z, 0xf2c657, 20, 6, 1.1, 8);
    this.audio.playPowerUp();
    this.gameState = 'PLAYING';
    this.input.setEnabled(true);
  }

  public triggerTouchAction(action: InputAction): void {
    this.audio.unlock();
    this.handleAction(action);
  }

  private handleAction(action: InputAction): void {
    if (action === 'pause') {
      if (this.gameState === 'PLAYING' || this.gameState === 'PAUSED') {
        this.callbacks.onPauseToggle();
      }
      return;
    }

    if (this.gameState !== 'PLAYING' || this.player.isDead) return;

    this.executeGameplayAction(action, true);
  }

  private executeGameplayAction(action: InputAction, allowBuffer: boolean): void {
    if (action === 'left') {
      if (this.player.moveLane(-1)) {
        this.audio.playLaneSwitch();
      }
    } else if (action === 'right') {
      if (this.player.moveLane(1)) {
        this.audio.playLaneSwitch();
      }
    } else if (action === 'jump') {
      const res = this.player.jump(this.powerUps.has('jump_boost'));
      if (res.jumped) {
        this.runJumps += 1;
        this.audio.playJump(res.isDouble);
        this.particles.emitBurst(
          this.player.x,
          this.player.y + 0.15,
          this.player.z,
          res.isDouble ? 0x6ef2a8 : 0xd6c6a5,
          8,
          3.4,
          0.75,
          8
        );
      } else if (allowBuffer) {
        this.bufferedAction = 'jump';
        this.bufferedActionTimer = 0.14;
      }
    } else if (action === 'slide') {
      if (this.player.slide()) {
        this.runSlides += 1;
        this.audio.playSlide();
        this.particles.emitBurst(this.player.x, 0.2, this.player.z, 0xc2b291, 6, 3.0, 0.65, 7);
      }
    } else if (action === 'powerup') {
      if (this.powerUps.triggerEquippedPowerUp(this.save)) {
        this.runPowerUps += 1;
        this.audio.playPowerUp();
        this.particles.emitBurst(this.player.x, 1.1, this.player.z, 0xf2c657, 16, 5.5, 0.9, 6);
      }
    }
  }

  private handleResize(): void {
    if (!this.cameraController) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.cameraController.setAspect(w / h);
    this.renderer.setSize(w, h);
  }

  private scheduleNextFrame(): void {
    if (this.isDisposed || this.contextLost || this.pageHidden || !this.loopStarted) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.isDisposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
        return;
      }
    } catch {
      // Fallback below
    }
    this.frameId = window.setTimeout(cb, 80);
  }

  private tick(): void {
    if (this.isDisposed || this.contextLost || this.pageHidden || !this.isInitialized) return;

    try {
      const now = performance.now();
      const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, 0.05);

      // FPS tracking
      this.fpsSamples += 1;
      this.fpsTimer += rawDt;
      if (this.fpsTimer >= 0.5) {
        this.measuredFps = Math.round(this.fpsSamples / this.fpsTimer);
        this.fpsSamples = 0;
        this.fpsTimer = 0;
      }

      if (this.gameState === 'MENU' || this.gameState === 'LOADING') {
        this.materials.updateAnimatedTextures(dt);
        this.player.updateMenuIdle(dt);
        this.coins.updatePreview(dt);
        this.sceneManager.followPlayer(0);
        this.cameraController.updateMenu(dt, this.player.group.position);
        this.particles.update(dt, 0);
      } else if (this.gameState === 'PLAYING') {
        this.updatePlaying(dt);
      } else if (this.gameState === 'GAMEOVER') {
        // Gentle dramatic camera settle on Game Over
        this.materials.updateAnimatedTextures(dt * 0.4);
        this.cameraController.updateChase(
          dt,
          this.player.group.position,
          0,
          0,
          false,
          false,
          true
        );
        this.particles.update(dt, this.player.z);
      }
      // PAUSED freezes all simulation physics, timers, and animations!

      this.renderer.render(this.sceneManager.scene, this.cameraController.camera);
      if (!this.firstFrameLogged && this.gameState === 'MENU') {
        this.firstFrameLogged = true;
        try {
          console.timeEnd('first_visible_frame');
        } catch {
          // Ignore missing timer
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Rendering error occurred.';
      this.callbacks.onWebglError(msg);
      return;
    }

    this.scheduleNextFrame();
  }

  private updatePlaying(dt: number): void {
    // Hitstop freeze frame on heavy impacts for tactile weight
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    const modeDef = getModeById(this.save.selectedMode);
    this.materials.updateAnimatedTextures(dt);

    // Input buffer drain
    if (this.bufferedAction && this.bufferedActionTimer > 0) {
      this.bufferedActionTimer -= dt;
      if (this.player.isGrounded) {
        const act = this.bufferedAction;
        this.bufferedAction = null;
        this.executeGameplayAction(act, false);
      } else if (this.bufferedActionTimer <= 0) {
        this.bufferedAction = null;
      }
    }

    if (this.nearMissTimer > 0) {
      this.nearMissTimer -= dt;
      if (this.nearMissTimer <= 0) this.nearMissBanner = '';
    }

    // Handle post-death animation delay before showing Game Over modal
    if (this.player.isDead) {
      this.deathDelayTimer -= dt;
      this.player.updateGameplay(dt, 0, this.player.isFallingIntoGap, false, false, false, false);
      this.cameraController.updateChase(dt, this.player.group.position, 0, 0, false, false, true);
      this.particles.update(dt, this.player.z);
      if (this.deathDelayTimer <= 0) {
        this.finalizeRun();
      }
      return;
    }

    this.runDuration += dt;

    // Speed ramp with difficulty cap
    const baseSpeed = Math.min(44, (19.5 + this.runDistance * 0.0085) * modeDef.speedMultiplier);
    const hasSpeedBoost = this.powerUps.has('speed_boost');
    const hasShield = this.powerUps.has('shield');
    const hasMagnet = this.powerUps.has('magnet');
    const hasGlider = this.powerUps.has('hover_glider');
    const hasCoin2x = this.powerUps.has('coin_multiplier');
    const hasScore2x = this.powerUps.has('score_booster');

    this.runSpeed = hasSpeedBoost ? baseSpeed * 1.48 : baseSpeed;

    const envFlags = this.isSubwayActive()
      ? this.subwayTrack.getEnvironmentFlagsAt(this.player.z)
      : this.track.getEnvironmentFlagsAt(this.player.z);
    const moveRes = this.player.updateGameplay(
      dt,
      this.runSpeed,
      envFlags.overGap,
      hasShield,
      hasMagnet,
      hasSpeedBoost,
      hasGlider
    );

    if (moveRes.landed) {
      this.particles.emitBurst(this.player.x, 0.1, this.player.z, 0xcab894, 7, 3.0, 0.7, 9);
    }

    if (moveRes.fellIntoVoid) {
      this.triggerDeath(true);
      return;
    }

    // Distance & Score progression
    const distStep = this.runSpeed * dt;
    this.runDistance += distStep;

    const baseMult =
      (this.save.upgrades.score_multiplier || 1) +
      (this.save.selectedMode === 'survival' ? 1 : 0) +
      (this.save.selectedCharacter === 'explorer' ? 0.05 : 0);
    const activeMult = baseMult * (hasScore2x ? 2 : 1);
    this.runScore += Math.floor(distStep * 2.4 * activeMult);

    // Classic Endless dynamic biome shift every 1,200 meters across unlocked ancient temple biomes!
    // Subway Rush stays on its own endless railway map for any distance.
    const rotatableBiomes: BiomeId[] = this.save.unlockedBiomes.filter((id) => id !== 'subway_rush');
    if (
      this.save.selectedBiome !== 'subway_rush' &&
      this.save.selectedMode === 'classic' &&
      rotatableBiomes.length > 1 &&
      this.runDistance >= this.nextBiomeShiftDist
    ) {
      this.nextBiomeShiftDist += 1200;
      const curIdx = rotatableBiomes.indexOf(this.activeBiomeId);
      const nextId = rotatableBiomes[(curIdx + 1) % rotatableBiomes.length];
      this.activeBiomeId = nextId;
      const bDef = getBiomeById(nextId);
      this.sceneManager.applyBiome(bDef, this.materials);
      this.syncPlayerSkinLighting();
      this.audio.setBiome(nextId);
      this.callbacks.onBiomeShift(bDef.name);
    }

    // Mode timers & objectives
    if (this.modeTimeRemaining !== undefined) {
      this.modeTimeRemaining = Math.max(0, this.modeTimeRemaining - dt);
      if (this.modeTimeRemaining <= 0) {
        if (modeDef.targetDistance && this.runDistance >= modeDef.targetDistance) {
          this.modeCompleted = true;
        }
        this.finalizeRun();
        return;
      }
    }

    if (!this.modeCompleted) {
      const distOk = !modeDef.targetDistance || this.runDistance >= modeDef.targetDistance;
      const coinOk = !modeDef.targetCoins || this.runCoins >= modeDef.targetCoins;
      if ((modeDef.targetDistance || modeDef.targetCoins) && distOk && coinOk) {
        this.modeCompleted = true;
        this.audio.playFanfare();
        this.nearMissBanner = 'OBJECTIVE COMPLETE · +500 GOLD';
        this.nearMissTimer = 2.6;
      }
    }

    // Track generation & recycling
    const difficulty = THREE.MathUtils.clamp(this.runDistance / 2200, 0.08, 1.0);
    if (this.isSubwayActive()) {
      this.subwayTrack.update(
        this.player.z,
        difficulty,
        this.obstacles,
        this.coins,
        this.powerUps,
        modeDef.coinDensityMultiplier
      );
    } else {
      this.track.update(
        dt,
        this.player.z,
        difficulty,
        this.obstacles,
        this.coins,
        this.powerUps,
        modeDef.coinDensityMultiplier
      );
    }

    // Coins update & collection
    const magnetRange =
      (7.2 + (this.save.upgrades.magnet_duration || 1) * 0.9) *
      (this.save.selectedCharacter === 'jungle_hunter' ? 1.15 : 1.0);
    const coinVal = (hasCoin2x ? 2 : 1) * (this.save.selectedCharacter === 'desert_explorer' ? 1.15 : 1);

    this.coins.update(
      dt,
      this.player.x,
      this.player.y,
      this.player.z,
      hasMagnet,
      magnetRange,
      (cx, cy, cz, fromMagnet) => {
        const gained = Math.max(1, Math.round(coinVal));
        this.runCoins += gained;
        this.runScore += Math.floor(18 * activeMult);
        if (fromMagnet) this.runMagnetCoins += gained;
        this.audio.playCoin();
        this.particles.emitBurst(cx, cy, cz, 0xffd24c, 5, 3.6, 0.65, 6);
      }
    );

    // Power-ups update & collection
    this.powerUps.update(
      dt,
      this.player.x,
      this.player.y,
      this.player.z,
      this.save,
      (_type, px, py, pz, instantCoins, instantScore) => {
        this.runPowerUps += 1;
        this.runCoins += instantCoins;
        this.runScore += instantScore;
        this.audio.playPowerUp();
        this.particles.emitBurst(px, py, pz, 0xf2c657, 14, 5.2, 0.9, 6);
      }
    );

    // Obstacle animation & collision detection
    const invincible = hasSpeedBoost || this.player.invulnerableTimer > 0;
    const col = this.obstacles.updateAndCollide(
      dt,
      this.player.getCollider(),
      invincible,
      (rx, rz) => {
        this.cameraController.triggerShake(0.18);
        this.particles.emitBurst(rx, 0.3, rz, 0x9c8c72, 10, 4.5, 0.95, 11);
      }
    );

    if (col.shatteredObstacle && invincible) {
      // Smashed right through obstacle during Sun Dash or post-revive invulnerability!
      this.cameraController.triggerShake(0.24);
      this.audio.playShieldBreak();
      this.runScore += Math.floor(85 * activeMult);
      this.particles.emitBurst(
        col.shatteredObstacle.x,
        1.0,
        col.shatteredObstacle.z,
        0xffa73b,
        14,
        6.5,
        1.0,
        12
      );
    } else if (col.hit) {
      if (this.powerUps.consumeShield()) {
        // Shield absorbs collision cleanly!
        this.hadCollision = true;
        this.hitstopTimer = 0.055;
        this.cameraController.triggerShake(0.42);
        this.audio.playShieldBreak();
        this.vibrate(45);
        this.player.invulnerableTimer = 1.25;
        if (col.shatteredObstacle) {
          col.shatteredObstacle.destroyed = true;
          this.particles.emitBurst(
            col.shatteredObstacle.x,
            1.1,
            col.shatteredObstacle.z,
            0x4fd4ff,
            18,
            7.0,
            1.1,
            10
          );
        }
        this.nearMissBanner = 'SHIELD ABSORBED IMPACT';
        this.nearMissTimer = 1.4;
      } else {
        this.triggerDeath(false, col.shatteredObstacle);
        return;
      }
    } else if (col.nearMiss) {
      this.runScore += Math.floor(45 * activeMult);
      this.nearMissBanner = 'CLOSE DODGE +45';
      this.nearMissTimer = 0.95;
    }

    // Scene light tracking, camera follow, particles
    this.sceneManager.followPlayer(this.player.z);
    this.cameraController.updateChase(
      dt,
      this.player.group.position,
      this.player.vx,
      this.runSpeed,
      hasSpeedBoost,
      envFlags.inTunnel,
      false
    );
    this.particles.update(dt, this.player.z);

    // Emit HUD snapshot at ~15Hz so React UI stays ultra-smooth
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.065) {
      this.hudEmitAccum = 0;
      this.emitHudSnapshot();
    }
  }

  private triggerDeath(fell: boolean, obs?: ActiveObstacle | null): void {
    this.hadCollision = true;
    const fallDir = this.player.triggerDeath(fell, obs, this.runSpeed);
    this.hitstopTimer = fell ? 0 : 0.045;
    this.deathDelayTimer = fell ? 0.65 : 1.48;
    this.cameraController.triggerShake(fell ? 0.42 : 0.58);
    this.audio.playCollision(fell ? 'void' : fallDir === 'forward_trip' ? 'trip' : 'heavy');
    this.audio.playFunnyHindiDeathVoice();
    this.vibrate(95);
    this.particles.emitBurst(
      this.player.x,
      this.player.y + (fallDir === 'forward_trip' ? 0.45 : 1.05),
      this.player.z,
      0xd4a537,
      20,
      6.2,
      1.0,
      11
    );
  }

  private finalizeRun(): void {
    this.gameState = 'GAMEOVER';
    this.input.setEnabled(false);
    this.audio.playGameOver();

    const modeDef = getModeById(this.save.selectedMode);
    const { text, ratio } = this.computeModeObjective();

    const rawStats: RunStats = {
      score: Math.floor(this.runScore),
      distance: Math.floor(this.runDistance),
      coins: this.runCoins,
      jumps: this.runJumps,
      slides: this.runSlides,
      powerUpsCollected: this.runPowerUps,
      magnetCoins: this.runMagnetCoins,
      durationSeconds: Math.floor(this.runDuration),
      speed: Math.round(this.runSpeed),
      multiplier: Math.round((this.save.upgrades.score_multiplier || 1) * 10) / 10,
      hadCollision: this.hadCollision,
      revivesUsed: this.revivesUsed,
      modeCompleted: this.modeCompleted,
      modeObjectiveLabel: text,
      modeObjectiveProgress: ratio,
      modeTimeRemaining: this.modeTimeRemaining,
      biome: this.activeBiomeId,
      mode: modeDef.id,
      isNewHighScore: false,
      isNewBestDistance: false,
      xpEarned: 0,
      leveledUp: false,
      newLevel: this.save.level,
      completedMissionTitles: [],
      unlockedAchievementNames: [],
    };

    this.callbacks.onRunEnded(rawStats);
  }

  private computeModeObjective(): { text: string; ratio: number } {
    const modeDef = getModeById(this.save.selectedMode);
    if (modeDef.id === 'coin_rush' && modeDef.targetCoins) {
      const r = Math.min(1, this.runCoins / modeDef.targetCoins);
      return { text: `Coins ${this.runCoins} / ${modeDef.targetCoins}`, ratio: r };
    }
    if (modeDef.id === 'time_challenge' && modeDef.targetDistance) {
      const r = Math.min(1, this.runDistance / modeDef.targetDistance);
      return { text: `Sprint ${Math.floor(this.runDistance)}m / ${modeDef.targetDistance}m`, ratio: r };
    }
    if (modeDef.id === 'daily_challenge' && modeDef.targetDistance && modeDef.targetCoins) {
      const r = Math.min(
        1,
        (Math.min(1, this.runDistance / modeDef.targetDistance) +
          Math.min(1, this.runCoins / modeDef.targetCoins)) /
          2
      );
      return {
        text: `${Math.floor(this.runDistance)}/${modeDef.targetDistance}m · ${this.runCoins}/${modeDef.targetCoins}g`,
        ratio: r,
      };
    }
    if (modeDef.targetDistance) {
      const r = Math.min(1, this.runDistance / modeDef.targetDistance);
      return { text: `Goal ${Math.floor(this.runDistance)}m / ${modeDef.targetDistance}m`, ratio: r };
    }
    return { text: `Endless Pursuit · ${Math.round(this.runSpeed)} m/s`, ratio: 0 };
  }

  private emitHudSnapshot(): void {
    const modeDef = getModeById(this.save.selectedMode);
    const biomeDef = getBiomeById(this.activeBiomeId);
    const eq = this.powerUps.getEquippedCooldown();
    const obj = this.computeModeObjective();

    // Find first incomplete daily mission to display subtly in HUD
    let trackedTitle = 'All Daily Missions Complete';
    let trackedRatio = 1;
    for (const m of MISSIONS) {
      if (m.category !== 'daily') continue;
      const p = this.save.missions[m.id];
      if (!p || !p.completed) {
        let liveProg = p?.progress || 0;
        if (m.metric === 'total_distance') liveProg += Math.floor(this.runDistance);
        else if (m.metric === 'total_coins') liveProg += this.runCoins;
        else if (m.metric === 'jumps') liveProg += this.runJumps;
        else if (m.metric === 'slides') liveProg += this.runSlides;
        else if (m.metric === 'powerups_collected') liveProg += this.runPowerUps;
        trackedTitle = `${m.title} (${Math.min(m.target, liveProg)}/${m.target})`;
        trackedRatio = Math.min(1, liveProg / m.target);
        break;
      }
    }

    const activeMult =
      ((this.save.upgrades.score_multiplier || 1) + (this.save.selectedMode === 'survival' ? 1 : 0)) *
      (this.powerUps.has('score_booster') ? 2 : 1);

    this.callbacks.onHudUpdate({
      score: Math.floor(this.runScore),
      distance: Math.floor(this.runDistance),
      coins: this.runCoins,
      multiplier: activeMult,
      speed: Math.round(this.runSpeed),
      activePowerUps: this.powerUps.getActiveStates(),
      equippedPowerUpCooldown: Math.ceil(eq.remaining),
      equippedPowerUpReady: eq.ready,
      biomeName: biomeDef.name,
      modeLabel: modeDef.name,
      modeObjectiveText: obj.text,
      modeObjectiveRatio: obj.ratio,
      modeTimeRemaining: this.modeTimeRemaining,
      trackedMissionTitle: trackedTitle,
      trackedMissionRatio: trackedRatio,
      fps: this.measuredFps,
      nearMissText: this.nearMissBanner,
      speedLinesActive: this.powerUps.has('speed_boost') || this.runSpeed > 32,
    });
  }

  private vibrate(ms: number): void {
    if (this.save.settings.vibrationEnabled && typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(ms);
      } catch {
        // Ignore on unsupported platforms
      }
    }
  }

  public dispose(): void {
    this.isDisposed = true;
    this.cancelScheduledFrame();
    window.removeEventListener('resize', this.onResizeBound);
    document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.input.detach();
    this.audio.dispose();
    this.track?.dispose();
    this.subwayTrack?.dispose();
    this.obstacles?.dispose();
    this.coins?.dispose();
    this.powerUps?.dispose();
    this.particles?.dispose();
    this.player?.dispose();
    this.sceneManager?.dispose();
    this.materials?.dispose();
    this.renderer.dispose();
  }
}

export { BIOMES };
