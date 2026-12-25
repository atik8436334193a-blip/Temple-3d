import * as THREE from 'three';
import { BiomeDefinition } from '../types/game';

function shouldAvoidMipmaps(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /; wv\)|\bAndroid\b/i.test(navigator.userAgent);
}

/**
 * Procedural PBR Texture & Material library with zero external URL dependencies.
 * Generates high-detail ancient stone, weathered timber planks, jungle moss,
 * water/lava flows, and soft contact shadows via HTML5 Canvas.
 */
export class MaterialLibrary {
  public readonly stoneRoadMat: THREE.MeshStandardMaterial;
  public readonly stoneTrimMat: THREE.MeshStandardMaterial;
  public readonly stoneDarkMat: THREE.MeshStandardMaterial;
  public readonly woodPlankMat: THREE.MeshStandardMaterial;
  public readonly ropeMat: THREE.MeshStandardMaterial;
  public readonly terrainMat: THREE.MeshStandardMaterial;
  public readonly foliageMat: THREE.MeshStandardMaterial;
  public readonly foliageAltMat: THREE.MeshStandardMaterial;
  public readonly trunkMat: THREE.MeshStandardMaterial;
  public readonly waterMat: THREE.MeshStandardMaterial;
  public readonly brassTrimMat: THREE.MeshStandardMaterial;
  public readonly steelBladeMat: THREE.MeshStandardMaterial;
  public readonly fireMat: THREE.MeshBasicMaterial;
  public readonly sunbeamMat: THREE.MeshBasicMaterial;
  public readonly contactShadowMat: THREE.MeshBasicMaterial;
  public readonly dustParticleMat: THREE.PointsMaterial;

  private readonly stoneAlbedoTex: THREE.CanvasTexture;
  private readonly stoneBumpTex: THREE.CanvasTexture;
  private readonly woodAlbedoTex: THREE.CanvasTexture;
  private readonly woodBumpTex: THREE.CanvasTexture;
  private readonly waterTex: THREE.CanvasTexture;
  private readonly shadowTex: THREE.CanvasTexture;
  private readonly dustTex: THREE.CanvasTexture;
  private readonly avoidMipmaps: boolean;

