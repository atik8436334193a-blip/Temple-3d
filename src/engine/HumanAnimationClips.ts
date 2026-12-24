import * as THREE from 'three';

export type HumanClipName =
  | 'Idle'
  | 'Walking'
  | 'Running'
  | 'Sprinting'
  | 'Jumping'
  | 'DoubleJump'
  | 'Falling'
  | 'Landing'
  | 'Crouching'
  | 'Sliding'
  | 'Gliding'
  | 'Collision';

const _euler = new THREE.Euler(0, 0, 0, 'XYZ');
const _quat = new THREE.Quaternion();

function qTrack(
  boneName: string,
  times: number[],
  eulers: [number, number, number][]
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  for (const [x, y, z] of eulers) {
    _euler.set(x, y, z, 'XYZ');
    _quat.setFromEuler(_euler);
    values.push(_quat.x, _quat.y, _quat.z, _quat.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

function posTrack(
  boneName: string,
  times: number[],
  positions: [number, number, number][]
): THREE.VectorKeyframeTrack {
  const values: number[] = [];
  for (const [x, y, z] of positions) {
    values.push(x, y, z);
  }
  return new THREE.VectorKeyframeTrack(`${boneName}.position`, times, values);
}

/**
 * Right-hand rule reference (character runs forward along -Z, Left is -X, Right is +X):
 * - Upward bones (+Y: Hips torso tilt, Spine, Chest, Neck, Head):
 *     -X pitches FORWARD (-Z); +X pitches BACKWARD (+Z).
 * - Downward limbs (-Y: UpperArm, LowerArm, UpperLeg, LowerLeg):
 *     +X swings FORWARD (-Z) / bends elbow forward;
 *     -X swings BACKWARD (+Z) / bends knee backward.
 *     -Z abducts Left limb outward (-X); +Z abducts Right limb outward (+X).
 * - Fingers (-Y, palm facing inward):
 *     Left +Z curls inward (+X); Right -Z curls inward (-X).
 */
function fingerCurlTracks(
  side: 'Left' | 'Right',
  times: number[],
  curlAngles: number[]
): THREE.QuaternionKeyframeTrack[] {
  const s = side === 'Left' ? 1 : -1;
  const names = [`${side}Index`, `${side}Middle`, `${side}Ring`, `${side}Pinky`];
  const tracks: THREE.QuaternionKeyframeTrack[] = names.map((name, idx) =>
    qTrack(
      name,
      times,
      curlAngles.map((a) => [0, 0, s * (a + idx * 0.05)])
    )
  );
  tracks.push(
    qTrack(
      `${side}Thumb`,
      times,
      curlAngles.map((a) => [-0.22, -s * 0.24, s * (a * 0.65)])
    )
  );
  return tracks;
}

/**
 * Generates a complete library of keyframed humanoid skeletal AnimationClips
 * for THREE.AnimationMixer across all 31 bones (Hips, Spine, Chest, Neck, Head,
 * Shoulders, Arms, Hands, 10 Fingers, Legs, Feet, Toes).
 */
export function buildHumanAnimationClips(): Record<HumanClipName, THREE.AnimationClip> {
  const HIPS_Y = 0.96;

  // 1. IDLE (2.8s natural breathing, subtle weight shift, relaxed look-around)
  const idleTimes = [0, 0.7, 1.4, 2.1, 2.8];
  const idleClip = new THREE.AnimationClip('Idle', 2.8, [
    posTrack('Hips', idleTimes, [
      [0, HIPS_Y, 0],
      [0.012, HIPS_Y + 0.008, 0],
      [0, HIPS_Y - 0.004, 0],
      [-0.012, HIPS_Y + 0.006, 0],
      [0, HIPS_Y, 0],
    ]),
    qTrack('Hips', idleTimes, [
      [0, 0.04, 0.015],
      [0, 0.07, 0.025],
      [0, 0.01, -0.01],
      [0, -0.05, -0.02],
      [0, 0.04, 0.015],
    ]),
    qTrack('Spine', idleTimes, [
      [-0.02, -0.02, 0],
      [-0.04, -0.04, -0.01],
      [-0.01, 0.0, 0.01],
      [-0.035, 0.03, 0.01],
      [-0.02, -0.02, 0],
    ]),
    qTrack('Chest', idleTimes, [
      [-0.02, -0.03, 0],
      [-0.045, -0.05, 0],
      [-0.015, 0.02, 0],
      [-0.04, 0.04, 0],
      [-0.02, -0.03, 0],
    ]),
    qTrack('Neck', idleTimes, [
      [0.02, 0.02, 0],
      [0.03, 0.06, 0.01],
      [0.01, -0.02, 0],
      [0.02, -0.07, -0.01],
      [0.02, 0.02, 0],
    ]),
    qTrack('Head', idleTimes, [
      [0.01, 0.05, 0],
      [0.03, 0.14, 0.02],
      [-0.01, -0.04, -0.01],
      [0.02, -0.14, -0.02],
      [0.01, 0.05, 0],
    ]),
    qTrack('LeftShoulder', idleTimes, [
      [0, 0, 0.02],
      [0, 0, 0.04],
      [0, 0, 0.015],
      [0, 0, 0.03],
      [0, 0, 0.02],
    ]),
    qTrack('RightShoulder', idleTimes, [
      [0, 0, -0.02],
      [0, 0, -0.04],
      [0, 0, -0.015],
      [0, 0, -0.03],
      [0, 0, -0.02],
    ]),
    // Relaxed arms slightly abducted outward (-Z for Left, +Z for Right)
    qTrack('LeftUpperArm', idleTimes, [
      [0.06, 0, -0.09],
      [0.09, 0, -0.11],
      [0.04, 0, -0.08],
      [0.07, 0, -0.1],
      [0.06, 0, -0.09],
    ]),
    qTrack('RightUpperArm', idleTimes, [
      [-0.04, 0, 0.09],
      [-0.07, 0, 0.11],
      [-0.02, 0, 0.08],
      [-0.05, 0, 0.1],
      [-0.04, 0, 0.09],
    ]),
    // Natural slight forward elbow bend (+X)
    qTrack('LeftLowerArm', idleTimes, [
      [0.24, 0, 0],
      [0.28, 0, 0],
      [0.22, 0, 0],
      [0.26, 0, 0],
      [0.24, 0, 0],
    ]),
    qTrack('RightLowerArm', idleTimes, [
      [0.28, 0, 0],
      [0.32, 0, 0],
      [0.25, 0, 0],
      [0.29, 0, 0],
      [0.28, 0, 0],
    ]),
    qTrack('LeftHand', idleTimes, [
      [0, 0, 0.05],
      [0, 0, 0.07],
      [0, 0, 0.04],
      [0, 0, 0.06],
      [0, 0, 0.05],
    ]),
    qTrack('RightHand', idleTimes, [
      [0, 0, -0.05],
      [0, 0, -0.07],
      [0, 0, -0.04],
      [0, 0, -0.06],
      [0, 0, -0.05],
    ]),
    ...fingerCurlTracks('Left', idleTimes, [0.35, 0.38, 0.33, 0.36, 0.35]),
    ...fingerCurlTracks('Right', idleTimes, [0.35, 0.38, 0.33, 0.36, 0.35]),
    // Relaxed athletic stance with slight natural knee flex (-X)
    qTrack('LeftUpperLeg', idleTimes, [
      [0.05, 0, -0.02],
      [0.06, 0, -0.03],
      [0.03, 0, -0.015],
      [0.04, 0, -0.015],
      [0.05, 0, -0.02],
    ]),
    qTrack('RightUpperLeg', idleTimes, [
      [0.02, 0, 0.02],
      [0.01, 0, 0.015],
      [0.04, 0, 0.03],
      [0.05, 0, 0.03],
      [0.02, 0, 0.02],
    ]),
    qTrack('LeftLowerLeg', idleTimes, [
      [-0.08, 0, 0],
      [-0.1, 0, 0],
      [-0.06, 0, 0],
      [-0.07, 0, 0],
      [-0.08, 0, 0],
    ]),
    qTrack('RightLowerLeg', idleTimes, [
      [-0.06, 0, 0],
      [-0.05, 0, 0],
      [-0.08, 0, 0],
      [-0.09, 0, 0],
      [-0.06, 0, 0],
    ]),
    qTrack('LeftFoot', idleTimes, [
      [0.03, 0, 0],
      [0.04, 0, 0],
      [0.03, 0, 0],
      [0.03, 0, 0],
      [0.03, 0, 0],
    ]),
    qTrack('RightFoot', idleTimes, [
      [0.04, 0, 0],
      [0.04, 0, 0],
      [0.04, 0, 0],
      [0.04, 0, 0],
      [0.04, 0, 0],
    ]),
    qTrack('LeftToe', idleTimes, [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ]),
    qTrack('RightToe', idleTimes, [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ]),
  ]);

  // 2 & 3. RUNNING / SPRINTING cycles
  const buildRunCycle = (
    name: string,
    duration: number,
    strideAmp: number,
    leanAngle: number,
    armAmp: number
  ): THREE.AnimationClip => {
    const N = 8;
    const times: number[] = [];
    for (let i = 0; i <= N; i++) times.push((i / N) * duration);

    const hipsPos: [number, number, number][] = [];
    const hipsRot: [number, number, number][] = [];
    const spineRot: [number, number, number][] = [];
    const chestRot: [number, number, number][] = [];
    const neckRot: [number, number, number][] = [];
    const headRot: [number, number, number][] = [];
    const lSh: [number, number, number][] = [];
    const rSh: [number, number, number][] = [];
    const lUA: [number, number, number][] = [];
    const rUA: [number, number, number][] = [];
    const lLA: [number, number, number][] = [];
    const rLA: [number, number, number][] = [];
    const lH: [number, number, number][] = [];
    const rH: [number, number, number][] = [];
    const lUL: [number, number, number][] = [];
    const rUL: [number, number, number][] = [];
    const lLL: [number, number, number][] = [];
    const rLL: [number, number, number][] = [];
    const lF: [number, number, number][] = [];
    const rF: [number, number, number][] = [];
    const lT: [number, number, number][] = [];
    const rT: [number, number, number][] = [];
    const curls: number[] = [];

    for (let i = 0; i <= N; i++) {
      const p = (i / N) * Math.PI * 2;
      const s = Math.sin(p);
      const c = Math.cos(p);
      const bounce = Math.abs(Math.sin(p + 0.35));

      const hipLean = leanAngle * 0.45;
      hipsPos.push([0, HIPS_Y - 0.055 + bounce * 0.085, 0]);
      // Forward sprint lean (-X) + pelvic yaw & subtle hip drop
      hipsRot.push([-hipLean, -s * 0.14, s * 0.045]);
      // Counter-rotating thoracic spine & chest (authentic human silhouette from behind)
      spineRot.push([-leanAngle * 0.42, s * 0.12, -s * 0.025]);
      chestRot.push([-leanAngle * 0.35, s * 0.16, -s * 0.03]);
      // Head lifts back up (+X) to keep eyes locked forward down the temple track
      neckRot.push([leanAngle * 0.55, -s * 0.08, 0]);
      headRot.push([leanAngle * 0.45, -s * 0.06, 0]);

      // Shoulders roll forward/back with arm drive
      lSh.push([0, -s * 0.1, 0.02]);
      rSh.push([0, s * 0.1, -0.02]);

      // Legs (compensate hip forward lean with +hipLean so stride balances evenly front & back)
      const lHipX = s * strideAmp + hipLean + 0.1;
      const rHipX = -s * strideAmp + hipLean + 0.1;
      lUL.push([lHipX, 0, -0.02]);
      rUL.push([rHipX, 0, 0.02]);

      // Knee bends cleanly backward (-X) during swing recovery, near straight at heel strike
      const lKneeX = -Math.max(0.12, -c * 1.05 + 0.52);
      const rKneeX = -Math.max(0.12, c * 1.05 + 0.52);
      lLL.push([lKneeX, 0, 0]);
      rLL.push([rKneeX, 0, 0]);

      // Ankle dorsiflexion (+X) at heel strike, plantarflexion (-X) on toe push-off
      lF.push([THREE.MathUtils.clamp(-lHipX * 0.32 + c * 0.24, -0.45, 0.42), 0, 0]);
      rF.push([THREE.MathUtils.clamp(-rHipX * 0.32 - c * 0.24, -0.45, 0.42), 0, 0]);

      // Toe bend upward (+X) on trailing push-off
      lT.push([Math.max(0, -s) * 0.45, 0, 0]);
      rT.push([Math.max(0, s) * 0.45, 0, 0]);

      // Counter-swinging arms (opposite leg, abducted cleanly outward from torso)
      const lArmX = -s * armAmp + 0.16;
      const rArmX = s * armAmp + 0.16;
      lUA.push([lArmX, 0.05, -0.11]);
      rUA.push([rArmX, -0.05, 0.11]);

      // Elbow bends forward (+X) to ~80-105 deg athletic runner form
      lLA.push([1.15 + Math.max(0, -s) * 0.42, 0, 0.08]);
      rLA.push([1.15 + Math.max(0, s) * 0.42, 0, -0.08]);

      lH.push([0, 0, 0.06]);
      rH.push([0, 0, -0.06]);
      curls.push(0.75);
    }

    return new THREE.AnimationClip(name, duration, [
      posTrack('Hips', times, hipsPos),
      qTrack('Hips', times, hipsRot),
      qTrack('Spine', times, spineRot),
      qTrack('Chest', times, chestRot),
      qTrack('Neck', times, neckRot),
      qTrack('Head', times, headRot),
      qTrack('LeftShoulder', times, lSh),
      qTrack('RightShoulder', times, rSh),
      qTrack('LeftUpperArm', times, lUA),
      qTrack('RightUpperArm', times, rUA),
      qTrack('LeftLowerArm', times, lLA),
      qTrack('RightLowerArm', times, rLA),
      qTrack('LeftHand', times, lH),
      qTrack('RightHand', times, rH),
      ...fingerCurlTracks('Left', times, curls),
      ...fingerCurlTracks('Right', times, curls),
      qTrack('LeftUpperLeg', times, lUL),
      qTrack('RightUpperLeg', times, rUL),
      qTrack('LeftLowerLeg', times, lLL),
      qTrack('RightLowerLeg', times, rLL),
      qTrack('LeftFoot', times, lF),
      qTrack('RightFoot', times, rF),
      qTrack('LeftToe', times, lT),
      qTrack('RightToe', times, rT),
    ]);
  };

  const runningClip = buildRunCycle('Running', 0.66, 0.88, 0.24, 0.86);
  const sprintingClip = buildRunCycle('Sprinting', 0.5, 1.06, 0.34, 1.04);

  // 4. JUMPING (explosive parkour hurdle split stride)
  const jTimes = [0, 0.18, 0.55];
  const jumpingClip = new THREE.AnimationClip('Jumping', 0.55, [
    posTrack('Hips', jTimes, [
      [0, HIPS_Y - 0.08, 0],
      [0, HIPS_Y + 0.04, 0],
      [0, HIPS_Y + 0.02, 0],
    ]),
    qTrack('Hips', jTimes, [
      [-0.18, 0, 0],
      [-0.12, 0.08, 0],
      [-0.14, 0.06, 0],
    ]),
    qTrack('Spine', jTimes, [
      [-0.12, 0, 0],
      [-0.16, -0.05, 0],
      [-0.14, -0.04, 0],
    ]),
    qTrack('Chest', jTimes, [
      [-0.08, 0, 0],
      [-0.14, -0.06, 0],
      [-0.12, -0.05, 0],
    ]),
    qTrack('Neck', jTimes, [
      [0.14, 0, 0],
      [0.18, 0, 0],
      [0.16, 0, 0],
    ]),
    qTrack('Head', jTimes, [
      [0.12, 0, 0],
      [0.18, 0, 0],
      [0.15, 0, 0],
    ]),
    qTrack('LeftUpperLeg', jTimes, [
      [0.45, 0, -0.03],
      [1.18, 0, -0.06],
      [1.02, 0, -0.05],
    ]),
    qTrack('LeftLowerLeg', jTimes, [
      [-0.55, 0, 0],
      [-1.35, 0, 0],
      [-1.15, 0, 0],
    ]),
    qTrack('RightUpperLeg', jTimes, [
      [-0.25, 0, 0.03],
      [-0.38, 0, 0.05],
      [-0.22, 0, 0.04],
    ]),
    qTrack('RightLowerLeg', jTimes, [
      [-0.32, 0, 0],
      [-0.85, 0, 0],
      [-0.72, 0, 0],
    ]),
    qTrack('LeftFoot', jTimes, [
      [-0.22, 0, 0],
      [-0.3, 0, 0],
      [-0.2, 0, 0],
    ]),
    qTrack('RightFoot', jTimes, [
      [-0.42, 0, 0],
      [-0.34, 0, 0],
      [-0.26, 0, 0],
    ]),
    qTrack('LeftUpperArm', jTimes, [
      [0.82, 0, -0.26],
      [1.15, 0, -0.36],
      [0.92, 0, -0.32],
    ]),
    qTrack('RightUpperArm', jTimes, [
      [0.65, 0, 0.26],
      [0.85, 0, 0.36],
      [0.72, 0, 0.32],
    ]),
    qTrack('LeftLowerArm', jTimes, [
      [0.95, 0, 0],
      [0.85, 0, 0],
      [0.78, 0, 0],
    ]),
    qTrack('RightLowerArm', jTimes, [
      [0.85, 0, 0],
      [0.8, 0, 0],
      [0.72, 0, 0],
    ]),
    ...fingerCurlTracks('Left', jTimes, [0.45, 0.35, 0.4]),
    ...fingerCurlTracks('Right', jTimes, [0.45, 0.35, 0.4]),
  ]);

  // 5. DOUBLE JUMP (tight mid-air athletic forward somersault tuck)
  const djTimes = [0, 0.14, 0.28, 0.42, 0.56];
  const doubleJumpClip = new THREE.AnimationClip('DoubleJump', 0.56, [
    posTrack('Hips', djTimes, [
      [0, HIPS_Y, 0],
      [0, HIPS_Y + 0.08, 0],
      [0, HIPS_Y + 0.06, 0],
      [0, HIPS_Y + 0.03, 0],
      [0, HIPS_Y, 0],
    ]),
    qTrack('Hips', djTimes, [
      [-0.15, 0, 0],
      [-Math.PI * 0.5, 0, 0],
      [-Math.PI, 0, 0],
      [-Math.PI * 1.5, 0, 0],
      [-Math.PI * 2 + 0.02, 0, 0],
    ]),
    qTrack('Spine', djTimes, [
      [-0.35, 0, 0],
      [-0.45, 0, 0],
      [-0.45, 0, 0],
      [-0.3, 0, 0],
      [-0.15, 0, 0],
    ]),
    qTrack('Chest', djTimes, [
      [-0.25, 0, 0],
      [-0.32, 0, 0],
      [-0.32, 0, 0],
      [-0.2, 0, 0],
      [-0.1, 0, 0],
    ]),
    qTrack('LeftUpperLeg', djTimes, [
      [1.35, 0, -0.05],
      [1.55, 0, -0.05],
      [1.55, 0, -0.05],
      [1.15, 0, -0.04],
      [0.65, 0, -0.03],
    ]),
    qTrack('RightUpperLeg', djTimes, [
      [1.3, 0, 0.05],
      [1.5, 0, 0.05],
      [1.5, 0, 0.05],
      [1.1, 0, 0.04],
      [0.45, 0, 0.03],
    ]),
    qTrack('LeftLowerLeg', djTimes, [
      [-1.75, 0, 0],
      [-1.95, 0, 0],
      [-1.95, 0, 0],
      [-1.4, 0, 0],
      [-0.85, 0, 0],
    ]),
    qTrack('RightLowerLeg', djTimes, [
      [-1.75, 0, 0],
      [-1.95, 0, 0],
      [-1.95, 0, 0],
      [-1.4, 0, 0],
      [-0.75, 0, 0],
    ]),
    qTrack('LeftUpperArm', djTimes, [
      [0.85, 0, -0.22],
      [0.95, 0, -0.18],
      [0.95, 0, -0.18],
      [0.75, 0, -0.26],
      [0.65, 0, -0.26],
    ]),
    qTrack('RightUpperArm', djTimes, [
      [0.85, 0, 0.22],
      [0.95, 0, 0.18],
      [0.95, 0, 0.18],
      [0.75, 0, 0.26],
      [0.65, 0, 0.26],
    ]),
    qTrack('LeftLowerArm', djTimes, [
      [1.4, 0, 0],
      [1.5, 0, 0],
      [1.5, 0, 0],
      [1.1, 0, 0],
      [0.8, 0, 0],
    ]),
    qTrack('RightLowerArm', djTimes, [
      [1.4, 0, 0],
      [1.5, 0, 0],
      [1.5, 0, 0],
      [1.1, 0, 0],
      [0.8, 0, 0],
    ]),
  ]);

  // 6. FALLING (dynamic airborne descent)
  const fTimes = [0, 0.35, 0.7];
  const fallingClip = new THREE.AnimationClip('Falling', 0.7, [
    posTrack('Hips', fTimes, [
      [0, HIPS_Y, 0],
      [0, HIPS_Y, 0],
      [0, HIPS_Y, 0],
    ]),
    qTrack('Hips', fTimes, [
      [0.14, 0, 0],
      [0.2, 0.05, 0.04],
      [0.14, 0, 0],
    ]),
    qTrack('Chest', fTimes, [
      [0.08, 0, 0],
      [0.12, -0.05, 0],
      [0.08, 0, 0],
    ]),
    qTrack('Head', fTimes, [
      [-0.18, 0, 0],
      [-0.22, 0, 0],
      [-0.18, 0, 0],
    ]),
    qTrack('LeftUpperArm', fTimes, [
      [1.45, 0, -0.65],
      [1.65, 0, -0.85],
      [1.45, 0, -0.65],
    ]),
    qTrack('RightUpperArm', fTimes, [
      [1.55, 0, 0.65],
      [1.35, 0, 0.85],
      [1.55, 0, 0.65],
    ]),
    qTrack('LeftLowerArm', fTimes, [
      [0.55, 0, 0],
      [0.4, 0, 0],
      [0.55, 0, 0],
    ]),
    qTrack('RightLowerArm', fTimes, [
      [0.45, 0, 0],
      [0.6, 0, 0],
      [0.45, 0, 0],
    ]),
    qTrack('LeftUpperLeg', fTimes, [
      [0.42, 0, -0.06],
      [0.15, 0, -0.08],
      [0.42, 0, -0.06],
    ]),
    qTrack('RightUpperLeg', fTimes, [
      [0.12, 0, 0.06],
      [0.42, 0, 0.08],
      [0.12, 0, 0.06],
    ]),
    qTrack('LeftLowerLeg', fTimes, [
      [-0.85, 0, 0],
      [-0.6, 0, 0],
      [-0.85, 0, 0],
    ]),
    qTrack('RightLowerLeg', fTimes, [
      [-0.6, 0, 0],
      [-0.88, 0, 0],
      [-0.6, 0, 0],
    ]),
  ]);

  // 7. LANDING (athletic knee-flex shock absorption)
  const lTimes = [0, 0.1, 0.26];
  const landingClip = new THREE.AnimationClip('Landing', 0.26, [
    posTrack('Hips', lTimes, [
      [0, HIPS_Y - 0.04, 0],
      [0, HIPS_Y - 0.24, 0],
      [0, HIPS_Y - 0.04, 0],
    ]),
    qTrack('Hips', lTimes, [
      [-0.18, 0, 0],
      [-0.32, 0, 0],
      [-0.16, 0, 0],
    ]),
    qTrack('Spine', lTimes, [
      [-0.16, 0, 0],
      [-0.26, 0, 0],
      [-0.14, 0, 0],
    ]),
    qTrack('Head', lTimes, [
      [0.2, 0, 0],
      [0.32, 0, 0],
      [0.16, 0, 0],
    ]),
    qTrack('LeftUpperLeg', lTimes, [
      [0.52, 0, -0.04],
      [1.04, 0, -0.06],
      [0.42, 0, -0.02],
    ]),
    qTrack('RightUpperLeg', lTimes, [
      [0.52, 0, 0.04],
      [1.0, 0, 0.06],
      [0.42, 0, 0.02],
    ]),
    qTrack('LeftLowerLeg', lTimes, [
      [-0.75, 0, 0],
      [-1.48, 0, 0],
      [-0.55, 0, 0],
    ]),
    qTrack('RightLowerLeg', lTimes, [
      [-0.75, 0, 0],
      [-1.45, 0, 0],
      [-0.55, 0, 0],
    ]),
    qTrack('LeftUpperArm', lTimes, [
      [-0.18, 0, -0.32],
      [-0.45, 0, -0.44],
      [0.12, 0, -0.14],
    ]),
    qTrack('RightUpperArm', lTimes, [
      [-0.18, 0, 0.32],
      [-0.45, 0, 0.44],
      [0.12, 0, 0.14],
    ]),
    qTrack('LeftLowerArm', lTimes, [
      [0.85, 0, 0],
      [0.95, 0, 0],
      [1.05, 0, 0],
    ]),
    qTrack('RightLowerArm', lTimes, [
      [0.85, 0, 0],
      [0.95, 0, 0],
      [1.05, 0, 0],
    ]),
  ]);

  // 8. SLIDING (athletic low baseball/parkour slide under low temple lintels)
  const slTimes = [0, 0.14, 0.56, 0.72];
  const slidingClip = new THREE.AnimationClip('Sliding', 0.72, [
    posTrack('Hips', slTimes, [
      [0, HIPS_Y - 0.12, 0],
      [0, 0.31, 0],
      [0, 0.31, 0],
      [0, HIPS_Y - 0.1, 0],
    ]),
    // Recline upper body backward (+X tilts +Y spine toward +Z) so torso clears low arches
    qTrack('Hips', slTimes, [
      [0.42, 0.12, 0],
      [0.98, 0.22, -0.06],
      [0.95, 0.22, -0.06],
      [-0.12, 0, 0],
    ]),
    // Slight forward crunch (-X) keeps shoulder blades clear of stone road
    qTrack('Spine', slTimes, [
      [-0.1, 0.08, 0],
      [-0.2, 0.16, 0],
      [-0.2, 0.16, 0],
      [-0.12, 0, 0],
    ]),
    qTrack('Chest', slTimes, [
      [-0.12, 0.08, 0],
      [-0.2, 0.14, 0],
      [-0.2, 0.14, 0],
      [-0.1, 0, 0],
    ]),
    // Neck & head pitch forward (-X) to keep eyes watching the road ahead
    qTrack('Neck', slTimes, [
      [-0.18, -0.08, 0],
      [-0.34, -0.16, 0],
      [-0.34, -0.16, 0],
      [0.08, 0, 0],
    ]),
    qTrack('Head', slTimes, [
      [-0.18, -0.08, 0],
      [-0.3, -0.16, 0],
      [-0.3, -0.16, 0],
      [0.08, 0, 0],
    ]),
    // Lead left leg extended forward just above ground (relative to +0.98 reclined hips -> ~84 deg forward)
    qTrack('LeftUpperLeg', slTimes, [
      [0.35, 0, -0.06],
      [0.48, 0, -0.08],
      [0.46, 0, -0.08],
      [0.25, 0, -0.02],
    ]),
    qTrack('LeftLowerLeg', slTimes, [
      [-0.25, 0, 0],
      [-0.16, 0, 0],
      [-0.16, 0, 0],
      [-0.35, 0, 0],
    ]),
    // Trailing right leg tucked cleanly underneath
    qTrack('RightUpperLeg', slTimes, [
      [0.12, 0, 0.1],
      [-0.12, -0.22, 0.22],
      [-0.12, -0.22, 0.22],
      [0.15, 0, 0.02],
    ]),
    qTrack('RightLowerLeg', slTimes, [
      [-1.1, 0, 0],
      [-1.68, 0, 0],
      [-1.68, 0, 0],
      [-0.55, 0, 0],
    ]),
    qTrack('LeftUpperArm', slTimes, [
      [-0.35, 0, -0.45],
      [-0.58, 0, -0.58],
      [-0.58, 0, -0.58],
      [0.1, 0, -0.12],
    ]),
    qTrack('RightUpperArm', slTimes, [
      [0.42, 0, 0.35],
      [0.68, 0, 0.46],
      [0.68, 0, 0.46],
      [0.1, 0, 0.12],
    ]),
    qTrack('LeftLowerArm', slTimes, [
      [0.45, 0, 0],
      [0.38, 0, 0],
      [0.38, 0, 0],
      [0.85, 0, 0],
    ]),
    qTrack('RightLowerArm', slTimes, [
      [0.85, 0, 0],
      [1.05, 0, 0],
      [1.05, 0, 0],
      [0.85, 0, 0],
    ]),
  ]);

  // 9. GLIDING (soaring forward beneath unfurled temple glider wings)
  const gTimes = [0, 0.6, 1.2];
  const glidingClip = new THREE.AnimationClip('Gliding', 1.2, [
    posTrack('Hips', gTimes, [
      [0, HIPS_Y, 0],
      [0, HIPS_Y + 0.04, 0],
      [0, HIPS_Y, 0],
    ]),
    // Pitch torso forward (-X) under glider wings
    qTrack('Hips', gTimes, [
      [-0.58, 0, 0],
      [-0.54, 0, 0.03],
      [-0.58, 0, 0],
    ]),
    qTrack('Chest', gTimes, [
      [-0.22, 0, 0],
      [-0.2, 0, 0],
      [-0.22, 0, 0],
    ]),
    // Head lifts up (+X) to scan the temple canyon ahead
    qTrack('Neck', gTimes, [
      [0.24, 0, 0],
      [0.22, 0, 0],
      [0.24, 0, 0],
    ]),
    qTrack('Head', gTimes, [
      [0.46, 0, 0],
      [0.42, 0, 0],
      [0.46, 0, 0],
    ]),
    qTrack('LeftUpperArm', gTimes, [
      [1.65, 0, -0.58],
      [1.68, 0, -0.62],
      [1.65, 0, -0.58],
    ]),
    qTrack('RightUpperArm', gTimes, [
      [1.65, 0, 0.58],
      [1.68, 0, 0.62],
      [1.65, 0, 0.58],
    ]),
    qTrack('LeftLowerArm', gTimes, [
      [0.35, 0, 0],
      [0.32, 0, 0],
      [0.35, 0, 0],
    ]),
    qTrack('RightLowerArm', gTimes, [
      [0.35, 0, 0],
      [0.32, 0, 0],
      [0.35, 0, 0],
    ]),
    qTrack('LeftUpperLeg', gTimes, [
      [0.22, 0, -0.04],
      [0.16, 0, -0.05],
      [0.22, 0, -0.04],
    ]),
    qTrack('RightUpperLeg', gTimes, [
      [0.16, 0, 0.04],
      [0.22, 0, 0.05],
      [0.16, 0, 0.04],
    ]),
    qTrack('LeftLowerLeg', gTimes, [
      [-0.32, 0, 0],
      [-0.36, 0, 0],
      [-0.32, 0, 0],
    ]),
    qTrack('RightLowerLeg', gTimes, [
      [-0.36, 0, 0],
      [-0.32, 0, 0],
      [-0.36, 0, 0],
    ]),
  ]);

  // 10. COLLISION (heavy frontal impact knockback & stumble collapse)
  const cTimes = [0, 0.16, 0.44, 0.72];
  const collisionClip = new THREE.AnimationClip('Collision', 0.72, [
    posTrack('Hips', cTimes, [
      [0, HIPS_Y, 0],
      [0, HIPS_Y - 0.1, 0.18],
      [0, 0.52, 0.35],
      [0, 0.24, 0.45],
    ]),
    // Frontal impact snaps torso backward (+X) onto the stone floor
    qTrack('Hips', cTimes, [
      [0.12, 0, 0],
      [0.58, 0.18, 0.12],
      [1.1, 0.28, 0.16],
      [1.38, 0.3, 0.18],
    ]),
    qTrack('Spine', cTimes, [
      [0.1, 0, 0],
      [0.24, 0.1, 0],
      [0.16, 0.12, 0],
      [0.08, 0.12, 0],
    ]),
    qTrack('Head', cTimes, [
      [0.18, 0, 0],
      [0.38, 0.15, 0.1],
      [0.12, 0.2, 0.14],
      [-0.06, 0.2, 0.12],
    ]),
    qTrack('LeftUpperArm', cTimes, [
      [0.6, 0, -0.45],
      [1.25, 0, -0.85],
      [0.85, 0, -0.95],
      [0.45, 0, -0.85],
    ]),
    qTrack('RightUpperArm', cTimes, [
      [0.5, 0, 0.45],
      [1.15, 0, 0.82],
      [0.75, 0, 0.92],
      [0.35, 0, 0.82],
    ]),
    qTrack('LeftLowerArm', cTimes, [
      [0.7, 0, 0],
      [0.45, 0, 0],
      [0.55, 0, 0],
      [0.65, 0, 0],
    ]),
    qTrack('RightLowerArm', cTimes, [
      [0.65, 0, 0],
      [0.4, 0, 0],
      [0.5, 0, 0],
      [0.6, 0, 0],
    ]),
    qTrack('LeftUpperLeg', cTimes, [
      [0.18, 0, -0.06],
      [0.28, 0, -0.1],
      [0.12, 0, -0.12],
      [0.06, 0, -0.14],
    ]),
    qTrack('RightUpperLeg', cTimes, [
      [0.12, 0, 0.06],
      [0.18, 0, 0.1],
      [0.06, 0, 0.12],
      [0.02, 0, 0.14],
    ]),
    qTrack('LeftLowerLeg', cTimes, [
      [-0.45, 0, 0],
      [-0.95, 0, 0],
      [-1.05, 0, 0],
      [-0.75, 0, 0],
    ]),
    qTrack('RightLowerLeg', cTimes, [
      [-0.35, 0, 0],
      [-0.85, 0, 0],
      [-0.95, 0, 0],
      [-0.65, 0, 0],
    ]),
  ]);

  // 11. WALKING (1.05s natural upright human heel-toe stride & relaxed arm counter-swing)
  const wN = 8;
  const wDur = 1.05;
  const wTimes: number[] = [];
  for (let i = 0; i <= wN; i++) wTimes.push((i / wN) * wDur);
  const wHipsPos: [number, number, number][] = [];
  const wHipsRot: [number, number, number][] = [];
  const wSpineRot: [number, number, number][] = [];
  const wChestRot: [number, number, number][] = [];
  const wHeadRot: [number, number, number][] = [];
  const wLUA: [number, number, number][] = [];
  const wRUA: [number, number, number][] = [];
  const wLLA: [number, number, number][] = [];
  const wRLA: [number, number, number][] = [];
  const wLUL: [number, number, number][] = [];
  const wRUL: [number, number, number][] = [];
  const wLLL: [number, number, number][] = [];
  const wRLL: [number, number, number][] = [];
  const wLF: [number, number, number][] = [];
  const wRF: [number, number, number][] = [];
  const wCurls: number[] = [];

  for (let i = 0; i <= wN; i++) {
    const p = (i / wN) * Math.PI * 2;
    const s = Math.sin(p);
    const c = Math.cos(p);
    const bob = Math.abs(Math.cos(p));
    wHipsPos.push([s * 0.015, HIPS_Y - 0.02 + bob * 0.032, 0]);
    wHipsRot.push([-0.04, -s * 0.08, s * 0.03]);
    wSpineRot.push([-0.03, s * 0.07, -s * 0.02]);
    wChestRot.push([-0.02, s * 0.09, -s * 0.02]);
    wHeadRot.push([0.05, -s * 0.04, 0]);
    wLUL.push([s * 0.42 + 0.04, 0, -0.02]);
    wRUL.push([-s * 0.42 + 0.04, 0, 0.02]);
    wLLL.push([-Math.max(0.06, -c * 0.48 + 0.22), 0, 0]);
    wRLL.push([-Math.max(0.06, c * 0.48 + 0.22), 0, 0]);
    wLF.push([THREE.MathUtils.clamp(-s * 0.22 + c * 0.14, -0.26, 0.26), 0, 0]);
    wRF.push([THREE.MathUtils.clamp(s * 0.22 - c * 0.14, -0.26, 0.26), 0, 0]);
    wLUA.push([-s * 0.34 + 0.04, 0.02, -0.1]);
    wRUA.push([s * 0.34 + 0.04, -0.02, 0.1]);
    wLLA.push([0.28 + Math.max(0, -s) * 0.22, 0, 0.04]);
    wRLA.push([0.28 + Math.max(0, s) * 0.22, 0, -0.04]);
    wCurls.push(0.42);
  }

  const walkingClip = new THREE.AnimationClip('Walking', wDur, [
    posTrack('Hips', wTimes, wHipsPos),
    qTrack('Hips', wTimes, wHipsRot),
    qTrack('Spine', wTimes, wSpineRot),
    qTrack('Chest', wTimes, wChestRot),
    qTrack('Head', wTimes, wHeadRot),
    qTrack('LeftUpperArm', wTimes, wLUA),
    qTrack('RightUpperArm', wTimes, wRUA),
    qTrack('LeftLowerArm', wTimes, wLLA),
    qTrack('RightLowerArm', wTimes, wRLA),
    ...fingerCurlTracks('Left', wTimes, wCurls),
    ...fingerCurlTracks('Right', wTimes, wCurls),
    qTrack('LeftUpperLeg', wTimes, wLUL),
    qTrack('RightUpperLeg', wTimes, wRUL),
    qTrack('LeftLowerLeg', wTimes, wLLL),
    qTrack('RightLowerLeg', wTimes, wRLL),
    qTrack('LeftFoot', wTimes, wLF),
    qTrack('RightFoot', wTimes, wRF),
  ]);

  // 12. CROUCHING (athletic low tactical crouch with subtle breathing)
  const crTimes = [0, 0.9, 1.8];
  const crouchingClip = new THREE.AnimationClip('Crouching', 1.8, [
    posTrack('Hips', crTimes, [
      [0, 0.62, 0.04],
      [0, 0.605, 0.04],
      [0, 0.62, 0.04],
    ]),
    qTrack('Hips', crTimes, [
      [-0.36, 0.06, 0],
      [-0.38, 0.06, 0],
      [-0.36, 0.06, 0],
    ]),
    qTrack('Spine', crTimes, [
      [-0.28, -0.04, 0],
      [-0.3, -0.04, 0],
      [-0.28, -0.04, 0],
    ]),
    qTrack('Head', crTimes, [
      [0.48, 0, 0],
      [0.5, 0, 0],
      [0.48, 0, 0],
    ]),
    qTrack('LeftUpperLeg', crTimes, [
      [1.22, 0, -0.06],
      [1.25, 0, -0.06],
      [1.22, 0, -0.06],
    ]),
    qTrack('RightUpperLeg', crTimes, [
      [1.12, 0, 0.06],
      [1.15, 0, 0.06],
      [1.12, 0, 0.06],
    ]),
    qTrack('LeftLowerLeg', crTimes, [
      [-1.58, 0, 0],
      [-1.62, 0, 0],
      [-1.58, 0, 0],
    ]),
    qTrack('RightLowerLeg', crTimes, [
      [-1.52, 0, 0],
      [-1.56, 0, 0],
      [-1.52, 0, 0],
    ]),
    qTrack('LeftFoot', crTimes, [
      [0.42, 0, 0],
      [0.44, 0, 0],
      [0.42, 0, 0],
    ]),
    qTrack('RightFoot', crTimes, [
      [0.4, 0, 0],
      [0.42, 0, 0],
      [0.4, 0, 0],
    ]),
    qTrack('LeftUpperArm', crTimes, [
      [0.42, 0, -0.2],
      [0.45, 0, -0.22],
      [0.42, 0, -0.2],
    ]),
    qTrack('RightUpperArm', crTimes, [
      [0.36, 0, 0.2],
      [0.39, 0, 0.22],
      [0.36, 0, 0.2],
    ]),
    qTrack('LeftLowerArm', crTimes, [
      [1.12, 0, 0],
      [1.15, 0, 0],
      [1.12, 0, 0],
    ]),
    qTrack('RightLowerArm', crTimes, [
      [1.08, 0, 0],
      [1.12, 0, 0],
      [1.08, 0, 0],
    ]),
  ]);

  return {
    Idle: idleClip,
    Walking: walkingClip,
    Running: runningClip,
    Sprinting: sprintingClip,
    Jumping: jumpingClip,
    DoubleJump: doubleJumpClip,
    Falling: fallingClip,
    Landing: landingClip,
    Crouching: crouchingClip,
    Sliding: slidingClip,
    Gliding: glidingClip,
    Collision: collisionClip,
  };
}
