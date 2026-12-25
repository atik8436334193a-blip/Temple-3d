import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCcw } from 'lucide-react';
import { getCharacterById } from '../data/gameData';
import {
  instantiateRealisticHumanRig,
  preloadRealisticHumanAssets,
} from '../engine/HumanGltfLoader';
import { MaterialLibrary } from '../engine/MaterialLibrary';
import { PlayerAnimMode, PlayerAnimationController, PlayerRig } from '../engine/PlayerAnimationController';
import { CharacterCustomization, CharacterId } from '../types/game';

interface CharacterPreviewCanvasProps {
  characterId: CharacterId;
  skinId: string;
  customization?: CharacterCustomization;
  outfitId?: string;
  isLocked?: boolean;
  isEquipped?: boolean;
  heightClassName?: string;
}

type PreviewAnim = 'idle' | 'walk' | 'run';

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

export const CharacterPreviewCanvas: React.FC<CharacterPreviewCanvasProps> = ({
  characterId,
  skinId,
  customization,
  outfitId,
  isLocked = false,
  isEquipped = false,
  heightClassName = 'h-64 sm:h-72',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [animMode, setAnimMode] = useState<PreviewAnim>('idle');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const animModeRef = useRef<PreviewAnim>('idle');
  animModeRef.current = animMode;

  const yawRef = useRef(0.18);
  const targetYawRef = useRef(0.18);
  const draggingRef = useRef(false);
  const lastPointerXRef = useRef(0);
  const userDraggedRef = useRef(false);
  const swapFlashRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);

  const stageRef = useRef<{
    scene: THREE.Scene;
    materials: MaterialLibrary;
    animator: PlayerAnimationController;
    maxAnisotropy: number;
    rigHost: THREE.Group;
    goldRingMat: THREE.MeshStandardMaterial;
    currentRig: PlayerRig | null;
    loadToken: number;
    disposed: boolean;
  } | null>(null);

  // Initialize isolated Three.js preview viewport once per modal mount
  useEffect(() => {
    const host = containerRef.current;
    if (!host) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setErrorMsg('3D preview unavailable on this device.');
      setLoading(false);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    const lowEndPreview = (typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4) <= 2;
    renderer.shadowMap.enabled = !isSoftwareGl && !lowEndPreview;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, host.clientWidth || 320);
    const h = Math.max(1, host.clientHeight || 280);
    renderer.setSize(w, h);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // PMREM studio lighting for rich metallic armor, gold & visor speculars.
    // Guard against software/emulator GLES2 decoders and Android WebView where HalfFloatType cube
    // glGenerateMipmap logs GL_INVALID_VALUE natively inside Chromium before gl.getError() can catch it.
    let envRT: THREE.WebGLRenderTarget | null = null;
    const glCtx = renderer.getContext();
    const isAndroidWebView =
      typeof navigator !== 'undefined' && /; wv\)|\bAndroid\b/i.test(navigator.userAgent);
    const supportsFloatColorBuffer =
      renderer.extensions.has('EXT_color_buffer_float') ||
      renderer.extensions.has('EXT_color_buffer_half_float');
    if (!isSoftwareGl && !isAndroidWebView && supportsFloatColorBuffer) {
      let roomEnv: RoomEnvironment | null = null;
      let pmrem: THREE.PMREMGenerator | null = null;
      try {
        while (glCtx.getError() !== glCtx.NO_ERROR) {
          // Clear stale GL errors before probing PMREM generation.
        }
        pmrem = new THREE.PMREMGenerator(renderer);
        roomEnv = new RoomEnvironment();
        const candidate = pmrem.fromScene(roomEnv, 0.04);
        if (glCtx.getError() === glCtx.NO_ERROR) {
          envRT = candidate;
          scene.environment = candidate.texture;
        } else {
          candidate.dispose();
        }
      } catch {
        envRT?.dispose();
        envRT = null;
        scene.environment = null;
      } finally {
        roomEnv?.dispose();
        pmrem?.dispose();
      }
    }

    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 30);
    camera.position.set(0, 1.38, 3.65);
    camera.lookAt(0, 0.96, 0);

    // 3-point ancient temple lighting rig
    const hemi = new THREE.HemisphereLight(0xf6e6c4, 0x243026, envRT ? 0.95 : 1.24);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe6ba, 2.35);
    keyLight.position.set(2.4, 4.2, 3.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    keyLight.shadow.camera.left = -2;
    keyLight.shadow.camera.right = 2;
    keyLight.shadow.camera.top = 2.6;
    keyLight.shadow.camera.bottom = -0.5;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7cc8ff, 1.15);
    rimLight.position.set(-2.6, 2.8, -2.5);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0xd4a537, 1.2, 7);
    fillLight.position.set(-1.6, 1.2, 2.0);
    scene.add(fillLight);

    // Carved dark stone pedestal with gilded inlay ring
    const pedestalGroup = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x252822,
      roughness: 0.82,
      metalness: 0.12,
    });
    const goldRingMat = new THREE.MeshStandardMaterial({
      color: 0xd4a537,
      roughness: 0.28,
      metalness: 0.85,
      emissive: new THREE.Color(0xf5c84c),
      emissiveIntensity: 0.08,
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.96, 0.16, 32), stoneMat);
    disc.position.y = -0.08;
    disc.receiveShadow = true;
    pedestalGroup.add(disc);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.022, 10, 40), goldRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.002;
    pedestalGroup.add(ring);
    scene.add(pedestalGroup);

    const rigHost = new THREE.Group();
    scene.add(rigHost);

    const maxAnisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const materials = new MaterialLibrary(maxAnisotropy);
    const animator = new PlayerAnimationController();

    const stage = {
      scene,
      materials,
      animator,
      maxAnisotropy,
      rigHost,
      goldRingMat,
      currentRig: null as PlayerRig | null,
      loadToken: 0,
      disposed: false,
    };
    stageRef.current = stage;

    const resizeObserver = new ResizeObserver(() => {
      if (stage.disposed) return;
      const nw = Math.max(1, host.clientWidth);
      const nh = Math.max(1, host.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    resizeObserver.observe(host);

    let frameId = 0;
    let lastTime = performance.now();
    const gl = renderer.getContext();
    const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;

    const afterDraw = (fn: () => void) => {
      if (!isSoftwareGl) {
        frameId = window.requestAnimationFrame(fn);
        return;
      }
      if (isWebGL2) {
        const gl2 = gl as WebGL2RenderingContext;
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          gl2.flush();
          const poll = () => {
            if (stage.disposed) {
              gl2.deleteSync(sync);
              return;
            }
            const status = gl2.clientWaitSync(sync, 0, 0);
            if (status === gl2.TIMEOUT_EXPIRED) {
              frameId = window.setTimeout(poll, 4);
              return;
            }
            gl2.deleteSync(sync);
            frameId = window.requestAnimationFrame(fn);
          };
          frameId = window.setTimeout(poll, 4);
          return;
        }
      }
      frameId = window.requestAnimationFrame(fn);
    };

    const tick = () => {
      if (stage.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!draggingRef.current && !userDraggedRef.current) {
        targetYawRef.current += dt * 0.28;
      }
      yawRef.current = THREE.MathUtils.lerp(yawRef.current, targetYawRef.current, 1 - Math.exp(-9.5 * dt));
      rigHost.rotation.y = yawRef.current;

      // Golden pedestal flash pulse when switching outfits
      if (swapFlashRef.current > 0) {
        swapFlashRef.current = Math.max(0, swapFlashRef.current - dt * 2.2);
        goldRingMat.emissiveIntensity = 0.08 + swapFlashRef.current * 1.8;
        const pulseScale = 1 + Math.sin(swapFlashRef.current * Math.PI) * 0.06;
        ring.scale.set(pulseScale, pulseScale, 1);
      } else {
        goldRingMat.emissiveIntensity = 0.08;
        ring.scale.set(1, 1, 1);
      }

      if (stage.currentRig) {
        const mode: PlayerAnimMode =
          animModeRef.current === 'run'
            ? 'run'
            : animModeRef.current === 'walk'
              ? 'run'
              : 'idle';
        const speed = animModeRef.current === 'run' ? 21 : animModeRef.current === 'walk' ? 10 : 0;
        // Face character forward (+Z toward camera) by rotating rig root by Math.PI
        stage.currentRig.root.rotation.y = Math.PI;
        stage.animator.update(stage.currentRig, mode, dt, speed, 0, 0, false, false, false);
      }

      renderer.render(scene, camera);
      afterDraw(tick);
    };
    afterDraw(tick);

    return () => {
      stage.disposed = true;
      stageRef.current = null;
      window.clearTimeout(frameId);
      window.cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      animator.dispose();

      // Dispose active rig
      if (stage.currentRig) {
        disposeRigObject(stage.currentRig.root, materials.contactShadowMat);
        rigHost.remove(stage.currentRig.root);
      }
      disc.geometry.dispose();
      ring.geometry.dispose();
      stoneMat.dispose();
      goldRingMat.dispose();
      materials.dispose();
      envRT?.dispose();
      renderer.dispose();
    };
  }, []);

  // Swap 3D character rig immediately whenever character, skin, outfit, or customization changes
  const customKey = JSON.stringify(customization || {});
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || stage.disposed) return;

    const token = ++stage.loadToken;
    setLoading(true);
    setErrorMsg('');

    const gender = getCharacterById(characterId).gender || 'male';
    preloadRealisticHumanAssets(gender, characterId)
      .then((assets) => {
        if (stage.disposed || token !== stage.loadToken) return;

        const parsedCustom: CharacterCustomization | undefined =
          customKey === '{}' ? undefined : (JSON.parse(customKey) as CharacterCustomization);

        const { rig, clips } = instantiateRealisticHumanRig(
          assets,
          characterId,
          skinId,
          stage.materials,
          stage.maxAnisotropy,
          parsedCustom,
          outfitId
        );

        // Hide ground contact shadow plane on pedestal so the stone disc stays crisp
        rig.contactShadow.visible = false;
        rig.root.rotation.y = Math.PI;

        if (stage.currentRig) {
          stage.rigHost.remove(stage.currentRig.root);
          disposeRigObject(stage.currentRig.root, stage.materials.contactShadowMat);
        }

        stage.currentRig = rig;
        stage.rigHost.add(rig.root);
        stage.animator.bindRig(rig, clips);

        // Smooth celebratory spin & golden pedestal pulse on subsequent swaps
        if (hasLoadedOnceRef.current) {
          targetYawRef.current = yawRef.current + Math.PI * 1.15;
          swapFlashRef.current = 1.0;
        }
        hasLoadedOnceRef.current = true;
        setLoading(false);
      })
      .catch(() => {
        if (stage.disposed || token !== stage.loadToken) return;
        setErrorMsg('Unable to load 3D character preview.');
        setLoading(false);
      });
  }, [characterId, skinId, customKey, outfitId]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    userDraggedRef.current = true;
    lastPointerXRef.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - lastPointerXRef.current;
    lastPointerXRef.current = e.clientX;
    targetYawRef.current += dx * 0.012;
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  const handleResetView = () => {
    userDraggedRef.current = false;
    targetYawRef.current = 0.18;
  };

  return (
    <div
      className={`relative ${heightClassName} w-full overflow-hidden rounded-xl border border-[#d4a537]/25 bg-[radial-gradient(ellipse_at_50%_38%,rgba(68,54,28,0.52)_0%,rgba(16,20,16,0.92)_74%)] select-none`}
    >
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="h-full w-full cursor-grab active:cursor-grabbing touch-none"
      />

      {/* Top status badge */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5">
        {isEquipped ? (
          <span className="rounded-md border border-[#56c491]/50 bg-[#143024]/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#9cf2c8]">
            Equipped
          </span>
        ) : isLocked ? (
          <span className="rounded-md border border-[#d4a537]/40 bg-black/75 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#f2c657]">
            Preview · Locked
          </span>
        ) : (
          <span className="rounded-md border border-white/20 bg-black/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#e6dfd0]">
            Preview · Owned
          </span>
        )}
      </div>

      {/* Top right reset rotation button */}
      <button
        type="button"
        onClick={handleResetView}
        title="Reset camera angle"
        className="absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-black/65 text-[#ded7c8] hover:bg-black/85 hover:text-white cursor-pointer"
      >
        <RotateCcw className="h-3.5 w-3.5" />
      </button>

      {/* Bottom animation mode controls & drag hint */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
        <span className="pointer-events-none text-[10px] text-[#bdb6a7]/90 bg-black/55 px-2 py-0.5 rounded">
          Drag to rotate 360°
        </span>
        <div className="flex items-center gap-1 rounded-md bg-black/70 border border-white/10 p-0.5">
          {(['idle', 'walk', 'run'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setAnimMode(mode)}
              className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide cursor-pointer ${
                animMode === mode
                  ? 'bg-[#d4a537] text-[#14110b]'
                  : 'text-[#cfc8b8] hover:text-white'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {/* Loading / Error overlay */}
      {loading && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
          <span className="rounded-md bg-black/80 border border-[#d4a537]/40 px-3 py-1.5 text-xs font-semibold text-[#f7dc8c]">
            Loading 3D Explorer...
          </span>
        </div>
      )}
      {errorMsg && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/75 p-4 text-center">
          <span className="text-xs text-[#f0a8a8]">{errorMsg}</span>
        </div>
      )}
    </div>
  );
};

function disposeRigObject(root: THREE.Object3D, sharedShadowMat: THREE.Material): void {
  const disposedMats = new Set<THREE.Material>();
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      if (!mesh.userData?.sharedGltfGeometry) {
        mesh.geometry.dispose();
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (mat && mat !== sharedShadowMat && !disposedMats.has(mat)) {
          disposedMats.add(mat);
          mat.dispose();
        }
      }
    }
  });
}
