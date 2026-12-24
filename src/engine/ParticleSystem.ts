import * as THREE from 'three';
import { MaterialLibrary } from './MaterialLibrary';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  color: THREE.Color;
}

const MAX_BURST_PARTICLES = 180;
const AMBIENT_DUST_COUNT = 220;

/**
 * Zero-GC pooled InstancedMesh particle burst system (dust, gold sparkles, water splashes,
 * fire embers, debris) plus atmospheric floating jungle dust motes.
 */
export class ParticleSystem {
  public readonly group = new THREE.Group();
  private readonly burstMesh: THREE.InstancedMesh;
  private readonly slots: ParticleSlot[] = [];
  private cursor = 0;

  private readonly ambientPoints: THREE.Points;
  private readonly ambientPositions: Float32Array;
  private readonly _dummy = new THREE.Object3D();

  constructor(materials: MaterialLibrary) {
    const geo = new THREE.DodecahedronGeometry(0.14, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.burstMesh = new THREE.InstancedMesh(geo, mat, MAX_BURST_PARTICLES);
    this.burstMesh.frustumCulled = false;
    this.burstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const white = new THREE.Color(0xffffff);
    this._dummy.scale.setScalar(0);
    this._dummy.updateMatrix();

    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      this.slots.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        gravity: 9,
        color: new THREE.Color(0xffffff),
      });
      this.burstMesh.setMatrixAt(i, this._dummy.matrix);
      this.burstMesh.setColorAt(i, white);
    }
    this.burstMesh.instanceMatrix.needsUpdate = true;
    if (this.burstMesh.instanceColor) this.burstMesh.instanceColor.needsUpdate = true;
    this.group.add(this.burstMesh);

    // Ambient floating dust motes / leaves around player
    const dustGeo = new THREE.BufferGeometry();
    this.ambientPositions = new Float32Array(AMBIENT_DUST_COUNT * 3);
    for (let i = 0; i < AMBIENT_DUST_COUNT; i++) {
      this.ambientPositions[i * 3] = (Math.random() - 0.5) * 32;
      this.ambientPositions[i * 3 + 1] = 0.6 + Math.random() * 11;
      this.ambientPositions[i * 3 + 2] = -Math.random() * 55 + 10;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.ambientPositions, 3));
    this.ambientPoints = new THREE.Points(dustGeo, materials.dustParticleMat);
    this.ambientPoints.frustumCulled = false;
    this.group.add(this.ambientPoints);
  }

  public emitBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed = 4.5,
    size = 0.9,
    gravity = 11
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.slots[this.cursor];
      this.cursor = (this.cursor + 1) % MAX_BURST_PARTICLES;

      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 0.35;
      slot.y = y + Math.random() * 0.3;
      slot.z = z + (Math.random() - 0.5) * 0.35;
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.85);
      slot.vx = Math.cos(angle) * spd;
      slot.vy = speed * (0.4 + Math.random() * 0.9);
      slot.vz = Math.sin(angle) * spd;
      slot.maxLife = 0.28 + Math.random() * 0.32;
      slot.life = slot.maxLife;
      slot.size = size * (0.65 + Math.random() * 0.65);
      slot.gravity = gravity;
      slot.color.setHex(colorHex);
      this.burstMesh.setColorAt(
        (this.cursor - 1 + MAX_BURST_PARTICLES) % MAX_BURST_PARTICLES,
        slot.color
      );
    }
    if (this.burstMesh.instanceColor) {
      this.burstMesh.instanceColor.needsUpdate = true;
    }
  }

  public update(dt: number, playerZ: number): void {
    let anyChanged = false;
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      anyChanged = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        this._dummy.position.set(0, -100, 0);
        this._dummy.scale.setScalar(0);
        this._dummy.updateMatrix();
        this.burstMesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }

      s.vy -= s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;

      const t = s.life / s.maxLife;
      this._dummy.position.set(s.x, s.y, s.z);
      this._dummy.rotation.set(s.life * 6, s.life * 4, 0);
      this._dummy.scale.setScalar(s.size * t);
      this._dummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, this._dummy.matrix);
    }

    if (anyChanged) {
      this.burstMesh.instanceMatrix.needsUpdate = true;
    }

    // Recycle floating ambient dust around the moving player
    const pos = this.ambientPositions;
    for (let i = 0; i < AMBIENT_DUST_COUNT; i++) {
      const idx = i * 3;
      pos[idx] += Math.sin(i + playerZ * 0.04) * dt * 0.45;
      pos[idx + 1] -= dt * 0.35;
      if (pos[idx + 1] < 0.2) pos[idx + 1] = 10.5;

      if (pos[idx + 2] > playerZ + 12) {
        pos[idx + 2] = playerZ - 58 - Math.random() * 14;
        pos[idx] = (Math.random() - 0.5) * 32;
      } else if (pos[idx + 2] < playerZ - 76) {
        pos[idx + 2] = playerZ - Math.random() * 55;
      }
    }
    this.ambientPoints.geometry.attributes.position.needsUpdate = true;
  }

  public clear(): void {
    this._dummy.scale.setScalar(0);
    this._dummy.position.set(0, -100, 0);
    this._dummy.updateMatrix();
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      this.slots[i].active = false;
      this.burstMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.burstMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.burstMesh.geometry.dispose();
    (this.burstMesh.material as THREE.Material).dispose();
    this.ambientPoints.geometry.dispose();
  }
}
