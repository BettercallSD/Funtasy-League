// Keyframed strikers for the recreated goals. Every joint is an offset in
// metres (x right, y up) from the ball at the instant of contact, so the boot
// is guaranteed to meet the ball. `at` is seconds relative to that instant.

export type Joint = [number, number];

export interface Pose {
  at: number;
  head: Joint;
  chest: Joint;
  hip: Joint;
  /** Kicking leg */
  knee: Joint;
  foot: Joint;
  /** Other leg */
  knee2: Joint;
  foot2: Joint;
  handL: Joint;
  handR: Joint;
}

const JOINTS = [
  "head",
  "chest",
  "hip",
  "knee",
  "foot",
  "knee2",
  "foot2",
  "handL",
  "handR",
] as const;

export function poseAt(poses: Pose[], t: number): Pose {
  const next = poses.findIndex((pose) => pose.at >= t);
  if (next === 0) return poses[0];
  if (next === -1) return poses[poses.length - 1];
  const a = poses[next - 1];
  const b = poses[next];
  const u = (t - a.at) / (b.at - a.at);
  const out = { at: t } as Pose;
  for (const joint of JOINTS) {
    out[joint] = [
      a[joint][0] + (b[joint][0] - a[joint][0]) * u,
      a[joint][1] + (b[joint][1] - a[joint][1]) * u,
    ];
  }
  return out;
}

// Back to goal, ball looping over: jump, scissor, strike it above his own head.
// Ball is 2.05m up, so the ground is at y = -2.05.
export const BICYCLE_POSES: Pose[] = [
  {
    at: -0.8,
    head: [-0.2, -0.25],
    chest: [-0.17, -0.6],
    hip: [-0.12, -1.1],
    knee: [0.04, -1.58],
    foot: [0.08, -2.05],
    knee2: [-0.24, -1.56],
    foot2: [-0.34, -2.05],
    handL: [-0.65, -0.85],
    handR: [0.3, -0.9],
  },
  {
    at: -0.42,
    head: [-0.4, -0.55],
    chest: [-0.3, -0.85],
    hip: [-0.12, -1.3],
    knee: [0.22, -1.55],
    foot: [0.1, -2.0],
    knee2: [-0.3, -1.6],
    foot2: [-0.2, -2.05],
    handL: [-0.85, -1.05],
    handR: [0.35, -0.75],
  },
  {
    at: -0.18,
    head: [-0.95, -0.85],
    chest: [-0.66, -0.9],
    hip: [-0.2, -0.95],
    knee: [-0.05, -1.35],
    foot: [0.3, -1.65],
    knee2: [0.15, -0.55],
    foot2: [0.42, -0.2],
    handL: [-1.3, -0.5],
    handR: [-0.3, -1.45],
  },
  {
    at: 0,
    head: [-1.12, -1.2],
    chest: [-0.78, -1.05],
    hip: [-0.34, -0.82],
    knee: [-0.22, -0.4],
    foot: [-0.08, -0.06],
    knee2: [0.12, -0.9],
    foot2: [0.4, -1.28],
    handL: [-1.45, -0.72],
    handR: [-0.62, -1.68],
  },
  {
    at: 0.22,
    head: [-1.14, -1.55],
    chest: [-0.8, -1.42],
    hip: [-0.32, -1.2],
    knee: [0.02, -0.82],
    foot: [0.34, -0.55],
    knee2: [0.06, -1.32],
    foot2: [0.42, -1.6],
    handL: [-1.45, -1.9],
    handR: [-0.5, -2.0],
  },
  {
    at: 0.55,
    head: [-1.2, -1.86],
    chest: [-0.8, -1.86],
    hip: [-0.25, -1.86],
    knee: [0.1, -1.55],
    foot: [0.45, -1.78],
    knee2: [0.18, -1.72],
    foot2: [0.62, -1.95],
    handL: [-1.35, -2.0],
    handR: [-0.35, -2.02],
  },
];

// Angled run-up, arm flung wide, right boot wraps round a dead ball (0.16m up).
export const FREE_KICK_POSES: Pose[] = [
  {
    at: -0.9,
    head: [-1.75, 1.6],
    chest: [-1.7, 1.2],
    hip: [-1.66, 0.75],
    knee: [-1.95, 0.42],
    foot: [-2.15, 0.1],
    knee2: [-1.35, 0.4],
    foot2: [-1.3, -0.12],
    handL: [-2.2, 0.85],
    handR: [-1.2, 0.95],
  },
  {
    at: -0.45,
    head: [-1.1, 1.58],
    chest: [-1.08, 1.18],
    hip: [-1.0, 0.73],
    knee: [-0.7, 0.42],
    foot: [-0.72, -0.1],
    knee2: [-1.25, 0.4],
    foot2: [-1.55, 0.1],
    handL: [-1.6, 0.95],
    handR: [-0.55, 0.9],
  },
  {
    at: -0.16,
    head: [-0.78, 1.52],
    chest: [-0.72, 1.14],
    hip: [-0.55, 0.74],
    knee: [-0.85, 0.42],
    foot: [-1.22, 0.66],
    knee2: [-0.45, 0.34],
    foot2: [-0.42, -0.14],
    handL: [-1.45, 1.35],
    handR: [-0.05, 1.05],
  },
  {
    at: 0,
    head: [-0.88, 1.5],
    chest: [-0.72, 1.14],
    hip: [-0.46, 0.72],
    knee: [-0.22, 0.4],
    foot: [-0.09, 0.0],
    knee2: [-0.5, 0.33],
    foot2: [-0.45, -0.14],
    handL: [-1.55, 1.3],
    handR: [-0.1, 0.95],
  },
  {
    at: 0.3,
    head: [-0.95, 1.55],
    chest: [-0.72, 1.2],
    hip: [-0.45, 0.8],
    knee: [-0.12, 0.85],
    foot: [-0.55, 0.95],
    knee2: [-0.48, 0.36],
    foot2: [-0.45, -0.14],
    handL: [-1.45, 1.05],
    handR: [0.1, 1.2],
  },
];

