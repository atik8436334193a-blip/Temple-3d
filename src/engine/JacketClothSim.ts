import * as THREE from 'three';

export interface ClothSpringConfig {
  structuralStiffness: number;
  shearStiffness: number;
  bendStiffness: number;
  springDamping: number;
  airDrag: number;
  gravity: number;
  mass: number;
  substeps: number;
}

interface ClothSpring {
  a: number;
  b: number;
  restLength: number;
  stiffness: number;
  damping: number;
}

const DEFAULT_JACKET_CLOTH_CONFIG: ClothSpringConfig = {
  structuralStiffness: 175.0,
  shearStiffness: 85.0,
  bendStiffness: 38.0,
  springDamping: 6.8,
  airDrag: 3.4,
  gravity: 9.81,
  mass: 0.055,
  substeps: 3,
};

// Reusable module-scope math scratch objects (zero per-frame GC allocations)
const _worldQuat = new THREE.Quaternion();
const _invQuat = new THREE.Quaternion();
const _worldPos = new THREE.Vector3();
const _localGravity = new THREE.Vector3();
const _localWind = new THREE.Vector3();
const _worldWind = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _localUp = new THREE.Vector3();

/**
 * Spring-mass cloth physics simulation for the explorer's adventure jacket tails.
 *
 * Uses a 2D wrap-around particle grid pinned beneath the waist belt on the Hips bone,
 * driven by Hooke's-law structural, shear, and bending springs with velocity damping,
 * aerodynamic drag, turbulent wind flutter, lateral lane-switch inertia, jump/fall
 * vertical airflow, body-capsule anti-clipping collision, and strain limiting.
 */
export class JacketClothSim {
  public readonly mesh: THREE.Mesh;
  public readonly config: ClothSpringConfig;

  private readonly cols: number;
  private readonly rows: number;
  private readonly count: number;
  private readonly pinned: Uint8Array;
  private readonly restPos: Float32Array;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly force: Float32Array;
  private readonly springs: ClothSpring[] = [];
  private readonly geometry: THREE.BufferGeometry;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly clothMaterial: THREE.Material;
  private time = 0;

