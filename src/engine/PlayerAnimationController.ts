import * as THREE from 'three';
import { buildHumanAnimationClips, HumanClipName } from './HumanAnimationClips';
import { JacketClothSim } from './JacketClothSim';

export interface HumanAnatomyGroups {
  head: THREE.Group;
  torso: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
}

export interface SkinShaderUniforms {
  uSunDir: { value: THREE.Vector3 };
  uSunTint: { value: THREE.Color };
  uSubsurfaceColor: { value: THREE.Color };
  uSubsurfaceStrength: { value: number };
}

export interface PlayerRig {
  root: THREE.Group;
  modelPivot?: THREE.Group;
  isGltfHuman?: boolean;
  headMesh?: THREE.SkinnedMesh;
  skeleton: THREE.Skeleton;
  bones: Record<string, THREE.Bone>;
  anatomyGroups: HumanAnatomyGroups;
  skinUniforms: SkinShaderUniforms;
  hips: THREE.Bone;
  chest: THREE.Bone;
  head: THREE.Bone;
  backpack?: THREE.Group;
  jacketCloth?: JacketClothSim;
  headgearTail?: THREE.Group;
  gliderWings: THREE.Group;
  shieldDome: THREE.Mesh;
  magnetRing: THREE.Mesh;
  speedAura: THREE.Mesh;
  contactShadow: THREE.Mesh;
}

export type PlayerAnimMode =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'double_jump'
  | 'crouch'
  | 'slide'
  | 'glide'
  | 'fall'
  | 'stumble';

export type DeathFallDirection =
  | 'forward_trip'
  | 'backward_knock'
  | 'side_left'
  | 'side_right'
  | 'void_fall';

interface BoneRestFrame {
  parentRootQuatInv: THREE.Quaternion;
  boneRootQuat: THREE.Quaternion;
}

const _bankEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _bankQuat = new THREE.Quaternion();
const _deltaEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _deltaQuat = new THREE.Quaternion();
const _twistQuat = new THREE.Quaternion();
const _twistAxisY = new THREE.Vector3(0, 1, 0);
const _targetLocalQuat = new THREE.Quaternion();
const _rootInvQuat = new THREE.Quaternion();
const _tmpWorldQuat = new THREE.Quaternion();

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x) * (1 - x);
}

function easeInQuad(t: number): number {
  const x = clamp01(t);
  return x * x;
}

