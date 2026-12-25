import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BiomeDefinition, GraphicsQuality } from '../types/game';
import { MaterialLibrary } from './MaterialLibrary';

/**
 * Manages the Three.js Scene, studio PBR RoomEnvironment reflections, dynamic gradient Sky Dome,
 * biome-reactive directional sun light (with player-tracking shadow frustum), cool Hemisphere fill,
 * and horizon-matched exponential fog.
 */
export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly rimLight: THREE.DirectionalLight;
  private readonly skyDome: THREE.Mesh;
  private readonly skyUniforms: {
    topColor: { value: THREE.Color };
    bottomColor: { value: THREE.Color };
  };
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private readonly isSoftwareGl: boolean;

  constructor(renderer: THREE.WebGLRenderer, isSoftwareGl: boolean) {
    this.isSoftwareGl = isSoftwareGl;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8ea98d);
    this.scene.fog = new THREE.FogExp2(0x8ea98d, 0.0115);

    // Studio environment map for metallic gold coins, blades, and armor.
    // Guard against software/emulator GLES2 decoders and Android WebView where HalfFloatType cube
    // glGenerateMipmap logs GL_INVALID_VALUE natively inside Chromium before gl.getError() can catch it.
    const gl = renderer.getContext();
    const isAndroidWebView =
      typeof navigator !== 'undefined' && /; wv\)|\bAndroid\b/i.test(navigator.userAgent);
    const supportsFloatColorBuffer =
      renderer.extensions.has('EXT_color_buffer_float') ||
      renderer.extensions.has('EXT_color_buffer_half_float');
    if (!isSoftwareGl && !isAndroidWebView && supportsFloatColorBuffer) {
      let roomEnv: RoomEnvironment | null = null;
      let pmrem: THREE.PMREMGenerator | null = null;
      try {
        while (gl.getError() !== gl.NO_ERROR) {
          // Clear stale GL errors before probing PMREM generation.
        }
        pmrem = new THREE.PMREMGenerator(renderer);
        roomEnv = new RoomEnvironment();
        const target = pmrem.fromScene(roomEnv, 0.04);
        if (gl.getError() === gl.NO_ERROR) {
          this.envRenderTarget = target;
          this.scene.environment = target.texture;
        } else {
          target.dispose();
        }
      } catch {
        this.envRenderTarget?.dispose();
        this.envRenderTarget = null;
        this.scene.environment = null;
      } finally {
        roomEnv?.dispose();
        pmrem?.dispose();
      }
    }

    // Hemisphere Sky/Ground Fill Light (slightly richer when PMREM environment map is skipped)
    this.hemiLight = new THREE.HemisphereLight(
      0x9bd2c8,
      0x2c3b24,
      this.envRenderTarget ? 1.0 : 1.32
    );
    this.hemiLight.position.set(0, 40, 0);
    this.scene.add(this.hemiLight);

    // Warm Key Sun Light with tight shadow frustum tracking the player
    this.sunLight = new THREE.DirectionalLight(0xffe4b0, 2.4);
    this.sunLight.position.set(18, 28, 14);
    this.sunLight.castShadow = !isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    const d = 22;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle Rim Backlight to carve character silhouette from jungle canopy
    this.rimLight = new THREE.DirectionalLight(0xc2e3ff, 0.65);
    this.rimLight.position.set(-14, 12, -20);
    this.scene.add(this.rimLight);

    // Procedural Gradient Sky Dome that tracks the player
    this.skyUniforms = {
      topColor: { value: new THREE.Color(0x3b6e5c) },
      bottomColor: { value: new THREE.Color(0xb9cbb1) },
    };

    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = position;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          float t = smoothstep(-0.08, 0.58, h);
          gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
        }
      `,
    });

    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(155, 20, 14), skyMat);
    this.skyDome.frustumCulled = false;
    this.scene.add(this.skyDome);
  }

  public applyBiome(biome: BiomeDefinition, materials: MaterialLibrary): void {
    this.scene.background = new THREE.Color(biome.fogColor);
    this.scene.fog = new THREE.FogExp2(biome.fogColor, biome.fogDensity);
    this.skyUniforms.topColor.value.setHex(biome.skyTop);
    this.skyUniforms.bottomColor.value.setHex(biome.skyHorizon);

    this.sunLight.color.setHex(biome.sunColor);
    this.sunLight.intensity = biome.sunIntensity;
    this.hemiLight.color.setHex(biome.hemiSky);
    this.hemiLight.groundColor.setHex(biome.hemiGround);
    this.hemiLight.intensity = biome.hemiIntensity;

    materials.applyBiome(biome);
  }

  public applyShadowQuality(quality: GraphicsQuality, renderer: THREE.WebGLRenderer): void {
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const lowEndDevice = cores <= 2 || dpr < 1.0;
    if (this.isSoftwareGl || lowEndDevice || quality === 'low') {
      renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
      return;
    }
    renderer.shadowMap.enabled = true;
    this.sunLight.castShadow = true;
    // Cap shadow map resolution at 1024 on mobile GPUs (never 2048)
    const sz = quality === 'high' ? 1024 : 512;
    if (this.sunLight.shadow.mapSize.width !== sz) {
      this.sunLight.shadow.mapSize.set(sz, sz);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  public followPlayer(playerZ: number): void {
    this.skyDome.position.set(0, 0, playerZ);
    this.sunLight.position.set(18, 28, playerZ + 14);
    this.sunLight.target.position.set(0, 0, playerZ - 8);
    this.sunLight.target.updateMatrixWorld();
  }

  public dispose(): void {
    this.skyDome.geometry.dispose();
    (this.skyDome.material as THREE.Material).dispose();
    this.envRenderTarget?.dispose();
  }
}