  constructor(
    sourceJacketMat: THREE.MeshPhysicalMaterial,
    config: Partial<ClothSpringConfig> = {}
  ) {
    this.config = { ...DEFAULT_JACKET_CLOTH_CONFIG, ...config };
    this.cols = 15;
    this.rows = 6;
    this.count = this.cols * this.rows;

    this.pinned = new Uint8Array(this.count);
    this.restPos = new Float32Array(this.count * 3);
    this.pos = new Float32Array(this.count * 3);
    this.vel = new Float32Array(this.count * 3);
    this.force = new Float32Array(this.count * 3);

    const uvs = new Float32Array(this.count * 2);
    const indices: number[] = [];

    // Open-front adventure jacket coat-tail wrapping 284 degrees around sides & back
    // theta = +PI/2 is BACK (+Z), theta = -PI/2 is FRONT (-Z, open around belt buckle)
    const startAngle = -Math.PI * 0.5 + 0.36;
    const endAngle = Math.PI * 1.5 - 0.36;
    const topY = -0.015; // Just below waist belt in Hips-local coordinates

    for (let r = 0; r < this.rows; r++) {
      const vFrac = r / (this.rows - 1); // 0 = waist pin, 1 = lower coat hem
      const rx = THREE.MathUtils.lerp(0.168, 0.214, vFrac);
      const rz = THREE.MathUtils.lerp(0.128, 0.156, vFrac);

      for (let c = 0; c < this.cols; c++) {
        const uFrac = c / (this.cols - 1);
        const theta = THREE.MathUtils.lerp(startAngle, endAngle, uFrac);
        const idx = r * this.cols + c;

        // Slightly longer tailored back panel tapering gracefully toward front open lapels
        const backWeight = 0.5 + 0.5 * Math.sin(theta); // 1 at back (+Z), 0 at front (-Z)
        const panelLength = 0.26 + backWeight * 0.1; // 26cm front sides -> 36cm back tail
        const y = topY - vFrac * panelLength;

        // Subtle natural fabric pleat ripple at rest
        const pleat = Math.sin(uFrac * Math.PI * 6) * 0.0045 * vFrac;
        const x = Math.cos(theta) * (rx + pleat);
        const z = Math.sin(theta) * (rz + pleat) + 0.004;

        this.restPos[idx * 3] = x;
        this.restPos[idx * 3 + 1] = y;
        this.restPos[idx * 3 + 2] = z;

        this.pos[idx * 3] = x;
        this.pos[idx * 3 + 1] = y;
        this.pos[idx * 3 + 2] = z;

        if (r === 0) {
          this.pinned[idx] = 1;
        }

        uvs[idx * 2] = uFrac * 1.4;
        uvs[idx * 2 + 1] = 1.0 - vFrac * 0.55;
      }
    }

    // Build outward-facing triangle mesh (row increases downward, theta increases CCW)
    for (let r = 0; r < this.rows - 1; r++) {
      for (let c = 0; c < this.cols - 1; c++) {
        const a = r * this.cols + c;
        const b = r * this.cols + c + 1;
        const d = (r + 1) * this.cols + c;
        const e = (r + 1) * this.cols + c + 1;
        indices.push(a, b, d);
        indices.push(b, e, d);
      }
    }

    // Build structural, shear, and bending Hooke's-law spring network
    const addSpring = (a: number, b: number, stiffness: number, damping: number) => {
      const dx = this.restPos[b * 3] - this.restPos[a * 3];
      const dy = this.restPos[b * 3 + 1] - this.restPos[a * 3 + 1];
      const dz = this.restPos[b * 3 + 2] - this.restPos[a * 3 + 2];
      const restLength = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (restLength > 1e-5) {
        this.springs.push({ a, b, restLength, stiffness, damping });
      }
    };

    const { structuralStiffness, shearStiffness, bendStiffness, springDamping } = this.config;

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        // Structural springs (horizontal & vertical)
        if (c + 1 < this.cols) {
          addSpring(idx, idx + 1, structuralStiffness, springDamping);
        }
        if (r + 1 < this.rows) {
          addSpring(idx, idx + this.cols, structuralStiffness, springDamping);
        }
        // Shear springs (diagonals)
        if (c + 1 < this.cols && r + 1 < this.rows) {
          addSpring(idx, idx + this.cols + 1, shearStiffness, springDamping * 0.85);
          addSpring(idx + 1, idx + this.cols, shearStiffness, springDamping * 0.85);
        }
        // Bending springs (2-hop flexural resistance)
        if (c + 2 < this.cols) {
          addSpring(idx, idx + 2, bendStiffness, springDamping * 0.6);
        }
        if (r + 2 < this.rows) {
          addSpring(idx, idx + this.cols * 2, bendStiffness, springDamping * 0.6);
        }
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex(indices);
    this.geometry.computeVertexNormals();
    this.geometry.computeTangents();

    const matClone = sourceJacketMat.clone();
    matClone.side = THREE.DoubleSide;
    this.clothMaterial = matClone;

    this.mesh = new THREE.Mesh(this.geometry, this.clothMaterial);
    this.mesh.name = 'AdventureJacketClothMesh';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  /**
   * Resets cloth particles back to their natural hanging rest drape with zero velocity.
   */
  public reset(): void {
    this.pos.set(this.restPos);
    this.vel.fill(0);
    this.force.fill(0);
    this.posAttr.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  /**
   * Steps the spring-mass cloth simulation in Hips-local space using world gravity,
   * oncoming running airflow, lateral lane-carving inertia, jump/fall vertical drag,
   * turbulent flutter, Hooke's-law spring forces, strain limiting, and pelvis collision.
   */
  public update(
    dt: number,
    hipsBone: THREE.Object3D,
    forwardSpeed: number,
    lateralVelocity: number,
    verticalVelocity: number,
    isRunning: boolean,
    isSliding: boolean
  ): void {
    const clampedDt = Math.min(dt, 0.033);
    if (clampedDt <= 0.0001) return;
    this.time += clampedDt;

    hipsBone.getWorldQuaternion(_worldQuat);
    hipsBone.getWorldPosition(_worldPos);
    _invQuat.copy(_worldQuat).invert();

    // Transform world gravity into Hips-local coordinates
    _localGravity.set(0, -this.config.gravity, 0).applyQuaternion(_invQuat);

    // Transform world up axis into Hips-local coordinates for floor guard
    _localUp.copy(_worldUp).applyQuaternion(_invQuat);

    // Relative oncoming airflow in world space:
    // Running along -Z creates strong +Z tail wind; lane switches push fabric opposite vx;
    // falling/jumping pushes cloth upward/downward relative to vertical velocity.
    const airSpeed = Math.max(0, forwardSpeed);
    const ambientBreezeX = Math.sin(this.time * 1.45) * 0.55;
    const ambientBreezeZ = 0.65 + Math.cos(this.time * 1.1) * 0.4;

    const windDragX = -lateralVelocity * 1.45 + ambientBreezeX;
    const windDragY = THREE.MathUtils.clamp(-verticalVelocity * 0.72, -10, 12);
    const windDragZ =
      airSpeed * (isSliding ? 0.52 : 0.78) +
      ambientBreezeZ +
      (isSliding ? 2.5 : 0);

    _worldWind.set(windDragX, windDragY, windDragZ);
    _localWind.copy(_worldWind).applyQuaternion(_invQuat);

    const substeps = this.config.substeps;
    const subDt = clampedDt / substeps;
    const invMass = 1.0 / this.config.mass;
    const mass = this.config.mass;
    const dragK = this.config.airDrag * mass;
    const strideFreq = 7.4 + airSpeed * 0.36;
    const flutterAmp = (0.85 + Math.min(airSpeed, 42) * 0.24) * mass;
    const stridePushAmp = isRunning ? (1.6 + Math.min(airSpeed, 36) * 0.09) * mass : 0;

    for (let step = 0; step < substeps; step++) {
      this.force.fill(0);

      // 1. External forces per particle: Gravity + Aerodynamic Wind + Turbulent Flutter + Stride Kick
      for (let r = 1; r < this.rows; r++) {
        const vFrac = r / (this.rows - 1);
        const aeroWeight = 0.35 + vFrac * 0.95;

        for (let c = 0; c < this.cols; c++) {
          const i = r * this.cols + c;
          const i3 = i * 3;
          const px = this.pos[i3];
          const pz = this.pos[i3 + 2];

          // Gravity
          let fx = _localGravity.x * mass;
          let fy = _localGravity.y * mass;
          let fz = _localGravity.z * mass;

          // Aerodynamic relative airflow + velocity damping drag
          fx += (_localWind.x * aeroWeight - this.vel[i3]) * dragK;
          fy += (_localWind.y * aeroWeight - this.vel[i3 + 1]) * dragK;
          fz += (_localWind.z * aeroWeight - this.vel[i3 + 2]) * dragK;

          // Multi-frequency traveling wind flutter wave across the coat hem
          const wavePhase = this.time * (5.2 + airSpeed * 0.38) - r * 0.85 + c * 0.52;
          const wave = Math.sin(wavePhase) + 0.45 * Math.cos(wavePhase * 1.73 + c);
          fx += wave * flutterAmp * 0.55 * vFrac;
          fz += Math.abs(wave) * flutterAmp * 0.65 * vFrac;

          // Running leg-stride impulse billows left/right hem panels alternately outward
          if (stridePushAmp > 0 && r >= 2) {
            const sideSign = px < 0 ? -1 : 1;
            const legPhase = Math.sin(this.time * strideFreq + (sideSign < 0 ? 0 : Math.PI));
            const legKick = Math.max(0, legPhase) * stridePushAmp * vFrac;
            fx += sideSign * legKick * 0.48;
            fz += (pz >= 0 ? 1 : 0.4) * legKick * 0.82;
          }

          this.force[i3] = fx;
          this.force[i3 + 1] = fy;
          this.force[i3 + 2] = fz;
        }
      }

      // 2. Hooke's-Law Spring + Relative-Velocity Damper Forces across Structural, Shear & Bend springs
      for (let s = 0; s < this.springs.length; s++) {
        const sp = this.springs[s];
        const a3 = sp.a * 3;
        const b3 = sp.b * 3;

        const dx = this.pos[b3] - this.pos[a3];
        const dy = this.pos[b3 + 1] - this.pos[a3 + 1];
        const dz = this.pos[b3 + 2] - this.pos[a3 + 2];
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < 1e-6) continue;

        const invDist = 1.0 / dist;
        const nx = dx * invDist;
        const ny = dy * invDist;
        const nz = dz * invDist;

        // Hooke's Law: F_spring = k * (dist - restLength)
        const stretch = dist - sp.restLength;
        const springMag = sp.stiffness * stretch;

        // Relative velocity projected onto spring axis for stable damping
        const rvx = this.vel[b3] - this.vel[a3];
        const rvy = this.vel[b3 + 1] - this.vel[a3 + 1];
        const rvz = this.vel[b3 + 2] - this.vel[a3 + 2];
        const dampMag = sp.damping * (rvx * nx + rvy * ny + rvz * nz);

        const totalMag = springMag + dampMag;
        const sfx = totalMag * nx;
        const sfy = totalMag * ny;
        const sfz = totalMag * nz;

        if (!this.pinned[sp.a]) {
          this.force[a3] += sfx;
          this.force[a3 + 1] += sfy;
          this.force[a3 + 2] += sfz;
        }
        if (!this.pinned[sp.b]) {
          this.force[b3] -= sfx;
          this.force[b3 + 1] -= sfy;
          this.force[b3 + 2] -= sfz;
        }
      }

      // 3. Semi-Implicit Euler Integration + Velocity Clamp
      for (let i = 0; i < this.count; i++) {
        if (this.pinned[i]) continue;
        const i3 = i * 3;

        let vx = this.vel[i3] + this.force[i3] * invMass * subDt;
        let vy = this.vel[i3 + 1] + this.force[i3 + 1] * invMass * subDt;
        let vz = this.vel[i3 + 2] + this.force[i3 + 2] * invMass * subDt;

        // Clamp runaway speeds for guaranteed numerical stability
        const speedSq = vx * vx + vy * vy + vz * vz;
        if (speedSq > 64.0) {
          const scale = 8.0 / Math.sqrt(speedSq);
          vx *= scale;
          vy *= scale;
          vz *= scale;
        }

        this.vel[i3] = vx;
        this.vel[i3 + 1] = vy;
        this.vel[i3 + 2] = vz;

        this.pos[i3] += vx * subDt;
        this.pos[i3 + 1] += vy * subDt;
        this.pos[i3 + 2] += vz * subDt;
      }

      // 4. Lightweight Structural Strain Limiting (prevents rubbery over-stretching on high-G flips)
      for (let s = 0; s < this.springs.length; s++) {
        const sp = this.springs[s];
        if (sp.stiffness < this.config.structuralStiffness * 0.9) continue;
        const a3 = sp.a * 3;
        const b3 = sp.b * 3;

        const dx = this.pos[b3] - this.pos[a3];
        const dy = this.pos[b3 + 1] - this.pos[a3 + 1];
        const dz = this.pos[b3 + 2] - this.pos[a3 + 2];
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const maxLen = sp.restLength * 1.09;
        if (dist > maxLen && dist > 1e-6) {
          const diff = (dist - maxLen) / dist;
          const pinA = this.pinned[sp.a] === 1;
          const pinB = this.pinned[sp.b] === 1;
          if (pinA && !pinB) {
            this.pos[b3] -= dx * diff;
            this.pos[b3 + 1] -= dy * diff;
            this.pos[b3 + 2] -= dz * diff;
          } else if (!pinA && pinB) {
            this.pos[a3] += dx * diff;
            this.pos[a3 + 1] += dy * diff;
            this.pos[a3 + 2] += dz * diff;
          } else if (!pinA && !pinB) {
            const half = diff * 0.5;
            this.pos[a3] += dx * half;
            this.pos[a3 + 1] += dy * half;
            this.pos[a3 + 2] += dz * half;
            this.pos[b3] -= dx * half;
            this.pos[b3 + 1] -= dy * half;
            this.pos[b3 + 2] -= dz * half;
          }
        }
      }

      // 5. Pelvis / Upper-Thigh Elliptical Capsule Collision + Floor Clearance
      const minLocalFloorY = 0.05 - _worldPos.y;
      for (let i = 0; i < this.count; i++) {
        if (this.pinned[i]) continue;
        const i3 = i * 3;
        const px = this.pos[i3];
        const py = this.pos[i3 + 1];
        const pz = this.pos[i3 + 2];

        // Elliptical body collider wrapping hips & upper thighs (rx=0.175, rz=0.138)
        if (py < 0.02 && py > -0.44) {
          const ex = px / 0.178;
          const ez = (pz - 0.008) / 0.14;
          const rSq = ex * ex + ez * ez;
          if (rSq < 1.0 && rSq > 1e-6) {
            const invR = 1.0 / Math.sqrt(rSq);
            this.pos[i3] = ex * invR * 0.178;
            this.pos[i3 + 2] = 0.008 + ez * invR * 0.14;
          }
        }

        // Prevent coat hem from clipping underground during low baseball slide
        const heightAlongUp = px * _localUp.x + py * _localUp.y + pz * _localUp.z;
        if (heightAlongUp < minLocalFloorY) {
          const push = minLocalFloorY - heightAlongUp;
          this.pos[i3] += _localUp.x * push;
          this.pos[i3 + 1] += _localUp.y * push;
          this.pos[i3 + 2] += _localUp.z * push;
        }
      }
    }

    // Upload deformed vertex positions and recompute smooth dynamic surface normals
    this.posAttr.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  public dispose(): void {
    this.geometry.dispose();
    this.clothMaterial.dispose();
  }
}