  constructor(maxAnisotropy: number) {
    this.avoidMipmaps = shouldAvoidMipmaps();
    const aniso = this.avoidMipmaps ? 1 : Math.min(4, Math.max(1, maxAnisotropy));

    const stonePair = this.createStoneTextures(aniso);
    this.stoneAlbedoTex = stonePair.albedo;
    this.stoneBumpTex = stonePair.bump;

    const woodPair = this.createWoodTextures(aniso);
    this.woodAlbedoTex = woodPair.albedo;
    this.woodBumpTex = woodPair.bump;

    this.waterTex = this.createWaterTexture(aniso);
    this.shadowTex = this.createRadialShadowTexture();
    this.dustTex = this.createDustSpriteTexture();

    this.stoneRoadMat = new THREE.MeshStandardMaterial({
      color: 0x998e77,
      map: this.stoneAlbedoTex,
      bumpMap: this.stoneBumpTex,
      bumpScale: 0.14,
      roughness: 0.86,
      metalness: 0.06,
    });

    this.stoneTrimMat = new THREE.MeshStandardMaterial({
      color: 0x6c7559,
      map: this.stoneAlbedoTex,
      bumpMap: this.stoneBumpTex,
      bumpScale: 0.18,
      roughness: 0.82,
      metalness: 0.1,
    });

    this.stoneDarkMat = new THREE.MeshStandardMaterial({
      color: 0x4b473f,
      bumpMap: this.stoneBumpTex,
      bumpScale: 0.12,
      roughness: 0.9,
      metalness: 0.08,
    });

    this.woodPlankMat = new THREE.MeshStandardMaterial({
      color: 0x8a5e39,
      map: this.woodAlbedoTex,
      bumpMap: this.woodBumpTex,
      bumpScale: 0.12,
      roughness: 0.84,
      metalness: 0.04,
    });

    this.ropeMat = new THREE.MeshStandardMaterial({
      color: 0xb69562,
      roughness: 0.95,
      metalness: 0.0,
    });

    this.terrainMat = new THREE.MeshStandardMaterial({
      color: 0x3a472c,
      bumpMap: this.stoneBumpTex,
      bumpScale: 0.25,
      roughness: 0.94,
      metalness: 0.02,
    });

    this.foliageMat = new THREE.MeshStandardMaterial({
      color: 0x275b34,
      roughness: 0.82,
      metalness: 0.02,
    });

    this.foliageAltMat = new THREE.MeshStandardMaterial({
      color: 0x3f7a3e,
      roughness: 0.78,
      metalness: 0.03,
    });

    this.trunkMat = new THREE.MeshStandardMaterial({
      color: 0x4f3a29,
      bumpMap: this.woodBumpTex,
      bumpScale: 0.14,
      roughness: 0.93,
      metalness: 0.02,
    });

    this.waterMat = new THREE.MeshStandardMaterial({
      color: 0x26797a,
      emissive: 0x092425,
      emissiveIntensity: 0.55,
      map: this.waterTex,
      roughness: 0.18,
      metalness: 0.35,
      transparent: true,
      opacity: 0.88,
    });

    this.brassTrimMat = new THREE.MeshStandardMaterial({
      color: 0xd9a738,
      roughness: 0.28,
      metalness: 0.85,
    });

    this.steelBladeMat = new THREE.MeshStandardMaterial({
      color: 0xc2ccd4,
      roughness: 0.2,
      metalness: 0.92,
    });

    this.fireMat = new THREE.MeshBasicMaterial({
      color: 0xff9b2f,
      transparent: true,
      opacity: 0.92,
    });

    this.sunbeamMat = new THREE.MeshBasicMaterial({
      color: 0xffe4a3,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });

    this.dustParticleMat = new THREE.PointsMaterial({
      color: 0xfff0c8,
      map: this.dustTex,
      size: 0.28,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }

  public applyBiome(biome: BiomeDefinition): void {
    this.stoneRoadMat.color.setHex(biome.stoneColor);
    this.stoneTrimMat.color.setHex(biome.stoneAccent);
    this.terrainMat.color.setHex(biome.groundColor);
    this.foliageMat.color.setHex(biome.foliageColor);
    this.foliageAltMat.color.setHex(biome.foliageAlt);
    this.waterMat.color.setHex(biome.waterColor);
    this.waterMat.emissive.setHex(biome.waterEmissive);
    this.waterMat.emissiveIntensity = biome.id === 'lava_temple' ? 1.35 : 0.48;
    this.fireMat.color.setHex(biome.torchColor);
    this.sunbeamMat.color.setHex(biome.sunColor);
    this.dustParticleMat.color.setHex(biome.sunColor);
  }

  public updateAnimatedTextures(dt: number): void {
    this.waterTex.offset.y -= dt * 0.45;
    this.waterTex.offset.x += dt * 0.06;
  }

  private createStoneTextures(aniso: number): { albedo: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
    const size = 256;
    const c1 = document.createElement('canvas');
    c1.width = size;
    c1.height = size;
    const ctx = c1.getContext('2d')!;

    const c2 = document.createElement('canvas');
    c2.width = size;
    c2.height = size;
    const bctx = c2.getContext('2d')!;

    // Base mortar
    ctx.fillStyle = '#3b3c33';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#202020';
    bctx.fillRect(0, 0, size, size);

    const rows = 4;
    const cols = 3;
    const rowH = size / rows;
    const colW = size / cols;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * colW + offset;
        const y = r * rowH;
        const shade = 165 + ((r * 19 + c * 31) % 35);
        const warm = 152 + ((r * 13 + c * 23) % 28);
        const blue = 132 + ((r * 11 + c * 17) % 22);
        ctx.fillStyle = `rgb(${shade}, ${warm}, ${blue})`;
        ctx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

        bctx.fillStyle = `rgb(${195 + ((r + c) % 3) * 14}, ${195 + ((r + c) % 3) * 14}, ${195 + ((r + c) % 3) * 14})`;
        bctx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

        // Weathering speckles & ancient chisel marks
        for (let s = 0; s < 18; s++) {
          const sx = x + 6 + ((s * 37 + r * 29) % Math.max(8, Math.floor(colW - 12)));
          const sy = y + 6 + ((s * 23 + c * 41) % Math.max(8, Math.floor(rowH - 12)));
          ctx.fillStyle = s % 3 === 0 ? 'rgba(65, 92, 52, 0.25)' : 'rgba(35, 32, 26, 0.18)';
          ctx.fillRect(sx, sy, 4, 3);
        }
      }
    }

    // Subtle mossy border seams
    ctx.strokeStyle = 'rgba(55, 86, 46, 0.32)';
    ctx.lineWidth = 4;
    for (let r = 0; r <= rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * rowH);
      ctx.lineTo(size, r * rowH);
      ctx.stroke();
    }

