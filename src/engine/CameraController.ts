import * as THREE from 'three';

/**
 * Smooth exponential-damping third-person chase camera with cinematic menu showcase,
 * speed-driven dynamic FOV, lateral turn banking, impact camera shake, and ceiling clearance.
 */
export class CameraController {
  public readonly camera: THREE.PerspectiveCamera;
  private sensitivity = 1.0;
  private menuAngle = 0;
  private shakeIntensity = 0;
  private currentTilt = 0;
  private introBlend = 0;

  private readonly _targetPos = new THREE.Vector3();
  private readonly _lookAtPos = new THREE.Vector3();
  private readonly _currentLookAt = new THREE.Vector3(0, 1.3, 0);

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.2, 220);
    this.camera.position.set(2.4, 2.3, 4.4);
    this.camera.lookAt(0, 1.2, 0);
  }

  public setSensitivity(value: number): void {
    this.sensitivity = THREE.MathUtils.clamp(value, 0.5, 1.8);
  }

  public setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public triggerShake(amount: number): void {
    this.shakeIntensity = Math.min(0.65, Math.max(this.shakeIntensity, amount));
  }

  public startRunIntro(): void {
    this.introBlend = 0;
  }

  public updateMenu(dt: number, playerPos: THREE.Vector3): void {
    this.menuAngle += dt * 0.24;
    const radius = 4.6;
    const camX = Math.sin(this.menuAngle) * 1.65;
    const camZ = playerPos.z + radius + Math.cos(this.menuAngle * 0.8) * 0.45;
    const camY = 2.05 + Math.sin(this.menuAngle * 1.1) * 0.16;

    this._targetPos.set(camX, camY, camZ);
    const k = 1 - Math.exp(-4.5 * dt);
    this.camera.position.lerp(this._targetPos, k);

    this._lookAtPos.set(playerPos.x, playerPos.y + 1.22, playerPos.z - 0.5);
    this._currentLookAt.lerp(this._lookAtPos, k);
    this.camera.lookAt(this._currentLookAt);

    if (Math.abs(this.camera.fov - 50) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50, 4, dt);
      this.camera.updateProjectionMatrix();
    }
    this.currentTilt = THREE.MathUtils.damp(this.currentTilt, 0, 6, dt);
    this.camera.rotation.z += this.currentTilt;
  }

  public updateChase(
    dt: number,
    playerPos: THREE.Vector3,
    lateralVel: number,
    speed: number,
    isSpeedBoost: boolean,
    inTunnel: boolean,
    isDead: boolean
  ): void {
    this.introBlend = Math.min(1, this.introBlend + dt * 1.6);

    const followX = playerPos.x * (0.68 + 0.12 * this.sensitivity);
    const baseHeight = inTunnel ? 3.25 : 4.25;
    const followY = Math.max(1.8, playerPos.y * 0.48 + baseHeight);
    const followDist = isSpeedBoost ? 8.3 : 7.3;

    this._targetPos.set(followX, followY, playerPos.z + followDist);

    const posLambda = isDead ? 3.5 : 7.5 * this.sensitivity;
    const dampPos = 1 - Math.exp(-posLambda * dt);
    this.camera.position.lerp(this._targetPos, dampPos);

    // Impact shake decay
    if (this.shakeIntensity > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity * 0.9;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.7;
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 10, dt);
    } else {
      this.shakeIntensity = 0;
    }

    // Look ahead of the player
    this._lookAtPos.set(
      playerPos.x * 0.55,
      Math.max(0.8, playerPos.y * 0.45 + 1.55),
      playerPos.z - 10.5
    );
    const dampLook = 1 - Math.exp(-10 * dt);
    this._currentLookAt.lerp(this._lookAtPos, dampLook);
    this.camera.lookAt(this._currentLookAt);

    // Subtle lateral banking during lane transitions
    const targetTilt = THREE.MathUtils.clamp(-lateralVel * 0.0065 * this.sensitivity, -0.075, 0.075);
    this.currentTilt = THREE.MathUtils.damp(this.currentTilt, targetTilt, 9, dt);
    this.camera.rotation.z += this.currentTilt;

    // Dynamic FOV scaling with speed
    const targetFov = THREE.MathUtils.clamp(58 + (speed - 18) * 0.52 + (isSpeedBoost ? 10 : 0), 56, 78);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
      this.camera.updateProjectionMatrix();
    }
  }
}