function easeInOutQuad(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function sampleSegment(
  t: number,
  t0: number,
  t1: number,
  v0: number,
  v1: number,
  curve: 'linear' | 'out' | 'in' | 'inout' = 'inout'
): number {
  if (t <= t0) return v0;
  if (t >= t1) return v1;
  const u = (t - t0) / Math.max(0.0001, t1 - t0);
  const w =
    curve === 'out'
      ? easeOutCubic(u)
      : curve === 'in'
        ? easeInQuad(u)
        : curve === 'inout'
          ? easeInOutQuad(u)
          : u;
  return v0 + (v1 - v0) * w;
}

/**
 * Skeletal THREE.AnimationMixer controller for the rigged humanoid explorer.
 * - Drives the 67-bone sculpted GLB human with motion-captured Idle, Walking, Running,
 *   Sprinting, Jumping, Falling, Crouching, and Sliding clips (or procedural fallback clips).
 * - Scales Walking/Running/Sprinting cadence smoothly with forward velocity.
 * - Applies additive lateral turning/banking lean cleanly on modelPivot (for GLB) or Hips
 *   (for fallback) so contact shadow and power-up auras stay level on the track.
 * - Smoothly transitions into a multi-phase articulated directional fall on obstacle collision.
 * - Syncs footstep audio events to exact stance-phase crossings of the gait cycle.
 */
export class PlayerAnimationController {
  private mixer: THREE.AnimationMixer | null = null;
  private boundRoot: THREE.Object3D | null = null;
  private actions: Partial<Record<HumanClipName, THREE.AnimationAction>> = {};
  private activeClip: HumanClipName | null = null;
  private readonly sharedClips: Record<HumanClipName, THREE.AnimationClip>;
  private restFrames: Record<string, BoneRestFrame> = {};
  private restHipsPos = new THREE.Vector3(0, 1.0, 0);

  private elapsed = 0;
  private landingTimer = 0;
  private stumbleTimer = 0;
  private slideBlend = 0;
  private slideElapsed = 0;
  private wasSliding = false;
  private isDeadAnim = false;
  private deathElapsed = 0;
  private deathFallDir: DeathFallDirection = 'backward_knock';
  private deathBias = 1;
  private smoothedBank = 0;
  private smoothedTurnYaw = 0;
  private smoothedPitch = 0;
  private smoothedPivotY = 0;
  private lastStepHalf = -1;
  private backpackBaseY = -0.02;

  public onFootstep: (() => void) | null = null;

  constructor() {
    this.sharedClips = buildHumanAnimationClips();
  }

  /**
   * Binds (or re-binds) the AnimationMixer to the active PlayerRig.
   * Accepts a named motion-capture clip dictionary (from HumanGltfLoader) or raw clip array.
   */
  public bindRig(
    rig: PlayerRig,
    externalClips?: Partial<Record<HumanClipName, THREE.AnimationClip>> | THREE.AnimationClip[]
  ): void {
    this.disposeMixer();

    this.boundRoot = rig.root;
    this.backpackBaseY = rig.backpack ? rig.backpack.position.y : -0.02;
    this.mixer = new THREE.AnimationMixer(rig.modelPivot ?? rig.root);
    this.actions = {};
    this.activeClip = null;
    this.landingTimer = 0;
    this.stumbleTimer = 0;
    this.slideBlend = 0;
    this.slideElapsed = 0;
    this.wasSliding = false;
    this.isDeadAnim = false;
    this.deathElapsed = 0;
    this.smoothedBank = 0;
    this.smoothedTurnYaw = 0;
    this.smoothedPitch = 0;
    this.smoothedPivotY = 0;
    this.lastStepHalf = -1;

    if (rig.modelPivot) {
      rig.modelPivot.rotation.order = 'YXZ';
    }

    const resolveClip = (targetName: HumanClipName): THREE.AnimationClip => {
      if (externalClips) {
        if (Array.isArray(externalClips)) {
          const lower = targetName.toLowerCase();
          const match = externalClips.find((c) => c.name.toLowerCase().includes(lower));
          if (match) return match;
        } else {
          const mapped = externalClips[targetName];
          if (mapped) return mapped;
        }
      }
      return this.sharedClips[targetName];
    };

    const oneShotClips: Set<HumanClipName> = new Set(
      rig.isGltfHuman
        ? ['Jumping', 'DoubleJump', 'Landing']
        : ['Jumping', 'DoubleJump', 'Landing', 'Sliding', 'Collision']
    );

    (Object.keys(this.sharedClips) as HumanClipName[]).forEach((name) => {
      const clip = resolveClip(name);
      const action = this.mixer!.clipAction(clip);
      if (oneShotClips.has(name)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      this.actions[name] = action;
    });

    this.playClip('Idle', 0);
    this.captureRestPose(rig);
  }

  private captureRestPose(rig: PlayerRig): void {
    this.restFrames = {};
    if (!this.mixer) return;

    const prevPivotRot = rig.modelPivot ? rig.modelPivot.rotation.clone() : null;
    const prevPivotPos = rig.modelPivot ? rig.modelPivot.position.clone() : null;
    if (rig.modelPivot) {
      rig.modelPivot.rotation.set(0, Math.PI, 0, 'YXZ');
      rig.modelPivot.position.set(0, 0, 0);
    }

    this.mixer.update(0.016);
    rig.root.updateMatrixWorld(true);
    this.restHipsPos.copy(rig.hips.position);

    rig.root.getWorldQuaternion(_rootInvQuat);
    _rootInvQuat.invert();

    for (const [name, bone] of Object.entries(rig.bones)) {
      if (!bone || !bone.parent) continue;
      bone.parent.getWorldQuaternion(_tmpWorldQuat);
      const parentRootQuatInv = _rootInvQuat.clone().multiply(_tmpWorldQuat).invert();

      bone.getWorldQuaternion(_tmpWorldQuat);
      const boneRootQuat = _rootInvQuat.clone().multiply(_tmpWorldQuat);

      this.restFrames[name] = { parentRootQuatInv, boneRootQuat };
    }

    if (rig.modelPivot && prevPivotRot && prevPivotPos) {
      rig.modelPivot.rotation.copy(prevPivotRot);
      rig.modelPivot.position.copy(prevPivotPos);
    }
  }

  public resetState(): void {
    this.landingTimer = 0;
    this.stumbleTimer = 0;
    this.slideBlend = 0;
    this.slideElapsed = 0;
    this.wasSliding = false;
    this.isDeadAnim = false;
    this.deathElapsed = 0;
    this.smoothedBank = 0;
    this.smoothedTurnYaw = 0;
    this.smoothedPitch = 0;
    this.smoothedPivotY = 0;
    this.lastStepHalf = -1;
    if (this.mixer) {
      this.mixer.timeScale = 1;
    }
    this.playClip('Running', 0.08);
  }

  public triggerLandSquash(): void {
    this.landingTimer = 0.2;
  }

  public triggerSlide(): void {
    this.slideElapsed = 0;
    this.wasSliding = true;
  }

  public triggerStumble(): void {
    this.triggerDeath('backward_knock', 1);
  }

  public triggerDeath(fallDir: DeathFallDirection, lateralBias = 1): void {
    this.isDeadAnim = true;
    this.deathElapsed = 0;
    this.deathFallDir = fallDir;
    this.deathBias = lateralBias >= 0 ? 1 : -1;
    this.stumbleTimer = fallDir === 'void_fall' ? 0.65 : 1.55;
    this.lastStepHalf = -1;
  }

  private playClip(name: HumanClipName, fadeDuration = 0.14): void {
    if (!this.mixer) return;
    const nextAction = this.actions[name];
    if (!nextAction) return;

    if (this.activeClip === name) {
      return;
    }

    const prevAction = this.activeClip ? this.actions[this.activeClip] : undefined;
    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveWeight(1);
    nextAction.play();

    if (prevAction && prevAction !== nextAction && fadeDuration > 0) {
      prevAction.crossFadeTo(nextAction, fadeDuration, false);
    } else if (prevAction && prevAction !== nextAction) {
      prevAction.stop();
    }

    this.activeClip = name;
  }

  private applyRootSpaceJoint(
    rig: PlayerRig,
    boneNames: string[],
    pitchX: number,
    yawY: number,
    rollZ: number,
    blendWeight: number,
    preTwistY = 0
  ): void {
    for (const name of boneNames) {
      const bone = rig.bones[name];
      const rest = this.restFrames[name];
      if (!bone || !rest) continue;
      _deltaEuler.set(pitchX, yawY, rollZ, 'YXZ');
      _deltaQuat.setFromEuler(_deltaEuler);
      if (preTwistY !== 0) {
        _twistQuat.setFromAxisAngle(_twistAxisY, preTwistY);
        _deltaQuat.multiply(_twistQuat);
      }
      _targetLocalQuat
        .copy(rest.parentRootQuatInv)
        .multiply(_deltaQuat)
        .multiply(rest.boneRootQuat);
      bone.quaternion.slerp(_targetLocalQuat, blendWeight);
      return;
    }
  }

  private updateSlideOverlay(
    rig: PlayerRig,
    mode: PlayerAnimMode,
    safeDt: number,
    speed: number,
    heightAboveGround: number
  ): void {
    if (mode === 'slide') {
      if (!this.wasSliding) {
        this.slideElapsed = 0;
        this.wasSliding = true;
      }
      this.slideElapsed += safeDt;
      const enterDamp = 1 - Math.exp(-19 * safeDt);
      this.slideBlend = THREE.MathUtils.lerp(this.slideBlend, 1, enterDamp);
    } else {
      this.wasSliding = false;
      const exitRate = mode === 'jump' || mode === 'double_jump' ? 28 : 15;
      this.slideBlend = THREE.MathUtils.lerp(this.slideBlend, 0, 1 - Math.exp(-exitRate * safeDt));
      if (this.slideBlend < 0.004) {
        this.slideBlend = 0;
        return;
      }
    }

    const w = clamp01(this.slideBlend);
    // Natural stand-up recovery starts cleanly at t = 0.56s of the 0.72s slide duration
    const rawPrep = easeInOutQuad((this.slideElapsed - 0.56) / 0.16);
    const standPrep = mode === 'slide' ? rawPrep : Math.max(0.75, rawPrep);
    const airFactor = clamp01((heightAboveGround - 0.12) / 0.7);
    const vib = Math.sin(this.elapsed * (16 + speed * 0.35)) * 0.025 * (1 - standPrep);

    const hipsY = THREE.MathUtils.lerp(0.32, 0.74, standPrep);
    const hipsZ = THREE.MathUtils.lerp(0.04, 0.01, standPrep);
    const hipsPitch = THREE.MathUtils.lerp(0.88, 0.24, standPrep);
    const hipsYaw = THREE.MathUtils.lerp(-0.24, -0.05, standPrep);
    const hipsRoll = THREE.MathUtils.lerp(0.06, 0.0, standPrep);

    rig.hips.position.y = THREE.MathUtils.lerp(rig.hips.position.y, hipsY, w);
    rig.hips.position.z = THREE.MathUtils.lerp(rig.hips.position.z, hipsZ, w);

    this.applyRootSpaceJoint(rig, ['Hips'], hipsPitch, hipsYaw, hipsRoll, w);
    this.applyRootSpaceJoint(rig, ['Spine'], THREE.MathUtils.lerp(-0.06, -0.08, standPrep), 0.06 * (1 - standPrep), 0, w);
    this.applyRootSpaceJoint(rig, ['Spine1'], THREE.MathUtils.lerp(-0.08, -0.06, standPrep), 0.06 * (1 - standPrep), 0, w);
    this.applyRootSpaceJoint(rig, ['Spine2', 'Chest'], THREE.MathUtils.lerp(-0.1, -0.05, standPrep), 0.08 * (1 - standPrep), 0, w);

    // Keep head & gaze locked forward down the running track while torso leans back
    this.applyRootSpaceJoint(rig, ['Neck'], THREE.MathUtils.lerp(-0.22, -0.06, standPrep), 0.04 * (1 - standPrep), 0, w);
    this.applyRootSpaceJoint(rig, ['Head'], THREE.MathUtils.lerp(-0.34, -0.08, standPrep), 0.04 * (1 - standPrep), 0, w);

    // Lead left leg shoots straight ahead low above ground (tucks slightly during air dive before touchdown)
    const leadThighP = THREE.MathUtils.lerp(0.7 - airFactor * 0.22, 0.22, standPrep);
    const leadKneeP = THREE.MathUtils.lerp(-0.18 - airFactor * 0.35, -0.42, standPrep);
    this.applyRootSpaceJoint(rig, ['LeftUpLeg', 'LeftUpperLeg'], leadThighP, 0, -0.08, w);
    this.applyRootSpaceJoint(rig, ['LeftLeg', 'LeftLowerLeg'], leadKneeP + vib * 0.5, 0, 0, w);
    this.applyRootSpaceJoint(rig, ['LeftFoot'], THREE.MathUtils.lerp(0.25, 0.05, standPrep), 0, 0, w);

    // Trailing right leg folds cleanly into an athletic figure-4 parkour tuck
    const trailThighP = THREE.MathUtils.lerp(0.68, 0.28, standPrep);
    const trailTwist = THREE.MathUtils.lerp(-1.52, -0.35, standPrep);
    const trailKneeP = THREE.MathUtils.lerp(-1.42, -0.68, standPrep);
    this.applyRootSpaceJoint(
      rig,
      ['RightUpLeg', 'RightUpperLeg'],
      trailThighP,
      0.42 * (1 - standPrep),
      0.45 * (1 - standPrep),
      w,
      trailTwist
    );
    this.applyRootSpaceJoint(rig, ['RightLeg', 'RightLowerLeg'], trailKneeP, 0, 0, w);
    this.applyRootSpaceJoint(rig, ['RightFoot'], -0.18 * (1 - standPrep), 0, 0, w);

    // Lead left arm counterbalances forward-out, trailing right arm stabilizes low & back
    this.applyRootSpaceJoint(rig, ['LeftArm', 'LeftUpperArm'], THREE.MathUtils.lerp(0.34, 0.12, standPrep), 0, THREE.MathUtils.lerp(-0.58, -0.18, standPrep), w);
    this.applyRootSpaceJoint(rig, ['LeftForeArm', 'LeftLowerArm'], THREE.MathUtils.lerp(0.85, 0.55, standPrep), 0, 0, w);
    this.applyRootSpaceJoint(rig, ['RightArm', 'RightUpperArm'], THREE.MathUtils.lerp(-0.82 + vib, -0.15, standPrep), -0.18 * (1 - standPrep), THREE.MathUtils.lerp(0.55, 0.18, standPrep), w);
    this.applyRootSpaceJoint(rig, ['RightForeArm', 'RightLowerArm'], THREE.MathUtils.lerp(0.22, 0.45, standPrep), 0, 0, w);
  }

  private updateArticulatedDeath(rig: PlayerRig, safeDt: number): void {
    this.deathElapsed += safeDt;
    const t = this.deathElapsed;
    const dir = this.deathFallDir;
    const bias = this.deathBias;

    // Immediately damp running/current mixer clip to a halt over 0.10s so there is zero jump-pop
    if (this.mixer) {
      this.mixer.timeScale = Math.max(0, 1 - t * 10);
      this.mixer.update(safeDt);
    }

    // Smooth transition weight from the exact pre-impact stride frame into the articulated fall solver
    const blendW = clamp01(easeInOutQuad(t / 0.14));

    if (dir === 'void_fall') {
      // Active panicked flailing while plummeting into a chasm
      const pitch = sampleSegment(t, 0, 0.55, 0.15, 0.92, 'out');
      const roll = Math.sin(t * 7.5) * 0.22;
      const yaw = Math.sin(t * 4.2) * 0.18;
      const flailA = Math.sin(t * 16) * 0.65;
      const flailB = Math.cos(t * 16) * 0.65;

      if (rig.isGltfHuman && rig.modelPivot) {
        rig.modelPivot.rotation.set(pitch, Math.PI + yaw, roll, 'YXZ');
        rig.modelPivot.position.y = 0;
      } else {
        this.applyRootSpaceJoint(rig, ['Hips'], -pitch, yaw, -roll, blendW);
      }

      this.applyRootSpaceJoint(rig, ['Spine', 'Spine1'], -0.15, 0, 0, blendW);
      this.applyRootSpaceJoint(rig, ['Spine2', 'Chest'], -0.18, 0, 0, blendW);
      this.applyRootSpaceJoint(rig, ['Head'], 0.25, Math.sin(t * 9) * 0.3, 0, blendW);

      this.applyRootSpaceJoint(rig, ['LeftArm', 'LeftUpperArm'], 1.45 + flailA, 0.15, -0.75, blendW);
      this.applyRootSpaceJoint(rig, ['RightArm', 'RightUpperArm'], 1.45 - flailA, -0.15, 0.75, blendW);
      this.applyRootSpaceJoint(rig, ['LeftForeArm', 'LeftLowerArm'], 0.65, 0, 0, blendW);
      this.applyRootSpaceJoint(rig, ['RightForeArm', 'RightLowerArm'], 0.65, 0, 0, blendW);

      this.applyRootSpaceJoint(rig, ['LeftUpLeg', 'LeftUpperLeg'], 0.35 + flailB * 0.6, 0, -0.16, blendW);
      this.applyRootSpaceJoint(rig, ['RightUpLeg', 'RightUpperLeg'], 0.35 - flailB * 0.6, 0, 0.16, blendW);
      this.applyRootSpaceJoint(rig, ['LeftLeg', 'LeftLowerLeg'], -0.55 - flailB * 0.3, 0, 0, blendW);
      this.applyRootSpaceJoint(rig, ['RightLeg', 'RightLowerLeg'], -0.55 + flailB * 0.3, 0, 0, blendW);
      rig.contactShadow.scale.set(0.25, 0.25, 1);
      return;
    }

    // Whole-body orientation & center-of-mass trajectory for 3 physical crash styles:
    // Phase 1 (0.00 -> 0.32s): Stumble / impact recoil & balance loss
    // Phase 2 (0.32 -> 0.78s): Gravity collapse & protective reach
    // Phase 3 (0.78 -> 1.02s): Stone floor contact + realistic impact bounce
    // Phase 4 (1.02 -> 1.50s+): Sprawled ragdoll rest on the ground
    let bodyPitch = 0; // + = forward face-down (-Z), - = backward onto back (+Z)
    let bodyRoll = 0; // + = right (+X), - = left (-X)
    let bodyYaw = 0;
    let hipsDrop = 0;
    let pivotLift = 0;
    let shadowOffsetZ = 0;
    let shadowOffsetX = 0;

    // Spine, neck, head
    let spinePitch = 0; // - = hunch forward, + = arch backward
    let spineYaw = 0;
    let spineRoll = 0; // + = tilt left, - = tilt right
    let headPitch = 0;
    let headYaw = 0;
    let headRoll = 0;

    // Limbs (root space: +pitchX = swing forward, -rollZ = left outward, +rollZ = right outward)
    let lArmP = 0;
    let lArmR = -0.15;
    let lForeP = 0.35;
    let rArmP = 0;
    let rArmR = 0.15;
    let rForeP = 0.35;

    let lLegP = 0;
    let lLegR = -0.05;
    let lKneeP = -0.1;
    let rLegP = 0;
    let rLegR = 0.05;
    let rKneeP = -0.1;

    if (dir === 'forward_trip') {
      // Tripping forward over a low obstacle -> wild stumble step -> diagonal chest-first sprawl
      if (t < 0.32) {
        bodyPitch = sampleSegment(t, 0, 0.32, 0.12, 0.56, 'out');
        bodyRoll = sampleSegment(t, 0, 0.32, 0, bias * 0.12, 'inout');
        bodyYaw = sampleSegment(t, 0, 0.32, 0, -bias * 0.14, 'inout');
        hipsDrop = sampleSegment(t, 0, 0.32, 0, -0.18, 'out');

        spinePitch = sampleSegment(t, 0, 0.32, -0.08, -0.42, 'out');
        spineYaw = -bias * 0.18 * clamp01(t / 0.32);
        headPitch = sampleSegment(t, 0, 0.32, 0.05, 0.34, 'out'); // Head snaps up in shock

        // Catch step attempt + windmill arms
        lArmP = sampleSegment(t, 0, 0.32, 0.3, 1.05, 'out');
        lArmR = sampleSegment(t, 0, 0.32, -0.2, -0.82, 'out');
        lForeP = 0.72;
        rArmP = sampleSegment(t, 0, 0.32, -0.2, 0.85, 'out');
        rArmR = sampleSegment(t, 0, 0.32, 0.2, 0.78, 'out');
        rForeP = 0.85;

        lLegP = sampleSegment(t, 0, 0.32, 0.2, 0.68, 'out');
        lKneeP = sampleSegment(t, 0, 0.32, -0.2, -0.45, 'out');
        rLegP = sampleSegment(t, 0, 0.32, -0.15, -0.52, 'out');
        rKneeP = sampleSegment(t, 0, 0.32, -0.3, -0.88, 'out');
      } else if (t < 0.78) {
        // Freefall face-down onto stone
        bodyPitch = sampleSegment(t, 0.32, 0.78, 0.56, 1.45, 'in');
        bodyRoll = sampleSegment(t, 0.32, 0.78, bias * 0.12, bias * 0.22, 'inout');
        bodyYaw = sampleSegment(t, 0.32, 0.78, -bias * 0.14, -bias * 0.2, 'inout');
        hipsDrop = sampleSegment(t, 0.32, 0.78, -0.18, -0.08, 'inout');
        pivotLift = sampleSegment(t, 0.45, 0.78, 0, 0.08, 'in');

        spinePitch = sampleSegment(t, 0.32, 0.78, -0.42, -0.08, 'inout');
        spineYaw = -bias * 0.12;
        headPitch = sampleSegment(t, 0.32, 0.78, 0.34, 0.28, 'inout');
        headYaw = sampleSegment(t, 0.45, 0.78, 0, bias * 0.6, 'in');

        // Flare arms outward & slightly back so elbows/hands land flat on stone rather than stabbing downward
        lArmP = sampleSegment(t, 0.32, 0.78, 1.05, 0.35, 'inout');
        lArmR = sampleSegment(t, 0.32, 0.78, -0.82, -1.28, 'inout');
        lForeP = sampleSegment(t, 0.32, 0.78, 0.72, 0.55, 'inout');
        rArmP = sampleSegment(t, 0.32, 0.78, 0.85, 0.12, 'inout');
        rArmR = sampleSegment(t, 0.32, 0.78, 0.78, 1.08, 'inout');
        rForeP = sampleSegment(t, 0.32, 0.78, 0.85, 0.78, 'inout');

        lLegP = sampleSegment(t, 0.32, 0.78, 0.68, -0.04, 'in');
        lKneeP = sampleSegment(t, 0.32, 0.78, -0.45, -0.26, 'inout');
        rLegP = sampleSegment(t, 0.32, 0.78, -0.52, -0.08, 'in');
        rKneeP = sampleSegment(t, 0.32, 0.78, -0.88, -0.42, 'inout');
      } else {
        // Ground impact bounce -> face-down sprawled rest
        const bounce = t < 1.02 ? Math.sin(((t - 0.78) / 0.24) * Math.PI) * 0.055 : 0;
        bodyPitch = 1.45 + (t < 1.0 ? Math.sin(((t - 0.78) / 0.22) * Math.PI) * 0.04 : 0);
        bodyRoll = bias * 0.22;
        bodyYaw = -bias * 0.2;
        hipsDrop = -0.08;
        pivotLift = 0.08 + bounce;

        spinePitch = -0.06;
        spineYaw = -bias * 0.1;
        headPitch = 0.28; // Lifts forehead/nose above stone onto cheek
        headYaw = bias * 0.72;
        headRoll = -bias * 0.18;

        // Asymmetric sprawled arms resting flat at floor height
        lArmP = sampleSegment(t, 0.78, 1.08, 0.35, 0.22, 'out');
        lArmR = sampleSegment(t, 0.78, 1.08, -1.28, -1.36, 'out');
        lForeP = sampleSegment(t, 0.78, 1.08, 0.55, 0.62, 'out');
        rArmP = sampleSegment(t, 0.78, 1.08, 0.12, -0.05, 'out');
        rArmR = sampleSegment(t, 0.78, 1.08, 1.08, 1.18, 'out');
        rForeP = sampleSegment(t, 0.78, 1.08, 0.78, 0.92, 'out');

        lLegP = -0.04;
        lLegR = -0.14;
        lKneeP = sampleSegment(t, 0.78, 1.08, -0.26, -0.14, 'out');
        rLegP = -0.06;
        rLegR = 0.18;
        rKneeP = sampleSegment(t, 0.78, 1.08, -0.42, -0.34, 'out');
      }
      shadowOffsetZ = sampleSegment(t, 0.2, 0.85, 0, -0.75, 'out');
    } else if (dir === 'side_left' || dir === 'side_right') {
      // Sideways glancing smash -> shoulder/hip recoil -> heavy collapse onto left or right side
      const s = dir === 'side_right' ? 1 : -1; // +1 = falls toward +X (right), -1 = toward -X (left)
      if (t < 0.3) {
        bodyRoll = sampleSegment(t, 0, 0.3, s * 0.05, s * 0.48, 'out');
        bodyPitch = sampleSegment(t, 0, 0.3, 0, 0.18, 'out');
        bodyYaw = sampleSegment(t, 0, 0.3, 0, -s * 0.32, 'out');
        hipsDrop = sampleSegment(t, 0, 0.3, 0, -0.16, 'out');

        spineRoll = s * 0.28 * clamp01(t / 0.3); // bends torso sideways away from impact
        spinePitch = -0.15;
        headRoll = -s * 0.25 * clamp01(t / 0.3);
        headYaw = -s * 0.35;

        lArmP = 0.75;
        lArmR = -0.85;
        lForeP = 0.65;
        rArmP = 0.65;
        rArmR = 0.85;
        rForeP = 0.75;

        lLegP = s < 0 ? 0.45 : -0.2;
        lLegR = -0.18;
        lKneeP = -0.55;
        rLegP = s > 0 ? 0.45 : -0.2;
        rLegR = 0.18;
        rKneeP = -0.55;
      } else if (t < 0.78) {
        bodyRoll = sampleSegment(t, 0.3, 0.78, s * 0.48, s * 1.42, 'in');
        bodyPitch = sampleSegment(t, 0.3, 0.78, 0.18, 0.26, 'inout');
        bodyYaw = sampleSegment(t, 0.3, 0.78, -s * 0.32, -s * 0.44, 'inout');
        hipsDrop = sampleSegment(t, 0.3, 0.78, -0.16, -0.09, 'inout');
        pivotLift = sampleSegment(t, 0.45, 0.78, 0, 0.085, 'in');

        spineRoll = sampleSegment(t, 0.3, 0.78, s * 0.28, -s * 0.12, 'inout');
        spinePitch = -0.22;
        headRoll = sampleSegment(t, 0.3, 0.78, -s * 0.25, -s * 0.26, 'inout');
        headPitch = -0.1;
        headYaw = -s * 0.25;

        // Bottom arm reaches forward along track (-Z), top arm guards chest/ribs
        lArmP = s < 0 ? 1.28 : 0.68;
        lArmR = s < 0 ? -0.12 : -0.25;
        lForeP = s < 0 ? 0.45 : 0.92;
        rArmP = s > 0 ? 1.28 : 0.68;
        rArmR = s > 0 ? 0.12 : 0.25;
        rForeP = s > 0 ? 0.45 : 0.92;

        lLegP = s < 0 ? 0.35 : 0.65;
        lLegR = s < 0 ? 0.06 : -0.12;
        lKneeP = s < 0 ? -0.35 : -0.82;
        rLegP = s > 0 ? 0.35 : 0.65;
        rLegR = s > 0 ? -0.06 : 0.12;
        rKneeP = s > 0 ? -0.35 : -0.82;
      } else {
        const bounce = t < 1.02 ? Math.sin(((t - 0.78) / 0.24) * Math.PI) * 0.055 : 0;
        bodyRoll = s * 1.42 + (t < 1.0 ? s * Math.sin(((t - 0.78) / 0.22) * Math.PI) * 0.04 : 0);
        bodyPitch = 0.26;
        bodyYaw = -s * 0.44;
        hipsDrop = -0.09;
        pivotLift = 0.115 + bounce;

        spineRoll = -s * 0.1;
        spinePitch = -0.2;
        headRoll = -s * 0.28; // Holds side of head cleanly on floor
        headPitch = -0.12;
        headYaw = -s * 0.28;

        // Bottom arm reaches forward flat along stone; top arm drapes comfortably across ribs/hip
        lArmP = sampleSegment(t, 0.78, 1.08, s < 0 ? 1.28 : 0.62, s < 0 ? 1.35 : 0.42, 'out');
        lArmR = s < 0 ? 0.78 : 0.18;
        lForeP = s < 0 ? 0.18 : 0.78;
        rArmP = sampleSegment(t, 0.78, 1.08, s > 0 ? 1.28 : 0.62, s > 0 ? 1.35 : 0.42, 'out');
        rArmR = s > 0 ? -0.78 : -0.18;
        rForeP = s > 0 ? 0.18 : 0.78;

        lLegP = s < 0 ? 0.28 : 0.58;
        lLegR = s < 0 ? 0.18 : -0.14;
        lKneeP = s < 0 ? -0.28 : -0.76;
        rLegP = s > 0 ? 0.28 : 0.58;
        rLegR = s > 0 ? -0.18 : 0.14;
        rKneeP = s > 0 ? -0.28 : -0.76;
      }
      shadowOffsetX = sampleSegment(t, 0.2, 0.85, 0, s * 0.72, 'out');
      shadowOffsetZ = sampleSegment(t, 0.2, 0.85, 0, -0.18, 'out');
    } else {
      // 'backward_knock': Heavy frontal smash -> chest snaps back -> backpedal stumble -> crash onto back
      if (t < 0.32) {
        bodyPitch = sampleSegment(t, 0, 0.32, -0.05, -0.44, 'out');
        bodyRoll = sampleSegment(t, 0, 0.32, 0, bias * 0.14, 'inout');
        bodyYaw = sampleSegment(t, 0, 0.32, 0, bias * 0.16, 'inout');
        hipsDrop = sampleSegment(t, 0, 0.32, 0, -0.18, 'out');

        spinePitch = sampleSegment(t, 0, 0.32, 0.08, 0.38, 'out'); // Whiplash arch backward
        headPitch = sampleSegment(t, 0, 0.32, 0.05, 0.42, 'out');
        headYaw = -bias * 0.22 * clamp01(t / 0.32);

        // Arms fly up & outward in surprise
        lArmP = sampleSegment(t, 0, 0.32, 0.2, 1.12, 'out');
        lArmR = sampleSegment(t, 0, 0.32, -0.2, -0.86, 'out');
        lForeP = 0.82;
        rArmP = sampleSegment(t, 0, 0.32, 0.2, 0.96, 'out');
        rArmR = sampleSegment(t, 0, 0.32, 0.2, 0.82, 'out');
        rForeP = 0.72;

        // One foot staggers forward, knee bends
        lLegP = sampleSegment(t, 0, 0.32, 0.15, 0.56, 'out');
        lKneeP = -0.58;
        rLegP = sampleSegment(t, 0, 0.32, -0.15, 0.18, 'out');
        rKneeP = -0.68;
      } else if (t < 0.78) {
        // Collapse backward onto back
        bodyPitch = sampleSegment(t, 0.32, 0.78, -0.44, -1.43, 'in');
        bodyRoll = sampleSegment(t, 0.32, 0.78, bias * 0.14, bias * 0.18, 'inout');
        bodyYaw = sampleSegment(t, 0.32, 0.78, bias * 0.16, bias * 0.2, 'inout');
        hipsDrop = sampleSegment(t, 0.32, 0.78, -0.18, -0.1, 'inout');
        pivotLift = sampleSegment(t, 0.45, 0.78, 0, 0.085, 'in');

        spinePitch = sampleSegment(t, 0.32, 0.78, 0.38, -0.1, 'inout');
        headPitch = sampleSegment(t, 0.32, 0.78, 0.42, -0.24, 'inout'); // Tuck chin slightly on impact
        headYaw = bias * 0.36;

        // Arms flail outward
        lArmP = sampleSegment(t, 0.32, 0.78, 1.12, 0.12, 'inout');
        lArmR = sampleSegment(t, 0.32, 0.78, -0.86, -1.12, 'inout');
        lForeP = 0.22;
        rArmP = sampleSegment(t, 0.32, 0.78, 0.96, 0.05, 'inout');
        rArmR = sampleSegment(t, 0.32, 0.78, 0.82, 1.05, 'inout');
        rForeP = 0.28;

        lLegP = sampleSegment(t, 0.32, 0.78, 0.56, 0.28, 'inout');
        lLegR = -0.16;
        lKneeP = -0.48;
        rLegP = sampleSegment(t, 0.32, 0.78, 0.18, 0.14, 'inout');
        rLegR = 0.14;
        rKneeP = -0.28;
      } else {
        // Back impact bounce & relaxed sprawled rest
        const bounce = t < 1.02 ? Math.sin(((t - 0.78) / 0.24) * Math.PI) * 0.06 : 0;
        bodyPitch = -1.43 - (t < 1.0 ? Math.sin(((t - 0.78) / 0.22) * Math.PI) * 0.04 : 0);
        bodyRoll = bias * 0.18;
        bodyYaw = bias * 0.2;
        hipsDrop = -0.1;
        pivotLift = 0.085 + bounce;

        spinePitch = -0.08;
        headPitch = sampleSegment(t, 0.78, 1.08, -0.24, -0.18, 'out');
        headYaw = sampleSegment(t, 0.78, 1.08, bias * 0.36, bias * 0.55, 'out');

        // Arms drop heavy onto the stone track (-pitchX settles forearms flat on floor)
        lArmP = sampleSegment(t, 0.78, 1.08, 0.12, -0.45, 'out');
        lArmR = sampleSegment(t, 0.78, 1.08, -1.12, -1.2, 'out');
        lForeP = sampleSegment(t, 0.78, 1.08, 0.22, -0.24, 'out');
        rArmP = sampleSegment(t, 0.78, 1.08, 0.05, -0.45, 'out');
        rArmR = sampleSegment(t, 0.78, 1.08, 1.05, 1.12, 'out');
        rForeP = sampleSegment(t, 0.78, 1.08, 0.28, -0.18, 'out');

        // Knees relax naturally splayed on the ground
        lLegP = sampleSegment(t, 0.78, 1.08, 0.28, 0.18, 'out');
        lLegR = -0.22;
        lKneeP = sampleSegment(t, 0.78, 1.08, -0.48, -0.32, 'out');
        rLegP = sampleSegment(t, 0.78, 1.08, 0.14, 0.06, 'out');
        rLegR = 0.18;
        rKneeP = sampleSegment(t, 0.78, 1.08, -0.28, -0.14, 'out');
      }
      shadowOffsetZ = sampleSegment(t, 0.2, 0.85, 0, 0.75, 'out');
    }

    // Apply whole-body pivot & pelvis vertical sag
    if (rig.isGltfHuman && rig.modelPivot) {
      rig.modelPivot.rotation.set(bodyPitch, Math.PI + bodyYaw, bodyRoll, 'YXZ');
      rig.modelPivot.position.y = pivotLift;
      rig.hips.position.y = THREE.MathUtils.lerp(
        rig.hips.position.y,
        this.restHipsPos.y + hipsDrop,
        blendW
      );
    } else {
      // Fallback rig has no modelPivot; drive Hips directly down to ground level (y ~ 0.16)
      const fallbackHipsY =
        t < 0.32
          ? this.restHipsPos.y + hipsDrop
          : sampleSegment(t, 0.32, 0.8, this.restHipsPos.y + hipsDrop, 0.18 + pivotLift, 'in');
      rig.hips.position.y = THREE.MathUtils.lerp(rig.hips.position.y, fallbackHipsY, blendW);
      this.applyRootSpaceJoint(rig, ['Hips'], -bodyPitch, bodyYaw, -bodyRoll, blendW);
    }

    // Apply spine, neck, head, arms, forearms, legs, knees, feet
    this.applyRootSpaceJoint(rig, ['Spine'], spinePitch * 0.32, spineYaw * 0.3, spineRoll * 0.35, blendW);
    this.applyRootSpaceJoint(rig, ['Spine1'], spinePitch * 0.34, spineYaw * 0.35, spineRoll * 0.35, blendW);
    this.applyRootSpaceJoint(rig, ['Spine2', 'Chest'], spinePitch * 0.34, spineYaw * 0.35, spineRoll * 0.3, blendW);
    this.applyRootSpaceJoint(rig, ['Neck'], headPitch * 0.4, headYaw * 0.4, headRoll * 0.4, blendW);
    this.applyRootSpaceJoint(rig, ['Head'], headPitch * 0.6, headYaw * 0.6, headRoll * 0.6, blendW);

    this.applyRootSpaceJoint(rig, ['LeftArm', 'LeftUpperArm'], lArmP, 0, lArmR, blendW);
    this.applyRootSpaceJoint(rig, ['LeftForeArm', 'LeftLowerArm'], lForeP, 0, 0, blendW);
    this.applyRootSpaceJoint(rig, ['RightArm', 'RightUpperArm'], rArmP, 0, rArmR, blendW);
    this.applyRootSpaceJoint(rig, ['RightForeArm', 'RightLowerArm'], rForeP, 0, 0, blendW);

    this.applyRootSpaceJoint(rig, ['LeftUpLeg', 'LeftUpperLeg'], lLegP, 0, lLegR, blendW);
    this.applyRootSpaceJoint(rig, ['LeftLeg', 'LeftLowerLeg'], lKneeP, 0, 0, blendW);
    this.applyRootSpaceJoint(rig, ['LeftFoot'], -0.25, 0, 0, blendW);
    this.applyRootSpaceJoint(rig, ['RightUpLeg', 'RightUpperLeg'], rLegP, 0, rLegR, blendW);
    this.applyRootSpaceJoint(rig, ['RightLeg', 'RightLowerLeg'], rKneeP, 0, 0, blendW);
    this.applyRootSpaceJoint(rig, ['RightFoot'], -0.25, 0, 0, blendW);

    // Secondary cloth/scarf/backpack settle
    if (rig.headgearTail) {
      rig.headgearTail.rotation.x = THREE.MathUtils.lerp(rig.headgearTail.rotation.x, 0.15, safeDt * 6);
    }
    if (rig.jacketCloth) {
      rig.root.updateMatrixWorld(true);
      rig.jacketCloth.update(safeDt, rig.hips, 0, 0, -2, false, false);
    }

    // Keep contact shadow beneath fallen torso
    rig.contactShadow.position.set(shadowOffsetX, 0.025, shadowOffsetZ);
    rig.contactShadow.scale.set(1.35, 1.35, 1);

    // Hide active power-up visuals cleanly during death fall
    rig.gliderWings.visible = false;
    rig.shieldDome.visible = false;
    rig.magnetRing.visible = false;
    rig.speedAura.visible = false;
  }

  public update(
    rig: PlayerRig,
    mode: PlayerAnimMode,
    dt: number,
    speed: number,
    lateralVelocity: number,
    heightAboveGround: number,
    hasShield: boolean,
    hasMagnet: boolean,
    hasSpeedBoost: boolean,
    verticalVelocity = 0
  ): void {
    if (this.boundRoot !== rig.root || !this.mixer) {
      this.bindRig(rig);
    }

    const safeDt = Math.min(dt, 0.05);
    this.elapsed += safeDt;

    if (this.isDeadAnim) {
      this.updateArticulatedDeath(rig, safeDt);
      return;
    }

    if (this.mixer && this.mixer.timeScale !== 1) {
      this.mixer.timeScale = 1;
    }
    rig.contactShadow.position.x = 0;
    rig.contactShadow.position.z = 0;

    this.landingTimer = Math.max(0, this.landingTimer - safeDt);
    this.stumbleTimer = Math.max(0, this.stumbleTimer - safeDt);

    const damp = 1 - Math.exp(-15 * safeDt);

    // 1. Choose target skeletal clip & smooth crossfade timing
    let targetClip: HumanClipName = 'Running';
    let fade = 0.14;

    if (mode === 'idle') {
      targetClip = 'Idle';
      fade = 0.24;
    } else if (mode === 'stumble' || this.stumbleTimer > 0) {
      targetClip = 'Collision';
      fade = 0.08;
    } else if (mode === 'fall') {
      targetClip = 'Falling';
      fade = 0.14;
    } else if (mode === 'glide') {
      targetClip = 'Gliding';
      fade = 0.16;
    } else if (mode === 'double_jump') {
      targetClip = 'DoubleJump';
      fade = 0.08;
    } else if (mode === 'jump') {
      targetClip = 'Jumping';
      fade = 0.09;
    } else if (mode === 'slide') {
      // Keep running stride active underneath so Running <-> Sliding transitions seamlessly with zero crouch-sit clip pop
      targetClip = speed >= 27 || hasSpeedBoost ? 'Sprinting' : 'Running';
      fade = 0.16;
    } else if (mode === 'crouch') {
      targetClip = 'Crouching';
      fade = 0.14;
    } else if (this.landingTimer > 0) {
      targetClip = 'Landing';
      fade = 0.06;
    } else if (mode === 'walk' || (speed > 0.2 && speed < 11)) {
      targetClip = 'Walking';
      fade = 0.18;
    } else {
      targetClip = speed >= 27 || hasSpeedBoost ? 'Sprinting' : 'Running';
      fade = this.activeClip === 'Landing' ? 0.1 : 0.16;
    }

    this.playClip(targetClip, fade);

    // 2. Speed-synchronized gait cadence on Walking / Running / Sprinting / Jump / Slide actions
    const walkAction = this.actions.Walking;
    if (walkAction) {
      walkAction.setEffectiveTimeScale(THREE.MathUtils.clamp(0.85 + speed * 0.06, 0.85, 1.5));
    }
    const runAction = this.actions.Running;
    if (runAction) {
      const runScale = rig.isGltfHuman
        ? THREE.MathUtils.clamp(0.86 + Math.max(0, speed - 16) * 0.026, 0.86, 1.48)
        : THREE.MathUtils.clamp(0.88 + speed * 0.032, 0.9, 1.85);
      runAction.setEffectiveTimeScale(runScale);
    }
    const sprintAction = this.actions.Sprinting;
    if (sprintAction) {
      const sprintScale = rig.isGltfHuman
        ? THREE.MathUtils.clamp(1.08 + Math.max(0, speed - 22) * 0.026, 1.08, 1.65)
        : THREE.MathUtils.clamp(0.82 + speed * 0.028, 0.95, 1.9);
      sprintAction.setEffectiveTimeScale(sprintScale);
    }
    const jumpAction = this.actions.Jumping;
    if (jumpAction && rig.isGltfHuman) {
      jumpAction.setEffectiveTimeScale(1.35);
    }
    const doubleJumpAction = this.actions.DoubleJump;
    if (doubleJumpAction && rig.isGltfHuman) {
      doubleJumpAction.setEffectiveTimeScale(1.55);
    }
    const slideAction = this.actions.Sliding;
    if (slideAction && rig.isGltfHuman) {
      slideAction.setEffectiveTimeScale(1.45);
    }

    // 3. Advance THREE.AnimationMixer across all skeleton bones
    this.mixer!.update(safeDt);

    // 3b. Apply smooth articulated parkour/baseball power-slide solver & Running <-> Sliding transitions
    this.updateSlideOverlay(rig, mode, safeDt, speed, heightAboveGround);

    // 4. Sync footstep callback with Walking/Running/Sprinting clip phase crossings
    if (
      (mode === 'run' || mode === 'walk') &&
      (this.activeClip === 'Walking' ||
        this.activeClip === 'Running' ||
        this.activeClip === 'Sprinting')
    ) {
      const gaitAction = this.actions[this.activeClip];
      if (gaitAction) {
        const dur = Math.max(0.01, gaitAction.getClip().duration);
        const norm = (gaitAction.time % dur) / dur;
        const half = norm < 0.5 ? 0 : 1;
        if (this.lastStepHalf !== -1 && half !== this.lastStepHalf) {
          if (this.onFootstep) this.onFootstep();
        }
        this.lastStepHalf = half;
      }
    } else {
      this.lastStepHalf = -1;
    }

    // 5. Additive Turning / Lane-Carving Banking & Dynamic Action Pitch
    const targetBank =
      mode === 'idle' || mode === 'stumble'
        ? 0
        : THREE.MathUtils.clamp(-lateralVelocity * 0.03, -0.26, 0.26) *
          (mode === 'glide' ? 1.3 : mode === 'slide' ? 0.45 : 1.0);
    const targetTurnYaw =
      mode === 'idle' || mode === 'stumble'
        ? 0
        : THREE.MathUtils.clamp(-lateralVelocity * 0.022, -0.2, 0.2);

    this.smoothedBank = THREE.MathUtils.lerp(this.smoothedBank, targetBank, damp);
    this.smoothedTurnYaw = THREE.MathUtils.lerp(this.smoothedTurnYaw, targetTurnYaw, damp);

    if (rig.isGltfHuman && rig.modelPivot) {
      let targetPitch = 0;
      let targetPivotY = 0;
      if (mode === 'slide') {
        targetPitch = 0; // Hips & spine handle full backward-reclined slide posture at ground level
        targetPivotY = 0;
      } else if (mode === 'glide') {
        targetPitch = 0.38; // Aerodynamic forward glide posture
      } else if (mode === 'stumble' || this.stumbleTimer > 0) {
        targetPitch = -0.32; // Impact recoil backward lean
      } else if (this.landingTimer > 0) {
        targetPitch = 0.1;
        targetPivotY = -0.05;
      } else if (mode === 'run' && (speed >= 27 || hasSpeedBoost)) {
        targetPitch = 0.08; // Slight forward sprint drive
      }

      this.smoothedPitch = THREE.MathUtils.lerp(this.smoothedPitch, targetPitch, damp);
      this.smoothedPivotY = THREE.MathUtils.lerp(this.smoothedPivotY, targetPivotY, damp);

      rig.modelPivot.rotation.set(
        this.smoothedPitch,
        Math.PI + this.smoothedTurnYaw,
        this.smoothedBank,
        'YXZ'
      );
      rig.modelPivot.position.y = this.smoothedPivotY;

      // Subtle natural facial micro-life on sculpted GLB head during menu showcase
      if (rig.headMesh?.morphTargetDictionary && rig.headMesh.morphTargetInfluences) {
        const smileIdx = rig.headMesh.morphTargetDictionary.mouthSmile;
        if (smileIdx !== undefined) {
          rig.headMesh.morphTargetInfluences[smileIdx] =
            mode === 'idle' ? 0.12 + Math.sin(this.elapsed * 0.8) * 0.05 : 0.0;
        }
      }
    } else if (Math.abs(this.smoothedBank) > 0.0005 || Math.abs(this.smoothedTurnYaw) > 0.0005) {
      _bankEuler.set(0, this.smoothedTurnYaw, this.smoothedBank, 'XYZ');
      _bankQuat.setFromEuler(_bankEuler);
      rig.hips.quaternion.premultiply(_bankQuat);
    }

    // 5b. Step Spring-Mass Cloth Physics if present on fallback rig
    if (rig.jacketCloth) {
      rig.root.updateMatrixWorld(true);
      rig.jacketCloth.update(
        safeDt,
        rig.hips,
        mode === 'idle' ? 0 : speed,
        mode === 'idle' ? 0 : lateralVelocity,
        verticalVelocity,
        mode === 'run',
        mode === 'slide'
      );
    }

    // 6. Secondary physical motion: expedition backpack bounce & cloth scarf/headgear flutter
    if (rig.backpack) {
      if (mode === 'run') {
        const strideFreq = 10 + speed * 0.42;
        const packBounce = Math.abs(Math.sin(this.elapsed * strideFreq));
        rig.backpack.position.y = this.backpackBaseY + packBounce * 0.012;
        rig.backpack.rotation.x = -0.025 + packBounce * 0.045;
      } else {
        rig.backpack.position.y = THREE.MathUtils.lerp(rig.backpack.position.y, this.backpackBaseY, damp);
        rig.backpack.rotation.x = THREE.MathUtils.lerp(rig.backpack.rotation.x, 0, damp);
      }
    }

    if (rig.headgearTail) {
      rig.headgearTail.rotation.x =
        mode === 'idle'
          ? 0.08 + Math.sin(this.elapsed * 2.4) * 0.06
          : 0.48 + Math.sin(this.elapsed * (12 + speed * 0.2)) * 0.16;
    }

    // 7. Contact shadow stays flat on ground plane and softens smoothly with jump altitude
    rig.contactShadow.position.y = Math.max(0.025, 0.025 - heightAboveGround);
    rig.contactShadow.position.z = -0.18 * this.slideBlend;
    const shadowScale = THREE.MathUtils.clamp(1.0 - heightAboveGround * 0.14, 0.35, 1.05);
    rig.contactShadow.scale.set(
      shadowScale * (1 + 0.12 * this.slideBlend),
      shadowScale * (1 + 0.42 * this.slideBlend),
      1
    );

    // 8. Glider wing unfurl & power-up visual auras
    const targetWingScale = mode === 'glide' ? 1 : 0.001;
    rig.gliderWings.visible = rig.gliderWings.scale.x > 0.05 || mode === 'glide';
    rig.gliderWings.scale.x = THREE.MathUtils.lerp(rig.gliderWings.scale.x, targetWingScale, damp);
    rig.gliderWings.scale.y = rig.gliderWings.scale.x;
    rig.gliderWings.scale.z = rig.gliderWings.scale.x;

    rig.shieldDome.visible = hasShield;
    if (hasShield) {
      rig.shieldDome.rotation.y += safeDt * 1.4;
      const pulse = 1 + Math.sin(this.elapsed * 5) * 0.035;
      rig.shieldDome.scale.setScalar(pulse);
    }

    rig.magnetRing.visible = hasMagnet;
    if (hasMagnet) {
      rig.magnetRing.rotation.z += safeDt * 3.5;
      rig.magnetRing.rotation.x = Math.PI * 0.5 + Math.sin(this.elapsed * 4) * 0.22;
    }

    rig.speedAura.visible = hasSpeedBoost;
    if (hasSpeedBoost) {
      rig.speedAura.rotation.z -= safeDt * 7;
    }
  }

  private disposeMixer(): void {
    if (this.mixer) {
      this.mixer.stopAllAction();
      if (this.boundRoot) {
        this.mixer.uncacheRoot(this.boundRoot);
      }
      this.mixer = null;
    }
    this.boundRoot = null;
    this.actions = {};
    this.activeClip = null;
    this.restFrames = {};
  }

  public dispose(): void {
    this.disposeMixer();
  }
}