// Leaning away from a dropping ball, half-volley with the outside of the boot.
// Ball is 0.45m up.
export const HALF_VOLLEY_POSES: Pose[] = [
  {
    at: -0.8,
    head: [1.7, 1.3],
    chest: [1.62, 0.9],
    hip: [1.55, 0.45],
    knee: [1.8, 0.05],
    foot: [2.0, -0.3],
    knee2: [1.3, 0.05],
    foot2: [1.2, -0.45],
    handL: [1.1, 0.65],
    handR: [2.1, 0.6],
  },
  {
    at: -0.18,
    head: [0.85, 1.25],
    chest: [0.72, 0.88],
    hip: [0.5, 0.45],
    knee: [0.82, 0.12],
    foot: [1.15, 0.28],
    knee2: [0.42, 0.0],
    foot2: [0.45, -0.45],
    handL: [0.0, 1.15],
    handR: [1.45, 0.95],
  },
  {
    at: 0,
    head: [0.95, 1.2],
    chest: [0.72, 0.86],
    hip: [0.38, 0.46],
    knee: [0.22, 0.16],
    foot: [0.09, -0.02],
    knee2: [0.5, 0.0],
    foot2: [0.52, -0.45],
    handL: [0.0, 1.1],
    handR: [1.55, 0.85],
  },
  {
    at: 0.28,
    head: [0.8, 1.28],
    chest: [0.6, 0.93],
    hip: [0.3, 0.55],
    knee: [-0.12, 0.45],
    foot: [-0.55, 0.52],
    knee2: [0.44, 0.06],
    foot2: [0.5, -0.4],
    handL: [-0.05, 0.8],
    handR: [1.4, 1.15],
  },
];

export type Celebration =
  "shirt-whirl" | "knee-slide" | "aeroplane" | "fist-pump" | "shrug" | "hands-on-head";

/** Celebration pose `t` seconds in. Joints are metres from the spot on the turf under him. */
export function celebrationPose(kind: Celebration, t: number): Pose {
  const pose: Pose = {
    at: t,
    head: [0, 1.76],
    chest: [0, 1.38],
    hip: [0, 0.95],
    knee: [0.15, 0.52],
    foot: [0.18, 0.06],
    knee2: [-0.15, 0.52],
    foot2: [-0.18, 0.06],
    handL: [-0.42, 0.95],
    handR: [0.42, 0.95],
  };
  const stride = Math.sin(t * 13);
  const run = () => {
    pose.knee = [0.15, 0.52 + Math.max(0, stride) * 0.25];
    pose.foot = [0.18, 0.06 + Math.max(0, stride) * 0.38];
    pose.knee2 = [-0.15, 0.52 + Math.max(0, -stride) * 0.25];
    pose.foot2 = [-0.18, 0.06 + Math.max(0, -stride) * 0.38];
  };

  if (kind === "shirt-whirl") {
    // Shirt off, swinging it over his head.
    run();
    pose.handR = [0.35 + Math.cos(t * 11) * 0.38, 2.15 + Math.sin(t * 11) * 0.22];
    pose.handL = [-0.8, 1.55];
  } else if (kind === "knee-slide") {
    const slide = -1.4 * Math.exp(-t * 2.6);
    pose.head = [slide, 1.34];
    pose.chest = [slide, 0.98];
    pose.hip = [slide, 0.55];
    pose.knee = [slide + 0.22, 0.08];
    pose.foot = [slide + 0.45, 0.2];
    pose.knee2 = [slide - 0.22, 0.08];
    pose.foot2 = [slide - 0.45, 0.2];
    pose.handL = [slide - 0.85, 1.45];
    pose.handR = [slide + 0.85, 1.45];
  } else if (kind === "aeroplane") {
    run();
    const bank = Math.sin(t * 4) * 0.3;
    pose.handL = [-0.95, 1.38 + bank];
    pose.handR = [0.95, 1.38 - bank];
  } else if (kind === "fist-pump") {
    const hop = Math.abs(Math.sin(t * 7)) * 0.32;
    pose.handR = [0.34, 2.1];
    pose.handL = [-0.34, 1.12];
    for (const key of [
      "head",
      "chest",
      "hip",
      "knee",
      "knee2",
      "foot",
      "foot2",
      "handL",
      "handR",
    ] as const) {
      pose[key] = [pose[key][0], pose[key][1] + hop];
    }
  } else if (kind === "shrug") {
    const lift = Math.abs(Math.sin(t * 4)) * 0.1;
    pose.handL = [-0.66, 1.22 + lift];
    pose.handR = [0.66, 1.22 + lift];
    pose.head = [0.07, 1.74];
  } else {
    pose.head = [0, 1.66];
    pose.handL = [-0.17, 1.82];
    pose.handR = [0.17, 1.82];
  }
  return pose;
}