    const albedo = new THREE.CanvasTexture(c1);
    albedo.colorSpace = THREE.SRGBColorSpace;
    albedo.wrapS = THREE.RepeatWrapping;
    albedo.wrapT = THREE.RepeatWrapping;
    albedo.repeat.set(2, 5);
    albedo.anisotropy = aniso;
    if (this.avoidMipmaps) {
      albedo.generateMipmaps = false;
      albedo.minFilter = THREE.LinearFilter;
      albedo.magFilter = THREE.LinearFilter;
    }

    const bump = new THREE.CanvasTexture(c2);
    bump.wrapS = THREE.RepeatWrapping;
    bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(2, 5);
    bump.anisotropy = aniso;
    if (this.avoidMipmaps) {
      bump.generateMipmaps = false;
      bump.minFilter = THREE.LinearFilter;
      bump.magFilter = THREE.LinearFilter;
    }

    return { albedo, bump };
  }

  private createWoodTextures(aniso: number): { albedo: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
    const size = 256;
    const c1 = document.createElement('canvas');
    c1.width = size;
    c1.height = size;
    const ctx = c1.getContext('2d')!;

    const c2 = document.createElement('canvas');
    c2.width = size;
    c2.height = size;
    const bctx = c2.getContext('2d')!;

    ctx.fillStyle = '#332011';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#181818';
    bctx.fillRect(0, 0, size, size);

    const planks = 6;
    const ph = size / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * ph;
      const baseR = 135 + (i % 3) * 14;
      const baseG = 95 + (i % 3) * 10;
      const baseB = 58 + (i % 2) * 8;
      ctx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
      ctx.fillRect(2, y + 3, size - 4, ph - 6);

      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(2, y + 3, size - 4, ph - 6);

      // Wood grain lines
      for (let g = 0; g < 9; g++) {
        ctx.fillStyle = g % 2 === 0 ? 'rgba(52, 28, 12, 0.22)' : 'rgba(210, 165, 115, 0.12)';
        ctx.fillRect(4, y + 5 + g * ((ph - 10) / 9), size - 8, 2);
      }
    }

    const albedo = new THREE.CanvasTexture(c1);
    albedo.colorSpace = THREE.SRGBColorSpace;
    albedo.wrapS = THREE.RepeatWrapping;
    albedo.wrapT = THREE.RepeatWrapping;
    albedo.repeat.set(1, 3);
    albedo.anisotropy = aniso;
    if (this.avoidMipmaps) {
      albedo.generateMipmaps = false;
      albedo.minFilter = THREE.LinearFilter;
      albedo.magFilter = THREE.LinearFilter;
    }

    const bump = new THREE.CanvasTexture(c2);
    bump.wrapS = THREE.RepeatWrapping;
    bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(1, 3);
    bump.anisotropy = aniso;
    if (this.avoidMipmaps) {
      bump.generateMipmaps = false;
      bump.minFilter = THREE.LinearFilter;
      bump.magFilter = THREE.LinearFilter;
    }

    return { albedo, bump };
  }

  private createWaterTexture(aniso: number): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#8ec8cc';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 48; i++) {
      const y = (i / 48) * size;
      const x = ((i * 53) % size);
      const w = 40 + (i % 5) * 18;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(20,60,70,0.2)';
      ctx.fillRect(x, y, w, 5);
      if (x + w > size) {
        ctx.fillRect(0, y, x + w - size, 5);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 6);
    tex.anisotropy = aniso;
    if (this.avoidMipmaps) {
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
    }
    return tex;
  }

  private createRadialShadowTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (this.avoidMipmaps) {
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
    }
    return tex;
  }

  private createDustSpriteTexture(): THREE.CanvasTexture {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 250, 225, 1)');
    grad.addColorStop(0.5, 'rgba(255, 232, 175, 0.45)');
    grad.addColorStop(1, 'rgba(255, 220, 150, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (this.avoidMipmaps) {
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
    }
    return tex;
  }

  public dispose(): void {
    this.stoneAlbedoTex.dispose();
    this.stoneBumpTex.dispose();
    this.woodAlbedoTex.dispose();
    this.woodBumpTex.dispose();
    this.waterTex.dispose();
    this.shadowTex.dispose();
    this.dustTex.dispose();

    const mats = [
      this.stoneRoadMat,
      this.stoneTrimMat,
      this.stoneDarkMat,
      this.woodPlankMat,
      this.ropeMat,
      this.terrainMat,
      this.foliageMat,
      this.foliageAltMat,
      this.trunkMat,
      this.waterMat,
      this.brassTrimMat,
      this.steelBladeMat,
      this.fireMat,
      this.sunbeamMat,
      this.contactShadowMat,
      this.dustParticleMat,
    ];
    for (const m of mats) m.dispose();
  }
}
