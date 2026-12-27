"use client";

import { useEffect, useRef, useState } from "react";
import type { RarityTierName } from "@/lib/rare/scoring";
import { playShotFoley } from "@/lib/rare/crowd-sound";
import {
  BICYCLE_POSES,
  celebrationPose,
  type Celebration,
  FREE_KICK_POSES,
  HALF_VOLLEY_POSES,
  poseAt,
  type Pose,
} from "@/components/goal-striker-poses";
import { TIER_LABELS } from "@/lib/rare/scoring";

// Handcrafted behind-the-ball broadcast penalty-cam animation on a DPR-scaled
// HTML5 canvas. Designed like a real indie arcade football game:
//  - LEGENDARY (Worldie): iconic overhead bicycle kick from distance over a
//    stranded backpedaling keeper and 3 scrambling defenders on the goal line
//  - DEEP_CUT (Screamer): laser rocket past a late-sliding defender, keeper frozen
//  - RARE (Curler): whipped banana bend around a 2-man defensive wall
//  - COMMON (Post & In): clangs off the inside of the post with sparks
//  - CROWD (Tap-in): slow grass roller past a collapsing keeper
//  - MISS (Skied It): open-goal sitter blazed into Row Z
//  - Dynamic follow camera, worn goalmouth turf, floodlight pylons, two-tier
//    roof canopy, deformable white nylon net mesh, and TV broadcast replay sting

// Every finish gets its own celebration.
/** Printed across the back of our players' shirts. */
const SHIRT_NAME = "WORLDIE";

const CELEBRATIONS: Record<RarityTierName | "NONE" | "MISS", Celebration> = {
  LEGENDARY: "shirt-whirl",
  RARE: "knee-slide",
  DEEP_CUT: "aeroplane",
  COMMON: "fist-pump",
  NONE: "fist-pump",
  CROWD: "shrug",
  MISS: "hands-on-head",
};

export type SceneOutcome = RarityTierName | "NONE" | "MISS";

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface DefenderState {
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  delay: number;
  action: "sprint" | "dive" | "jump" | "slide" | "wall";
  diveDir?: number;
  /** Wears the striker's kit instead of the opposition's. */
  mate?: boolean;
}

interface ShotConfig {
  title: string;
  meta: string;
  accent: string;
  /** Anticipation / setup before boot connects with ball (seconds) */
  runupDur: number;
  /** Flight time from boot contact to goal line / post / crossbar (seconds) */
  flightDur: number;
  /** Post-contact bounce/settle duration */
  afterDur: number;
  /** Impact hit-stop freeze (seconds) */
  hitStop: number;
  /** Camera recoil amplitude (px) */
  shake: number;
  /** Net wave power (0..1.4) */
  netPower: number;
  /** Subtle target corner reticle (0=none, 1=top-left, 2=top-right) */
  reticle: 0 | 1 | 2;
  /** Camera flash frequency in stands on impact (0..1) */
  crowdFlash: number;
  trailRgb: string;
  trailAlpha: number;
  /** Crowd audio level: 0 = groan, 1..5 = roar */
  crowdLevel: number;
  power: number;
  isMiss?: boolean;
  /** Uses the iconic overhead bicycle kick setup */
  bicycleKick?: boolean;
  /** Starting camera distance/height overrides */
  camBaseZ?: number;
  camBaseY?: number;
  /** Exact woodwork hit point if this shot clips the post */
  postHit?: Vec3;
  spin: number;
  camLeadX: number;
  /** Defenders on the pitch (wall, closing slide, goal-line scramble) */
  defenders: DefenderState[];
  keeper: {
    startX: number;
    startZ?: number;
    targetX: number;
    targetZ?: number;
    jumpY: number;
    tilt: number;
    delay: number;
    frozen?: boolean;
    headTurn?: number;
    collapse?: boolean;
    backpedal?: boolean;
    hidden?: boolean;
    /** Holds (or backpedals) first, then throws himself at it this far into the flight. */
    lateDive?: number;
  };
  /** Where the ball is struck, if not the penalty spot. */
  spot?: Vec3;
  /** Recreated goals use a keyframed striker whose boot meets the ball. */
  poses?: Pose[];
  kit?: {
    jersey: string;
    shorts: string;
    trim: string;
    skin: string;
    hair: string;
    number: string;
  };
  defenderKit?: { jersey: string; shade: string; shorts: string };
  /** Camera holds `start` until the strike, then travels to `end`. */
  camera?: { start: Vec3; end: Vec3; rate: number };
  /** Pre-kick ball feed (e.g. falling lob for bicycle kick) */
  setupBallAt?: (p: number) => Vec3;
  /** Ball 3D path during flight (u in 0..1) */
  ballAt: (u: number) => Vec3;
  /** Ball 3D path after line/post/bar (v in 0..1) */
  afterAt: (v: number) => Vec3;
}

function cubicBezier(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const mt = 1 - t;
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
}

// FIFA-proportioned pitch geometry (meters)
const GOAL_W = 7.32;
const GOAL_HALF_W = GOAL_W / 2;
const GOAL_H = 2.44;
const GOAL_DEPTH = 2.15;
const SPOT_Z = 8.4;
const BALL_R = 0.16;

const BICYCLE_SPOT: Vec3 = { x: -1.45, y: 2.05, z: 24 };
const FREE_KICK_SPOT: Vec3 = { x: -0.9, y: BALL_R, z: 20 };
const VOLLEY_SPOT: Vec3 = { x: 2.3, y: 0.45, z: 16 };

const SHOTS: Record<SceneOutcome, ShotConfig> = {
  // Zlatan, Sweden v England 2012: back to goal from distance, overhead, into
  // the top corner with the keeper scrambling back and defenders sliding.
  LEGENDARY: {
    title: "BICYCLE KICK",
    meta: "THE ZLATAN · FROM 26 YARDS OUT",
    accent: "#eab308",
    runupDur: 0.8,
    flightDur: 1.6,
    afterDur: 0.6,
    hitStop: 0.1,
    shake: 9,
    netPower: 1.4,
    reticle: 2,
    crowdFlash: 1,
    trailRgb: "234, 179, 8",
    trailAlpha: 0.5,
    crowdLevel: 5,
    power: 1.2,
    bicycleKick: true,
    spot: BICYCLE_SPOT,
    poses: BICYCLE_POSES,
    kit: {
      jersey: "#facc15",
      shorts: "#1d4ed8",
      trim: "#1d4ed8",
      skin: "#dfb292",
      hair: "#1c1410",
      number: "10",
    },
    defenderKit: { jersey: "#f8fafc", shade: "#cbd5e1", shorts: "#1e293b" },
    // Tight on him for the strike, then pull right out to watch it drop in.
    camera: { start: { x: -0.8, y: 4, z: 40 }, end: { x: 1.2, y: 2.2, z: 13.5 }, rate: 1.8 },
    camBaseZ: 13.5,
    camBaseY: 2.2,
    spin: 28,
    camLeadX: 0,
    // A packed box: both teams scattered between him and the goal.
    defenders: (
      [
        [0.9, 3.2, 2.6, 0.4, "slide"],
        [-1.0, 6.5, 0.4, 2.4, "sprint"],
        [-4.6, 9, -3.4, 6.5, "sprint"],
        [5.2, 10, 4.6, 7.5, "jump"],
        [-2.2, 13, -1.6, 10.5, "jump"],
        [5.6, 15, 4.4, 12, "sprint"],
        [-6.2, 16, -5, 13.5, "sprint"],
        [1.6, 17, 1.0, 14.5, "wall"],
        [-4.0, 19, -3.2, 17.5, "wall"],
        [3.4, 19.5, 2.8, 18, "sprint"],
      ] as const
    ).map(([startX, startZ, endX, endZ, action], i): DefenderState => ({
      startX,
      startZ,
      endX,
      endZ,
      action,
      delay: 0.1 + (i % 3) * 0.08,
      diveDir: 1,
      mate: i % 3 === 2,
    })),
    keeper: {
      startX: -0.2,
      startZ: 6.0,
      targetX: 2.15,
      targetZ: 0.7,
      jumpY: 1.35,
      tilt: 1.0,
      delay: 0,
      backpedal: true,
      lateDive: 0.58,
    },
    setupBallAt: (p) => ({
      x: cubicBezier(2.6, 0.8, -0.7, BICYCLE_SPOT.x, p),
      y: cubicBezier(4.9, 3.95, 2.75, BICYCLE_SPOT.y, p),
      z: cubicBezier(
        BICYCLE_SPOT.z + 0.8,
        BICYCLE_SPOT.z + 0.5,
        BICYCLE_SPOT.z + 0.2,
        BICYCLE_SPOT.z,
        p,
      ),
    }),
    ballAt: (u) => ({
      x: cubicBezier(BICYCLE_SPOT.x, 0.2, 2.2, 3.2, u),
      y: cubicBezier(BICYCLE_SPOT.y, 6.8, 5.6, 2.14, u),
      z: BICYCLE_SPOT.z * (1 - u),
    }),
    afterAt: (v) => {
      const e = 1 - Math.pow(1 - v, 3);
      return { x: 3.2 + e * 0.2, y: Math.max(0.16, 2.14 - v * v * 1.55), z: -e * 1.65 };
    },
  },

  // Pavard, France v Argentina 2018: half-volley with the outside of the boot,
  // slicing away from the keeper into the far top corner.
  DEEP_CUT: {
    title: "SCREAMER",
    meta: "THE PAVARD · FRANCE v ARGENTINA 2018",
    accent: "#22c58b",
    runupDur: 0.8,
    flightDur: 0.66,
    afterDur: 0.45,
    hitStop: 0.08,
    shake: 8.5,
    netPower: 1.3,
    reticle: 1,
    crowdFlash: 0.8,
    trailRgb: "34, 197, 139",
    trailAlpha: 0.5,
    crowdLevel: 4,
    power: 1.15,
    spot: VOLLEY_SPOT,
    poses: HALF_VOLLEY_POSES,
    kit: {
      jersey: "#1e3a8a",
      shorts: "#f8fafc",
      trim: "#f8fafc",
      skin: "#dfb292",
      hair: "#3b2a1a",
      number: "2",
    },
    defenderKit: { jersey: "#7dd3fc", shade: "#e0f2fe", shorts: "#0f172a" },
    camera: { start: { x: 1.6, y: 1.6, z: 22.4 }, end: { x: -1.2, y: 1.8, z: 13.5 }, rate: 2.6 },
    camBaseZ: 23,
    camBaseY: 1.9,
    spin: 34,
    camLeadX: 0,
    defenders: [
      { startX: 0.6, startZ: 11.5, endX: 1.4, endZ: 13.2, delay: 0, action: "slide", diveDir: 1 },
      { startX: -2.2, startZ: 4.5, endX: -1.6, endZ: 3.2, delay: 0.2, action: "sprint" },
    ],
    keeper: {
      startX: 0.3,
      targetX: -2.1,
      jumpY: 1.0,
      tilt: -1.05,
      delay: 0.22,
    },
    // The cross bouncing across the box to meet him.
    setupBallAt: (p) => ({
      x: -5.5 + (VOLLEY_SPOT.x + 5.5) * p,
      y: VOLLEY_SPOT.y + Math.abs(Math.sin((1 - p) * Math.PI * 1.5)) * 1.5 * (1 - p * 0.5),
      z: 14 + (VOLLEY_SPOT.z - 14) * p,
    }),
    ballAt: (u) => ({
      x: cubicBezier(VOLLEY_SPOT.x, 0.4, -2.4, -3.22, u),
      y: cubicBezier(VOLLEY_SPOT.y, 1.7, 2.75, 2.12, u),
      z: VOLLEY_SPOT.z * (1 - u),
    }),
    afterAt: (v) => {
      const e = 1 - Math.pow(1 - v, 3);
      return { x: -3.22 - e * 0.18, y: Math.max(0.16, 2.12 - v * v * 1.5), z: -e * 1.72 };
    },
  },

  // Beckham, England v Greece 2001: right foot, up and over the wall, dipping
  // into the top-left corner.
  RARE: {
    title: "CURLER",
    meta: "THE BECKHAM · ENGLAND v GREECE 2001",
    accent: "#60a5fa",
    runupDur: 0.9,
    flightDur: 1.15,
    afterDur: 0.5,
    hitStop: 0.07,
    shake: 6,
    netPower: 1.1,
    reticle: 1,
    crowdFlash: 0.6,
    trailRgb: "147, 197, 253",
    trailAlpha: 0.45,
    crowdLevel: 3,
    power: 0.9,
    spot: FREE_KICK_SPOT,
    poses: FREE_KICK_POSES,
    kit: {
      jersey: "#f8fafc",
      shorts: "#f8fafc",
      trim: "#dc2626",
      skin: "#dfb292",
      hair: "#d6b45a",
      number: "7",
    },
    defenderKit: { jersey: "#2563eb", shade: "#1d4ed8", shorts: "#2563eb" },
    camera: { start: { x: -1.6, y: 2.1, z: 27 }, end: { x: -1.3, y: 1.9, z: 13.5 }, rate: 1.8 },
    camBaseZ: 22.4,
    camBaseY: 2.0,
    spin: 24,
    camLeadX: 0,
    defenders: [-1.9, -1.35, -0.8, -0.25].map((x): DefenderState => ({
      startX: x,
      startZ: 11,
      endX: x,
      endZ: 11,
      delay: 0.1,
      action: "wall",
    })),
    keeper: {
      startX: 0.9,
      targetX: -1.7,
      jumpY: 0.7,
      tilt: -0.9,
      delay: 0,
      lateDive: 0.55,
    },
    ballAt: (u) => ({
      x: cubicBezier(FREE_KICK_SPOT.x, 1.1, -1.3, -3.18, u),
      y: cubicBezier(BALL_R, 3.3, 3.85, 2.12, u),
      z: FREE_KICK_SPOT.z * (1 - u),
    }),
    afterAt: (v) => {
      const e = 1 - Math.pow(1 - v, 2.6);
      return { x: -3.18 - e * 0.2, y: Math.max(0.16, 2.12 - v * v * 1.5), z: -e * 1.55 };
    },
  },

  // Scrappy finish off the inside of the left post
  COMMON: {
    title: "POST & IN",
    meta: "WOODWORK · OVER THE LINE",
    accent: "#f59e0b",
    runupDur: 0.24,
    flightDur: 0.58,
    afterDur: 0.62,
    hitStop: 0.04,
    shake: 4.5,
    netPower: 0.65,
    reticle: 0,
    crowdFlash: 0.18,
    trailRgb: "226, 232, 240",
    trailAlpha: 0.26,
    crowdLevel: 2,
    power: 0.72,
    spin: 16,
    camLeadX: -0.65,
    postHit: { x: -3.52, y: 0.74, z: 0 },
    defenders: [],
    keeper: {
      startX: 0,
      targetX: 1.55,
      jumpY: 0.12,
      tilt: 1.0,
      delay: 0.16,
    },
    ballAt: (u) => ({
      x: cubicBezier(0, -1.2, -2.85, -3.52, u),
      y: cubicBezier(0.16, 0.92, 1.12, 0.74, u),
      z: SPOT_Z * (1 - u),
    }),
    afterAt: (v) => {
      const bounceY = Math.abs(Math.sin(v * Math.PI * 1.7)) * (1 - v) * 0.52;
      return {
        x: -3.52 + v * 1.5,
        y: 0.16 + bounceY + (1 - Math.min(1, v * 2.2)) * 0.56,
        z: -v * 1.28,
      };
    },
  },

  // Lazy daisy-cutter trickling past a wrong-footed keeper
  CROWD: {
    title: "TAP-IN",
    meta: "18 KM/H · EVERYONE SCORES",
    accent: "#94a3b8",
    runupDur: 0.22,
    flightDur: 1.28,
    afterDur: 0.45,
    hitStop: 0,
    shake: 1.0,
    netPower: 0.3,
    reticle: 0,
    crowdFlash: 0,
    trailRgb: "226, 232, 240",
    trailAlpha: 0.14,
    crowdLevel: 1,
    power: 0.3,
    spin: 7,
    camLeadX: 0.25,
    defenders: [],
    keeper: {
      startX: 0,
      targetX: -1.15,
      jumpY: 0,
      tilt: -1.32,
      delay: 0.24,
      collapse: true,
    },
    ballAt: (u) => {
      const e = 1 - Math.pow(1 - u, 1.35);
      return {
        x: e * 1.15,
        y: 0.16,
        z: SPOT_Z * (1 - e),
      };
    },
    afterAt: (v) => {
      const e = 1 - Math.pow(1 - v, 2);
      return {
        x: 1.15 + e * 0.18,
        y: 0.16,
        z: -e * 0.92,
      };
    },
  },

  // Clean finish when rarity is pending
  NONE: {
    title: "GOAL",
    meta: "LOCKED IN · PENDING RARITY",
    accent: "#e2e8f0",
    runupDur: 0.24,
    flightDur: 0.72,
    afterDur: 0.48,
    hitStop: 0.035,
    shake: 3.5,
    netPower: 0.85,
    reticle: 0,
    crowdFlash: 0.18,
    trailRgb: "226, 232, 240",
    trailAlpha: 0.26,
    crowdLevel: 2,
    power: 0.78,
    spin: 18,
    camLeadX: -0.5,
    defenders: [],
    keeper: {
      startX: 0,
      targetX: 1.25,
      jumpY: 0.24,
      tilt: 0.82,
      delay: 0.18,
    },
    ballAt: (u) => ({
      x: cubicBezier(0, -1.8, -2.55, -2.28, u),
      y: cubicBezier(0.16, 1.65, 1.82, 1.44, u),
      z: SPOT_Z * (1 - u),
    }),
    afterAt: (v) => {
      const e = 1 - Math.pow(1 - v, 2.5);
      return {
        x: -2.28 - e * 0.14,
        y: Math.max(0.16, 1.44 - v * v * 1.05),
        z: -e * 1.38,
      };
    },
  },

  // Open-goal sitter blazed high over the crossbar into Row Z
  MISS: {
    title: "SKIED IT",
    meta: "OPEN GOAL · ROW Z",
    accent: "#ef4444",
    runupDur: 0.26,
    flightDur: 0.56,
    afterDur: 0.65,
    hitStop: 0,
    shake: 3.8,
    netPower: 0,
    reticle: 0,
    crowdFlash: 0,
    trailRgb: "248, 113, 113",
    trailAlpha: 0.28,
    crowdLevel: 0,
    power: 1.0,
    isMiss: true,
    spin: 34,
    camLeadX: 0.4,
    defenders: [],
    keeper: {
      startX: 2.8,
      targetX: 3.0,
      jumpY: 0,
      tilt: 0,
      delay: 1,
      hidden: true,
    },
    ballAt: (u) => ({
      x: cubicBezier(0, 0.35, 0.9, 1.32, u),
      y: cubicBezier(0.16, 1.85, 3.15, 4.05, u),
      z: SPOT_Z * (1 - u),
    }),
    afterAt: (v) => ({
      x: 1.32 + v * 1.5,
      y: 4.05 + v * 2.5,
      z: -v * 6.5,
    }),
  },
};

/** Crowd sound cue synced to the exact goal/post/crossbar impact moment. */
export function crowdCue(outcome: SceneOutcome): { level: number; delaySeconds: number } {
  const shot = SHOTS[outcome];
  const extra = shot.postHit ? 0.24 : 0;
  // Recreated goals add a little slow motion and freeze at the strike.
  const slow = shot.poses ? 0.24 : 0;
  return { level: shot.crowdLevel, delaySeconds: shot.runupDur + shot.flightDur + extra + slow };
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
  kind: "turf" | "chalk" | "spark";
}

interface CrowdHead {
  nx: number;
  row: number;
  shade: string;
  flashSeed: number;
  swayPhase: number;
}

function generateCrowd(): CrowdHead[] {
  const heads: CrowdHead[] = [];
  let s = 4207;
  const rand = () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
  const palette = ["#161f2e", "#1e293b", "#243044", "#2a3548", "#334155", "#1c2738"];
  for (let row = 0; row < 6; row++) {
    const count = 44 + row * 4;
    for (let i = 0; i < count; i++) {
      heads.push({
        nx: (i + (rand() - 0.5) * 0.65) / count,
        row,
        shade: palette[Math.floor(rand() * palette.length)],
        flashSeed: rand(),
        swayPhase: rand() * Math.PI * 2,
      });
    }
  }
  return heads;
}

const CROWD_HEADS = generateCrowd();

function createTurfPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (typeof document === "undefined") return null;
  const tile = document.createElement("canvas");
  tile.width = 64;
  tile.height = 64;
  const tctx = tile.getContext("2d");
  if (!tctx) return null;
  let s = 9182;
  const rand = () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 240; i++) {
    const x = rand() * 64;
    const y = rand() * 64;
    tctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.028)" : "rgba(0,0,0,0.055)";
    tctx.fillRect(x, y, 1.5, 2 + rand() * 2);
  }
  return ctx.createPattern(tile, "repeat");
}

const TIER_LABELS_BY_OUTCOME: Record<SceneOutcome, string> = {
  ...TIER_LABELS,
  NONE: "Goal",
  MISS: "Missed",
};

export function GoalScene({
  tier,
  points,
  backdrop = false,
}: {
  tier: SceneOutcome | null;
  points?: number;
  /** A still, full-size stadium behind the question card: no replay, no captions. */
  backdrop?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [playNonce, setPlayNonce] = useState(0);

  const shotKey: SceneOutcome = tier ?? "NONE";
  const shot = SHOTS[shotKey];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const turfPattern = createTurfPattern(ctx);
    const still =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // A backdrop never leaves the moment before the kick.
    const prefersReduced = still && !backdrop;

    let rafId = 0;
    let width = 560;
    let height = 350;

    function resize() {
      if (!canvas || !ctx) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      width = rect.width;
      height = rect.height;
      // Render small and scale up unsmoothed: chunky retro pixels.
      const dpr = Math.min(1, (backdrop ? 480 : 280) / width);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();

    const observer = new ResizeObserver(() => {
      resize();
      // Resizing clears the canvas, and a still backdrop has no next frame.
      if (backdrop) rafId = requestAnimationFrame(frame);
    });
    observer.observe(canvas);

    const baseCamZ = shot.camBaseZ ?? 16.5;
    const baseCamY = shot.camBaseY ?? 1.68;
    let camX = shot.camera?.start.x ?? 0;
    let camY = shot.camera?.start.y ?? baseCamY;
    let camZ = shot.camera?.start.z ?? baseCamZ;

    function project(p: Vec3) {
      const focal = width * (shot.bicycleKick ? 1.12 : 1.15);
      const horizonY = height * (shot.bicycleKick ? 0.43 : 0.42);
      const dz = Math.max(0.5, camZ - p.z);
      const scale = focal / dz;
      return {
        x: width / 2 + (p.x - camX) * scale,
        y: horizonY - (p.y - camY) * scale,
        scale,
      };
    }

    const trail: Array<{ x: number; y: number; r: number }> = [];
    const particles: Particle[] = [];

    let netImpactX = 0;
    let netImpactY = 1.2;
    let netEnergy = 0;
    let netTime = 0;
    let postShake = 0;
    let screenShake = 0;
    let impactFlash = 0;
    let hudProgress = 0;

    let kicked = false;
    let landed = false;
    let hitPost = false;
    let hitGoal = false;
    let hitStopLeft = 0;
    const totalSim = shot.runupDur + shot.flightDur + shot.afterDur + 3.2;
    let simTime = prefersReduced ? totalSim : 0;
    let lastTs = performance.now();

    function spawnContactBurst(worldPos: Vec3, power: number, inAir = false) {
      const p = project(worldPos);
      const count = Math.round((inAir ? 20 : 16) * Math.max(0.4, power));
      for (let i = 0; i < count; i++) {
        if (inAir) {
          const a = Math.random() * Math.PI * 2;
          const spd = 45 + Math.random() * 145;
          particles.push({
            x: p.x,
            y: p.y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            life: 0,
            maxLife: 0.25 + Math.random() * 0.22,
            size: 1.5 + Math.random() * 2,
            color: i % 2 === 0 ? "#fef3c7" : "#ffffff",
            gravity: 160,
            kind: "spark",
          });
        } else {
          const spread = (Math.random() - 0.5) * 1.6;
          const speed = 35 + Math.random() * 115 * power;
          const isChalk = i % 3 === 0;
          particles.push({
            x: p.x + (Math.random() - 0.5) * 16,
            y: p.y + (Math.random() - 0.5) * 4,
            vx: spread * speed,
            vy: -25 - Math.random() * 75 * power,
            life: 0,
            maxLife: isChalk ? 0.45 + Math.random() * 0.25 : 0.35 + Math.random() * 0.3,
            size: isChalk ? 2.5 + Math.random() * 3.5 : 1.5 + Math.random() * 2.5,
            color: isChalk ? "rgba(241,245,249,0.45)" : i % 2 === 0 ? "#166534" : "#22c58b",
            gravity: isChalk ? 90 : 280,
            kind: isChalk ? "chalk" : "turf",
          });
        }
      }
    }

    function spawnPostSparks(pos: Vec3) {
      const p = project(pos);
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 170;
        particles.push({
          x: p.x,
          y: p.y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 35,
          life: 0,
          maxLife: 0.24 + Math.random() * 0.22,
          size: 1.5 + Math.random() * 1.5,
          color: i % 2 === 0 ? "#fef3c7" : "#f8fafc",
          gravity: 340,
          kind: "spark",
        });
      }
    }

    function spawnGoalChalk(pos: Vec3) {
      const p = project(pos);
      const count = shotKey === "LEGENDARY" ? 18 : shotKey === "DEEP_CUT" ? 14 : 7;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 25 + Math.random() * 90;
        particles.push({
          x: p.x,
          y: p.y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 15,
          life: 0,
          maxLife: 0.4 + Math.random() * 0.35,
          size: 2.5 + Math.random() * 4,
          color: "rgba(241, 245, 249, 0.36)",
          gravity: 65,
          kind: "chalk",
        });
      }
    }

    function drawStadium(t: number, excite: number) {
      if (!ctx) return;
      const horizonY = height * (shot.bicycleKick ? 0.43 : 0.42);

      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, "#070b12");
      sky.addColorStop(0.6, "#0d1524");
      sky.addColorStop(1, "#162235");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, horizonY + 14);

      const mist = ctx.createRadialGradient(
        width / 2 - camX * 14,
        horizonY - 10,
        10,
        width / 2 - camX * 14,
        horizonY - 10,
        width * 0.65,
      );
      mist.addColorStop(0, "rgba(186, 210, 245, 0.09)");
      mist.addColorStop(1, "transparent");
      ctx.fillStyle = mist;
      ctx.fillRect(0, 0, width, horizonY + 20);

      // Steel floodlight towers + warm-white LED banks
      for (const side of [-1, 1]) {
        const tx = width / 2 + side * width * 0.44 - camX * 16;
        ctx.strokeStyle = "rgba(30, 41, 59, 0.85)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(tx - 6, horizonY * 0.56);
        ctx.lineTo(tx - 2, 16);
        ctx.moveTo(tx + 6, horizonY * 0.56);
        ctx.lineTo(tx + 2, 16);
        ctx.stroke();

        ctx.fillStyle = "#1e293b";
        ctx.fillRect(tx - 16, 8, 32, 10);
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = "rgba(255, 250, 235, 0.92)";
          ctx.fillRect(tx - 13 + i * 7, 10, 5, 6);
        }

        const cone = ctx.createRadialGradient(tx, 14, 6, tx, 14, width * 0.48);
        cone.addColorStop(0, "rgba(255, 248, 225, 0.14)");
        cone.addColorStop(0.4, "rgba(203, 222, 255, 0.045)");
        cone.addColorStop(1, "transparent");
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(tx, 12);
        ctx.lineTo(tx - side * width * 0.58, horizonY + 120);
        ctx.lineTo(tx + side * width * 0.25, horizonY + 120);
        ctx.closePath();
        ctx.fill();
      }

      // Two-tier roof canopy
      const roofShift = -camX * 12;
      ctx.fillStyle = "#080d16";
      ctx.beginPath();
      ctx.moveTo(-20, horizonY + 6);
      ctx.lineTo(-20, horizonY * 0.42);
      ctx.quadraticCurveTo(width / 2 + roofShift, horizonY * 0.28, width + 20, horizonY * 0.42);
      ctx.lineTo(width + 20, horizonY + 6);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-10, horizonY * 0.64);
      ctx.quadraticCurveTo(width / 2 + roofShift, horizonY * 0.52, width + 10, horizonY * 0.64);
      ctx.stroke();

      // Crowd silhouettes bouncing on goal + sparse camera flashes
      const crowdBounce = hitGoal && !shot.isMiss ? excite : 0;
      for (const h of CROWD_HEADS) {
        const cx = h.nx * (width + 40) - 20 + roofShift * 0.6;
        const baseY = horizonY * (0.64 + h.row * 0.056) - Math.sin(h.nx * Math.PI) * 14;
        const jump =
          crowdBounce > 0.02
            ? Math.abs(Math.sin(t * 11 + h.swayPhase)) *
              crowdBounce *
              (shot.crowdLevel >= 4 ? 5.5 : 2.5)
            : Math.sin(t * 1.4 + h.swayPhase) * 0.5;

        ctx.fillStyle = h.shade;
        ctx.beginPath();
        ctx.arc(cx, baseY - jump, 2.2 + h.row * 0.25, 0, Math.PI * 2);
        ctx.fill();

        if (shot.crowdFlash > 0 && hitGoal && !shot.isMiss) {
          const fw =
            Math.sin(t * 19 + h.flashSeed * 120) * Math.exp(-netTime * 1.15) * shot.crowdFlash;
          if (fw > 0.85) {
            ctx.fillStyle = "rgba(255, 252, 240, 0.92)";
            ctx.beginPath();
            ctx.arc(cx, baseY - 2, 1.9, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Advertising boards
      const adY = horizonY - 5;
      const adH = 13;
      ctx.fillStyle = "#0b121e";
      ctx.fillRect(-10, adY, width + 20, adH);
      const boardW = 54;
      const scrollX = ((t * 18) % (boardW * 2)) - boardW;
      for (let x = scrollX - boardW; x < width + boardW; x += boardW) {
        const even = Math.floor((x - scrollX) / boardW) % 2 === 0;
        ctx.fillStyle =
          hitGoal && !shot.isMiss && shot.crowdLevel >= 4 && even
            ? shot.accent
            : even
              ? "rgba(30, 41, 59, 0.9)"
              : "rgba(15, 23, 42, 0.9)";
        ctx.globalAlpha = hitGoal && !shot.isMiss && shot.crowdLevel >= 4 && even ? 0.55 : 1;
        ctx.fillRect(x, adY + 2, boardW - 3, adH - 4);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(241, 245, 249, 0.14)";
      ctx.fillRect(-10, adY, width + 20, 1);

      // Pitch turf
      const turfTop = project({ x: 0, y: 0, z: -3.8 }).y;
      const turf = ctx.createLinearGradient(0, turfTop, 0, height);
      turf.addColorStop(0, "#123222");
      turf.addColorStop(0.35, "#19432d");
      turf.addColorStop(1, "#102e1f");
      ctx.fillStyle = turf;
      ctx.fillRect(-20, turfTop, width + 40, height - turfTop + 30);

      for (let i = 0; i < 20; i++) {
        if (i % 2 !== 0 || -3.2 + (i + 1) * 2.1 > camZ - 3) continue;
        const z0 = -3.2 + i * 2.1;
        const p0 = project({ x: 0, y: 0, z: z0 });
        const p1 = project({ x: 0, y: 0, z: z0 + 2.1 });
        ctx.fillStyle = "rgba(255, 255, 255, 0.032)";
        ctx.fillRect(-20, p0.y, width + 40, p1.y - p0.y);
      }

      if (turfPattern) {
        ctx.save();
        ctx.fillStyle = turfPattern;
        ctx.fillRect(-20, turfTop, width + 40, height - turfTop + 30);
        ctx.restore();
      }

      // Worn turf patch inside goalmouth
      const mouth = project({ x: 0, y: 0, z: 0.9 });
      ctx.save();
      ctx.fillStyle = "rgba(120, 96, 62, 0.16)";
      ctx.beginPath();
      ctx.ellipse(mouth.x, mouth.y, mouth.scale * 2.5, mouth.scale * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Pitch markings
      ctx.strokeStyle = "rgba(241, 245, 249, 0.56)";
      ctx.lineWidth = 1.6;
      const glL = project({ x: -18, y: 0, z: 0 });
      const glR = project({ x: 18, y: 0, z: 0 });
      ctx.beginPath();
      ctx.moveTo(glL.x, glL.y);
      ctx.lineTo(glR.x, glR.y);
      ctx.stroke();

      const drawBox = (hw: number, dz: number, alpha: number) => {
        ctx.strokeStyle = `rgba(241, 245, 249, ${alpha})`;
        const bl = project({ x: -hw, y: 0, z: 0 });
        const br = project({ x: hw, y: 0, z: 0 });
        const fl = project({ x: -hw, y: 0, z: dz });
        const fr = project({ x: hw, y: 0, z: dz });
        ctx.beginPath();
        ctx.moveTo(bl.x, bl.y);
        ctx.lineTo(fl.x, fl.y);
        ctx.lineTo(fr.x, fr.y);
        ctx.lineTo(br.x, br.y);
        ctx.stroke();
      };
      drawBox(9.16, 5.5, 0.46);
      if (camZ > 17) drawBox(18.5, 13.5, 0.28);

      // Penalty spot
      const spot = project({ x: 0, y: 0, z: SPOT_Z });
      ctx.fillStyle = "rgba(248, 250, 252, 0.85)";
      ctx.beginPath();
      ctx.ellipse(spot.x, spot.y, spot.scale * 0.19, spot.scale * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawCornerReticle(t: number) {
      if (!ctx || shot.reticle === 0 || hitGoal) return;
      const isRight = shot.reticle === 2;
      const tx = isRight ? GOAL_HALF_W - 0.16 : -GOAL_HALF_W + 0.16;
      const ty = GOAL_H - 0.16;
      const p = project({ x: tx, y: ty, z: -0.05 });
      const pulse = 0.55 + 0.45 * Math.sin(t * 11);
      const sz = 14;
      const sx = isRight ? -1 : 1;

      ctx.save();
      ctx.strokeStyle = shot.accent;
      ctx.globalAlpha = pulse * 0.9;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + sz);
      ctx.lineTo(p.x, p.y);
      ctx.lineTo(p.x + sx * sz, p.y);
      ctx.stroke();
      ctx.restore();
    }

    function drawGoalAndNet(postOffset: number) {
      if (!ctx) return;

      const deform = (x: number, y: number, z: number): Vec3 => {
        if (netEnergy < 0.008) return { x: x + postOffset, y, z };
        const dx = x - netImpactX;
        const dy = y - netImpactY;
        const dist = Math.hypot(dx, dy);
        const falloff = Math.exp(-dist * dist * 0.36);
        const ripple = Math.sin(netTime * 22 - dist * 3.0) * Math.exp(-netTime * 2.5);
        const bulge = netEnergy * falloff * (0.6 + 0.4 * ripple);
        return {
          x: x + postOffset + Math.sign(dx) * Math.min(0.2, bulge * 0.08),
          y: y - bulge * 0.04,
          z: z - bulge * 0.78,
        };
      };

      const bl = project({ x: -GOAL_HALF_W, y: 0, z: -GOAL_DEPTH });
      const br = project({ x: GOAL_HALF_W, y: 0, z: -GOAL_DEPTH });
      const tl = project({ x: -GOAL_HALF_W, y: GOAL_H, z: -GOAL_DEPTH });
      const tr = project({ x: GOAL_HALF_W, y: GOAL_H, z: -GOAL_DEPTH });
      ctx.fillStyle = "rgba(4, 9, 16, 0.28)";
      ctx.beginPath();
      ctx.moveTo(bl.x, bl.y);
      ctx.lineTo(tl.x, tl.y);
      ctx.lineTo(tr.x, tr.y);
      ctx.lineTo(br.x, br.y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle =
        netEnergy > 0.25 ? "rgba(248, 250, 252, 0.44)" : "rgba(241, 245, 249, 0.26)";
      ctx.lineWidth = 0.8;

      const cols = 18;
      const rows = 8;
      for (let i = 0; i <= cols; i++) {
        const x = -GOAL_HALF_W + (GOAL_W * i) / cols;
        ctx.beginPath();
        for (let j = 0; j <= rows; j++) {
          const y = (GOAL_H * j) / rows;
          const p = project(deform(x, y, -GOAL_DEPTH));
          if (j === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
      for (let j = 0; j <= rows; j++) {
        const y = (GOAL_H * j) / rows;
        ctx.beginPath();
        for (let i = 0; i <= cols; i++) {
          const x = -GOAL_HALF_W + (GOAL_W * i) / cols;
          const p = project(deform(x, y, -GOAL_DEPTH));
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }

      for (const side of [-1, 1]) {
        const sx = side * GOAL_HALF_W;
        for (let j = 1; j < rows; j++) {
          const y = (GOAL_H * j) / rows;
          const p0 = project({ x: sx + postOffset, y, z: 0 });
          const p1 = project(deform(sx, y, -GOAL_DEPTH));
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        for (let k = 1; k < 4; k++) {
          const z = -(GOAL_DEPTH * k) / 4;
          const bot = project({ x: sx + postOffset, y: 0, z });
          const top = project({ x: sx + postOffset, y: GOAL_H, z });
          ctx.beginPath();
          ctx.moveTo(bot.x, bot.y);
          ctx.lineTo(top.x, top.y);
          ctx.stroke();
        }
      }
      for (let i = 1; i < cols; i += 2) {
        const x = -GOAL_HALF_W + (GOAL_W * i) / cols;
        const p0 = project({ x: x + postOffset, y: GOAL_H, z: 0 });
        const p1 = project(deform(x, GOAL_H, -GOAL_DEPTH));
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }

      ctx.strokeStyle = "rgba(148, 163, 184, 0.36)";
      ctx.lineWidth = 2;
      for (const side of [-1, 1]) {
        const sx = side * GOAL_HALF_W;
        const pTop = project({ x: sx + postOffset, y: GOAL_H, z: 0 });
        const pBT = project({ x: sx + postOffset, y: GOAL_H, z: -GOAL_DEPTH });
        const pBB = project({ x: sx + postOffset, y: 0, z: -GOAL_DEPTH });
        ctx.beginPath();
        ctx.moveTo(pTop.x, pTop.y);
        ctx.lineTo(pBT.x, pBT.y);
        ctx.lineTo(pBB.x, pBB.y);
        ctx.stroke();
      }

      const fl = project({ x: -GOAL_HALF_W + postOffset, y: 0, z: 0 });
      const fr = project({ x: GOAL_HALF_W + postOffset, y: 0, z: 0 });
      const ftl = project({ x: -GOAL_HALF_W + postOffset, y: GOAL_H, z: 0 });
      const ftr = project({ x: GOAL_HALF_W + postOffset, y: GOAL_H, z: 0 });

      ctx.save();
      ctx.strokeStyle = "rgba(0,0,0,0.3)";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(fl.x - 1, fl.y + 1);
      ctx.lineTo(fr.x + 1, fr.y + 1);
      ctx.stroke();

      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(fl.x, fl.y);
      ctx.lineTo(ftl.x, ftl.y);
      ctx.lineTo(ftr.x, ftr.y);
      ctx.lineTo(fr.x, fr.y);
      ctx.stroke();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(fl.x - 0.8, fl.y);
      ctx.lineTo(ftl.x - 0.8, ftl.y - 0.8);
      ctx.lineTo(ftr.x - 0.8, ftr.y - 0.8);
      ctx.lineTo(fr.x - 0.8, fr.y);
      ctx.stroke();
      ctx.restore();
    }

    // Draws an articulated player (used for scrambling defenders, wall, sliding blocker)
    function drawDefender(d: DefenderState, t: number) {
      if (!ctx) return;
      const activeT = Math.max(0, t - (shot.bicycleKick ? shot.runupDur * 0.65 : shot.runupDur));
      const dur = shot.flightDur + 0.25;
      const raw = Math.max(
        0,
        Math.min(1, (activeT - dur * d.delay) / Math.max(0.2, dur * (1 - d.delay))),
      );
      const ease = 1 - Math.pow(1 - raw, 2.2);

      const x = d.startX + (d.endX - d.startX) * ease;
      const z = d.startZ + (d.endZ - d.startZ) * ease;

      let y = 0;
      let tilt = 0;
      if (d.action === "jump") {
        y = Math.sin(raw * Math.PI) * 0.72;
      } else if (d.action === "dive") {
        y = Math.sin(Math.min(1, raw * 1.15) * Math.PI) * 0.52;
        tilt = (d.diveDir ?? 1) * ease * 1.32;
      } else if (d.action === "slide") {
        y = 0;
        tilt = (d.diveDir ?? 1) * ease * 1.15;
      } else if (d.action === "wall") {
        y = raw > 0.1 ? Math.sin(Math.min(1, (raw - 0.1) * 1.8) * Math.PI) * 0.45 : 0;
      } else if (d.action === "sprint") {
        y = Math.abs(Math.sin(t * 14)) * 0.06;
        tilt = 0.12;
      }

      if (z > camZ - 4) return;
      const ground = project({ x, y: 0, z });
      const body = project({ x, y, z });
      const s = body.scale;

      // Ground contact shadow
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
      ctx.beginPath();
      ctx.ellipse(
        ground.x,
        ground.y,
        s * (0.38 + Math.abs(Math.sin(tilt)) * 0.45),
        s * 0.095,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(body.x, body.y - s * 0.88);
      ctx.rotate(tilt);

      // Contrasting away defender kit (deep crimson/red + white shorts like England!)
      const own = d.mate ? shot.kit : undefined;
      const jersey = own?.jersey ?? shot.defenderKit?.jersey ?? "#dc2626";
      const jerseyShade = own?.trim ?? shot.defenderKit?.shade ?? "#991b1b";
      const shorts = own?.shorts ?? shot.defenderKit?.shorts ?? "#f1f5f9";
      const skin = "#dfb292";
      const stride = d.action === "sprint" ? Math.sin(t * 16) * s * 0.18 : 0;

      // Legs
      ctx.strokeStyle = shorts;
      ctx.lineWidth = s * 0.18;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-s * 0.12, s * 0.16);
      ctx.lineTo(-s * 0.18 + stride, s * 0.56);
      ctx.moveTo(s * 0.12, s * 0.16);
      ctx.lineTo(s * 0.18 - stride, s * 0.56);
      ctx.stroke();

      ctx.strokeStyle = jersey;
      ctx.lineWidth = s * 0.11;
      ctx.beginPath();
      ctx.moveTo(-s * 0.18 + stride, s * 0.56);
      ctx.lineTo(-s * 0.21 + stride * 1.2, s * 0.84);
      ctx.moveTo(s * 0.18 - stride, s * 0.56);
      ctx.lineTo(s * 0.21 - stride * 1.2, s * 0.84);
      ctx.stroke();

      // Torso
      ctx.fillStyle = jersey;
      ctx.beginPath();
      ctx.roundRect(-s * 0.22, -s * 0.34, s * 0.44, s * 0.54, s * 0.08);
      ctx.fill();
      ctx.fillStyle = jerseyShade;
      ctx.fillRect(s * 0.08, -s * 0.32, s * 0.14, s * 0.5);

      if (own) {
        ctx.fillStyle = own.trim;
        ctx.font = `800 ${Math.max(5, s * 0.12)}px sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(SHIRT_NAME, 0, -s * 0.14, s * 0.36);
      }

      // White shorts
      ctx.fillStyle = shorts;
      ctx.beginPath();
      ctx.roundRect(-s * 0.21, s * 0.16, s * 0.42, s * 0.2, s * 0.05);
      ctx.fill();

      // Arms
      const armUp = d.action === "jump" || d.action === "dive" || d.action === "wall";
      ctx.strokeStyle = jersey;
      ctx.lineWidth = s * 0.12;
      ctx.beginPath();
      ctx.moveTo(-s * 0.2, -s * 0.24);
      ctx.lineTo(-s * 0.36, armUp ? -s * 0.58 : s * 0.05);
      ctx.moveTo(s * 0.2, -s * 0.24);
      ctx.lineTo(s * 0.36, armUp ? -s * 0.58 : s * 0.05);
      ctx.stroke();

      // Head
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.rect(0 - s * 0.155, -s * 0.49 - s * 0.155, s * 0.155 * 2, s * 0.155 * 2);
      ctx.fill();
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.rect(-s * 0.16, -s * 0.66, s * 0.32, s * 0.13);
      ctx.fill();

      ctx.restore();
    }

    function drawKeeper(t: number) {
      if (!ctx || shot.keeper.hidden) return;
      const k = shot.keeper;
      const flightT = Math.max(0, t - shot.runupDur);

      let progress = 0;
      if (!k.frozen && shot.flightDur > 0 && flightT > 0) {
        const raw = (flightT - shot.flightDur * k.delay) / (shot.flightDur * (1 - k.delay) + 0.16);
        progress = Math.max(0, Math.min(1, raw));
      }
      const ease = 1 - Math.pow(1 - progress, 2.3);
      const readyBob = progress === 0 ? Math.abs(Math.sin(t * 9.5)) * 0.055 : 0;

      const startZ = k.startZ ?? 0.35;
      const endZ = k.targetZ ?? 0.35;
      // With lateDive he shuffles/backpedals first and only then launches.
      const travel = k.lateDive ? Math.min(1, progress / k.lateDive) : ease;
      const dive = k.lateDive
        ? Math.max(0, Math.min(1, (progress - k.lateDive) / (1 - k.lateDive)))
        : ease;
      const diveEase = k.lateDive ? 1 - Math.pow(1 - dive, 2) : dive;
      const x =
        k.startX + (k.targetX - k.startX) * (k.lateDive ? travel * 0.3 + diveEase * 0.7 : ease);
      const z = startZ + (endZ - startZ) * travel;
      const hop = k.lateDive
        ? Math.sin(dive * Math.PI * 0.62)
        : Math.sin(progress * Math.PI * 0.86);
      const y = (k.collapse ? 0 : hop * k.jumpY) + readyBob;
      const tilt = k.tilt * diveEase;

      const ground = project({ x, y: 0, z });
      const body = project({ x, y: Math.max(0, y), z });
      const s = body.scale;

      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
      ctx.beginPath();
      ctx.ellipse(
        ground.x,
        ground.y,
        s * (0.46 + Math.abs(Math.sin(tilt)) * 0.52),
        s * 0.1,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(body.x, body.y - s * 0.9);
      ctx.rotate(tilt);

      const kit = "#eab308";
      const kitShade = "#ca8a04";
      const shorts = "#0f172a";
      const skin = "#dfb292";
      const glove = "#f8fafc";

      const pedaling =
        k.backpedal && progress > 0 && progress < 0.8 ? Math.sin(t * 18) * s * 0.18 : 0;

      ctx.strokeStyle = shorts;
      ctx.lineWidth = s * 0.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-s * 0.13, s * 0.18);
      ctx.lineTo(-s * 0.22 - ease * s * 0.08 + pedaling, s * 0.6);
      ctx.moveTo(s * 0.13, s * 0.18);
      ctx.lineTo(s * 0.22 + ease * s * 0.08 - pedaling, s * 0.6);
      ctx.stroke();

      ctx.strokeStyle = kit;
      ctx.lineWidth = s * 0.115;
      ctx.beginPath();
      ctx.moveTo(-s * 0.22 - ease * s * 0.08 + pedaling, s * 0.6);
      ctx.lineTo(-s * 0.25 - ease * s * 0.12 + pedaling, s * 0.87);
      ctx.moveTo(s * 0.22 + ease * s * 0.08 - pedaling, s * 0.6);
      ctx.lineTo(s * 0.25 + ease * s * 0.12 - pedaling, s * 0.87);
      ctx.stroke();

      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.ellipse(
        -s * 0.25 - ease * s * 0.12 + pedaling,
        s * 0.89,
        s * 0.1,
        s * 0.05,
        0,
        0,
        Math.PI * 2,
      );
      ctx.ellipse(
        s * 0.25 + ease * s * 0.12 - pedaling,
        s * 0.89,
        s * 0.1,
        s * 0.05,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      ctx.fillStyle = kit;
      ctx.beginPath();
      ctx.roundRect(-s * 0.24, -s * 0.36, s * 0.48, s * 0.56, s * 0.09);
      ctx.fill();
      ctx.fillStyle = kitShade;
      ctx.fillRect(s * 0.1, -s * 0.34, s * 0.14, s * 0.52);

      ctx.fillStyle = shorts;
      ctx.beginPath();
      ctx.roundRect(-s * 0.23, s * 0.16, s * 0.46, s * 0.22, s * 0.06);
      ctx.fill();

      const armReach = ease > 0.1 || k.backpedal ? -s * 0.72 : -s * 0.12;
      const armSpread = ease > 0.1 ? s * 0.34 : s * 0.42;
      ctx.strokeStyle = kit;
      ctx.lineWidth = s * 0.135;
      ctx.beginPath();
      ctx.moveTo(-s * 0.21, -s * 0.25);
      ctx.lineTo(-armSpread, armReach);
      ctx.moveTo(s * 0.21, -s * 0.25);
      ctx.lineTo(armSpread, armReach);
      ctx.stroke();

      ctx.fillStyle = glove;
      ctx.beginPath();
      ctx.arc(-armSpread, armReach, s * 0.092, 0, Math.PI * 2);
      ctx.arc(armSpread, armReach, s * 0.092, 0, Math.PI * 2);
      ctx.fill();

      const headOffsetX =
        k.frozen && k.headTurn && flightT > 0.18
          ? k.headTurn * Math.min(1, (flightT - 0.18) * 5) * s * 0.06
          : 0;
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.rect(headOffsetX - s * 0.165, -s * 0.52 - s * 0.165, s * 0.165 * 2, s * 0.165 * 2);
      ctx.fill();
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.rect(headOffsetX - s * 0.17, -s * 0.7, s * 0.34, s * 0.14);
      ctx.fill();

      ctx.restore();
    }

    // A player drawn from joint positions, offset from `origin` in the world.
    function drawFigure(
      pose: Pose,
      origin: Vec3,
      kit: NonNullable<ShotConfig["kit"]>,
      shirtOff = false,
    ) {
      if (!ctx || origin.z > camZ - 3) return;
      const at = (j: [number, number]) =>
        project({ x: origin.x + j[0], y: origin.y + j[1], z: origin.z });
      const s = at([0, 0]).scale;

      const limb = (points: [number, number][], color: string, w: number) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = s * w;
        ctx.beginPath();
        points.forEach((point, i) => {
          const p = at(point);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
      };
      const boot = (j: [number, number], color: string) => {
        const p = at(j);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, s * 0.11, s * 0.075, 0, 0, Math.PI * 2);
        ctx.fill();
      };

      ctx.save();
      ctx.lineCap = "butt";
      ctx.lineJoin = "miter";

      const ground = project({ x: origin.x + pose.hip[0], y: 0, z: origin.z });
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.beginPath();
      ctx.ellipse(ground.x, ground.y, s * 0.55, s * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();

      // Far leg first, then torso, then the kicking leg on top.
      limb([pose.hip, pose.knee2], kit.shorts, 0.19);
      limb([pose.knee2, pose.foot2], kit.skin, 0.12);
      boot(pose.foot2, "#111827");
      const top = shirtOff ? kit.skin : kit.jersey;
      limb([pose.chest, pose.handL], top, 0.11);
      limb([pose.hip, pose.chest], top, 0.36);

      const chest = at(pose.chest);
      ctx.fillStyle = kit.trim;
      ctx.font = `800 ${Math.max(7, s * 0.24)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (!shirtOff) {
        ctx.fillText(kit.number, chest.x, chest.y + s * 0.1);
        ctx.font = `800 ${Math.max(5, s * 0.11)}px sans-serif`;
        ctx.fillText(SHIRT_NAME, chest.x, chest.y - s * 0.12, s * 0.34);
      }

      limb([pose.chest, pose.handR], top, 0.11);
      for (const hand of [pose.handL, pose.handR]) {
        const p = at(hand);
        ctx.fillStyle = kit.skin;
        ctx.beginPath();
        ctx.arc(p.x, p.y, s * 0.06, 0, Math.PI * 2);
        ctx.fill();
      }

      const head = at(pose.head);
      ctx.fillStyle = kit.skin;
      ctx.beginPath();
      ctx.rect(head.x - s * 0.16, head.y - s * 0.16, s * 0.16 * 2, s * 0.16 * 2);
      ctx.fill();
      ctx.fillStyle = kit.hair;
      ctx.beginPath();
      ctx.rect(head.x - s * 0.17, head.y - s * 0.2, s * 0.34, s * 0.14);
      ctx.fill();

      limb([pose.hip, pose.knee], kit.shorts, 0.2);
      limb([pose.knee, pose.foot], kit.skin, 0.13);
      boot(pose.foot, shot.accent);

      if (shirtOff) {
        const hand = at(pose.handR);
        ctx.fillStyle = kit.jersey;
        ctx.beginPath();
        ctx.moveTo(hand.x, hand.y);
        ctx.quadraticCurveTo(
          hand.x - s * 0.5,
          hand.y - s * 0.1,
          hand.x - s * 0.55,
          hand.y + s * 0.3,
        );
        ctx.quadraticCurveTo(hand.x - s * 0.25, hand.y + s * 0.2, hand.x, hand.y);
        ctx.fill();
      }
      ctx.restore();
    }

    const celebrationStart = shot.runupDur + shot.flightDur + (shot.postHit ? 0.24 : 0) + 0.55;

    function drawPosedStriker(t: number) {
      if (!ctx || !shot.poses || !shot.spot || !shot.kit) return;
      // Hand over to the celebration once the ball is in.
      const fade = 1 - Math.max(0, Math.min(1, (t - celebrationStart) * 4));
      if (fade <= 0) return;
      if (shot.spot.z <= camZ - 3) {
        const mark = project({ x: shot.spot.x, y: 0, z: shot.spot.z });
        ctx.strokeStyle = "rgba(248, 250, 252, 0.9)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(mark.x, mark.y, mark.scale * 0.9, mark.scale * 0.24, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.save();
      ctx.globalAlpha = fade;
      drawFigure(poseAt(shot.poses, t - shot.runupDur), shot.spot, shot.kit);
      ctx.restore();
    }

    // Foreground, placed relative to the camera so it is always in frame.
    function drawCelebration(t: number) {
      if (!ctx || t < celebrationStart) return;
      const since = t - celebrationStart;
      const kind = CELEBRATIONS[shotKey];
      const kit = shot.kit ?? {
        jersey: "#475569",
        shorts: "#111827",
        trim: "#f8fafc",
        skin: "#dfb292",
        hair: "#111827",
        number: "9",
      };
      ctx.save();
      ctx.globalAlpha = Math.min(1, since * 4);
      drawFigure(
        celebrationPose(kind, since),
        { x: camX + 1.9, y: 0, z: camZ - 7.5 },
        kit,
        kind === "shirt-whirl",
      );
      ctx.restore();
    }

    function drawStandardStriker(t: number) {
      if (!ctx) return;
      const followFade = Math.max(0, 1 - Math.max(0, t - shot.runupDur - 0.12) * 3.8);
      if (followFade <= 0.01) return;

      const u = Math.min(1, t / shot.runupDur);
      const after = Math.max(0, Math.min(1, (t - shot.runupDur) / 0.22));
      const sxWorld = -0.68 + u * 0.28 + after * 0.06;
      const szWorld = SPOT_Z + 1.45 - u * 1.15 - after * 0.2;
      const p = project({ x: sxWorld, y: 0, z: szWorld });
      const s = p.scale;

      const swing = t < shot.runupDur ? Math.sin(u * Math.PI) * -0.95 : -0.15 + after * 1.05;
      const lean = t < shot.runupDur ? 0.16 * u : 0.16 - after * 0.24;

      ctx.save();
      ctx.globalAlpha = followFade * 0.94;

      ctx.fillStyle = "rgba(0,0,0,0.42)";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, s * 0.42, s * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(p.x, p.y - s * 0.95);
      ctx.rotate(lean);

      const jersey = "#111827";
      const rim = "rgba(226, 232, 240, 0.22)";

      ctx.strokeStyle = jersey;
      ctx.lineWidth = s * 0.18;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-s * 0.12, s * 0.2);
      ctx.lineTo(-s * 0.18, s * 0.92);
      ctx.stroke();

      ctx.save();
      ctx.translate(s * 0.12, s * 0.2);
      ctx.rotate(-swing * 0.85);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(s * 0.08, s * 0.68);
      ctx.stroke();
      ctx.fillStyle = shot.accent;
      ctx.beginPath();
      ctx.ellipse(s * 0.11, s * 0.72, s * 0.11, s * 0.055, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = jersey;
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-s * 0.25, -s * 0.36, s * 0.5, s * 0.6, s * 0.1);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f8fafc";
      ctx.font = `800 ${Math.max(5, s * 0.13)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(SHIRT_NAME, 0, -s * 0.12, s * 0.42);

      ctx.strokeStyle = jersey;
      ctx.lineWidth = s * 0.13;
      ctx.beginPath();
      ctx.moveTo(-s * 0.22, -s * 0.26);
      ctx.lineTo(-s * 0.52, s * 0.04 - swing * s * 0.14);
      ctx.moveTo(s * 0.22, -s * 0.26);
      ctx.lineTo(s * 0.44, s * 0.12 + swing * s * 0.12);
      ctx.stroke();

      ctx.fillStyle = jersey;
      ctx.beginPath();
      ctx.rect(0 - s * 0.16, -s * 0.52 - s * 0.16, s * 0.16 * 2, s * 0.16 * 2);
      ctx.fill();

      ctx.restore();
    }

    function drawBallAndTrail(pos: Vec3, spinAngle: number) {
      if (!ctx) return;

      const sh = project({ x: pos.x, y: 0, z: pos.z });
      const fade = Math.max(0.12, 1 - pos.y * 0.14);
      const sr = sh.scale * BALL_R * (0.9 + pos.y * 0.1);
      if (sh.y >= 0 && sh.y <= height + 20) {
        ctx.save();
        ctx.fillStyle = `rgba(0, 0, 0, ${0.44 * fade})`;
        ctx.beginPath();
        ctx.ellipse(sh.x, sh.y, sr, sr * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (trail.length > 2) {
        for (let i = 1; i < trail.length; i++) {
          const prev = trail[i - 1];
          const curr = trail[i];
          const frac = i / trail.length;
          ctx.save();
          ctx.strokeStyle = `rgba(${shot.trailRgb}, ${frac * frac * shot.trailAlpha})`;
          ctx.lineWidth = Math.max(1, curr.r * 1.15 * frac);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(curr.x, curr.y);
          ctx.stroke();
          ctx.restore();
        }
      }

      const bp = project(pos);
      if (bp.y < -45 || bp.x < -45 || bp.x > width + 45) return;
      const r = Math.max(3.6, bp.scale * BALL_R);

      const sphere = ctx.createRadialGradient(
        bp.x - r * 0.32,
        bp.y - r * 0.34,
        r * 0.08,
        bp.x,
        bp.y,
        r,
      );
      sphere.addColorStop(0, "#ffffff");
      sphere.addColorStop(0.68, "#e2e8f0");
      sphere.addColorStop(1, "#475569");
      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, Math.max(1, r - 0.5), 0, Math.PI * 2);
      ctx.clip();
      ctx.translate(bp.x, bp.y);
      ctx.rotate(spinAngle);
      ctx.fillStyle = "#0f172a";
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    function drawParticles(dt: number) {
      if (!ctx) return;
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        pt.vy += pt.gravity * dt;
        pt.vx *= 1 - 1.1 * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;

        const alpha = 1 - pt.life / pt.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        if (pt.kind === "spark") {
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = pt.size;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.lineTo(pt.x - pt.vx * 0.025, pt.y - pt.vy * 0.025);
          ctx.stroke();
        } else {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(
            pt.x,
            pt.y,
            pt.size * (pt.kind === "chalk" ? 1 + pt.life * 1.4 : 1),
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function drawConfetti() {
      if (!ctx || !hitGoal || shot.isMiss || shot.crowdLevel < 3) return;
      const colors = [shot.accent, "#f472b6", "#22d3ee", "#f8fafc"];
      const count = shot.crowdLevel * 9;
      for (let i = 0; i < count; i++) {
        const x = (i * 97.3) % width;
        const y = ((i * 53.7 + netTime * (40 + (i % 5) * 14)) % (height + 20)) - 10;
        const size = 2 + (i % 3);
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(x - size, y - size / 3, size * 2, size * 0.7);
        ctx.fillRect(x - size / 3, y - size, size * 0.7, size * 2);
      }
    }

    function drawBanner() {
      if (!ctx || hudProgress <= 0.01 || shot.isMiss) return;
      const pop = 1 - Math.pow(1 - hudProgress, 3);
      const title = `${TIER_LABELS_BY_OUTCOME[shotKey]}!`.toUpperCase();
      const size = width * 0.12 * (1.5 - pop * 0.5);
      ctx.save();
      ctx.globalAlpha = pop;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "miter";
      ctx.strokeStyle = "#0b1020";
      const write = (text: string, y: number, px: number, fill: string) => {
        ctx.font = `900 ${px}px Impact, "Arial Black", sans-serif`;
        ctx.lineWidth = px * 0.18;
        ctx.strokeText(text, width / 2, y);
        ctx.fillStyle = fill;
        ctx.fillText(text, width / 2, y);
      };
      write(title, height * 0.17, size, shot.accent);
      if (points !== undefined) write(`+${points}`, height * 0.32, size * 0.8, "#fcd34d");
      ctx.restore();
    }

    function drawBroadcastSting() {
      if (!ctx || hudProgress <= 0.01) return;
      const ease = 1 - Math.pow(1 - hudProgress, 3);
      const slideX = (1 - ease) * -32;
      const padX = 14 + slideX;
      const barH = 44;
      const barY = height - barH - 12;

      ctx.save();
      ctx.globalAlpha = ease;

      const plateW = Math.min(258, width * 0.58);
      ctx.fillStyle = "rgba(8, 12, 20, 0.88)";
      ctx.beginPath();
      ctx.moveTo(padX, barY);
      ctx.lineTo(padX + plateW, barY);
      ctx.lineTo(padX + plateW - 10, barY + barH);
      ctx.lineTo(padX, barY + barH);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = shot.accent;
      ctx.fillRect(padX, barY, 4, barH);
      ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
      ctx.fillRect(padX + 4, barY, plateW - 4, 1);

      ctx.font = `800 20px "Arial Narrow", sans-serif`;
      ctx.fillStyle = "#f8fafc";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(shot.title, padX + 13, barY + 5);

      ctx.font = `700 10px system-ui, sans-serif`;
      ctx.fillStyle = shot.accent;
      ctx.fillText(shot.meta, padX + 13, barY + 27);

      ctx.restore();
    }

    if (prefersReduced) {
      if (!shot.isMiss) {
        const finalPos = shot.afterAt(1);
        netImpactX = finalPos.x;
        netImpactY = finalPos.y;
        netEnergy = shot.netPower * 0.3;
      }
      hitGoal = true;
      hudProgress = 1;
    }

    function frame(ts: number) {
      if (!ctx) return;
      const rawDt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      if (!prefersReduced && !backdrop) {
        if (hitStopLeft > 0) hitStopLeft -= rawDt;
        else {
          // A beat of slow motion as boot meets ball on the recreated goals.
          const nearStrike = shot.poses && Math.abs(simTime - shot.runupDur) < 0.14;
          simTime += nearStrike ? rawDt * 0.45 : rawDt;
        }
      }

      const flightT = simTime - shot.runupDur;

      // Kick contact moment!
      if (!kicked && flightT >= 0) {
        kicked = true;
        if (shot.poses && shot.spot) {
          if (!prefersReduced) hitStopLeft = 0.09;
          screenShake = 4.5;
          spawnContactBurst(shot.spot, 1.1, shot.spot.y > 0.3);
        } else {
          spawnContactBurst({ x: 0, y: 0.04, z: SPOT_Z }, shot.power, false);
        }
        playShotFoley(shot.isMiss ? "miss" : "kick", shot.power);
      }

      // Striker landing dust puff on bicycle kick
      if (shot.bicycleKick && !landed && flightT >= 0.52) {
        landed = true;
        spawnContactBurst({ x: BICYCLE_SPOT.x + 0.18, y: 0.04, z: BICYCLE_SPOT.z }, 0.65, false);
      }

      // Ball position
      let ballPos: Vec3;
      if (flightT <= 0) {
        if (shot.setupBallAt) {
          ballPos = shot.setupBallAt(Math.max(0, Math.min(1, simTime / shot.runupDur)));
        } else {
          ballPos = shot.spot ?? { x: 0, y: BALL_R, z: SPOT_Z };
        }
      } else if (flightT < shot.flightDur) {
        ballPos = shot.ballAt(Math.max(0, Math.min(1, flightT / shot.flightDur)));
      } else {
        if (shot.postHit && !hitPost) {
          hitPost = true;
          postShake = 0.085;
          screenShake = Math.max(screenShake, 5);
          spawnPostSparks(shot.postHit);
          playShotFoley("post", 1);
        }
        const v = Math.max(0, Math.min(1, (flightT - shot.flightDur) / shot.afterDur));
        ballPos = shot.afterAt(v);

        if (!hitGoal && (shot.isMiss || !shot.postHit || v >= 0.42)) {
          hitGoal = true;
          if (!prefersReduced) hitStopLeft = shot.hitStop;
          screenShake = shot.shake;
          if (!shot.isMiss) {
            netImpactX = ballPos.x;
            netImpactY = ballPos.y;
            netEnergy = shot.netPower;
            netTime = 0;
            impactFlash = shotKey === "LEGENDARY" ? 0.28 : shotKey === "DEEP_CUT" ? 0.16 : 0.06;
            spawnGoalChalk(ballPos);
            playShotFoley("net", shot.power);
          }
        }
      }

      // Dynamic broadcast follow camera
      const trackU = flightT > 0 ? Math.min(1, flightT / Math.max(0.2, shot.flightDur)) : 0;
      const targetCamX = shot.camLeadX * Math.sin(trackU * Math.PI * 0.5) * 0.72;
      const targetCamZ = baseCamZ - trackU * (shot.bicycleKick ? 2.4 : shot.isMiss ? 0.4 : 1.15);
      const targetCamY = baseCamY + (flightT > 0 ? Math.max(0, (ballPos.y - 1.5) * 0.08) : 0);
      if (shot.camera) {
        const target = flightT > 0 || prefersReduced ? shot.camera.end : shot.camera.start;
        const k = prefersReduced ? 1 : Math.min(1, rawDt * shot.camera.rate);
        camX += (target.x - camX) * k;
        camY += (target.y - camY) * k;
        camZ += (target.z - camZ) * k;
      } else {
        camX += (targetCamX - camX) * Math.min(1, rawDt * 6);
        camZ += (targetCamZ - camZ) * Math.min(1, rawDt * 5);
        camY += (targetCamY - camY) * Math.min(1, rawDt * 5);
      }

      if (!prefersReduced && flightT > 0 && flightT < shot.flightDur + 0.24) {
        const bp = project(ballPos);
        trail.push({ x: bp.x, y: bp.y, r: Math.max(3.5, bp.scale * BALL_R) });
        if (trail.length > (shot.bicycleKick ? 24 : 18)) trail.shift();
      } else if (trail.length > 0 && !hitStopLeft) {
        trail.shift();
      }

      netTime += rawDt;
      netEnergy *= Math.exp(-rawDt * 0.85);
      postShake *= Math.exp(-rawDt * 12);
      screenShake *= Math.exp(-rawDt * 9);
      impactFlash *= Math.exp(-rawDt * 7.5);
      if (hitGoal) hudProgress = Math.min(1, hudProgress + rawDt * 3.8);

      const sx = screenShake > 0.2 ? (Math.random() - 0.5) * screenShake * 1.8 : 0;
      const sy = screenShake > 0.2 ? (Math.random() - 0.5) * screenShake * 1.4 : 0;
      const excite = hitGoal ? Math.exp(-netTime * 0.9) : 0;
      const postOffset = postShake > 0.002 ? Math.sin(ts * 0.095) * postShake : 0;

      ctx.save();
      ctx.clearRect(0, 0, width, height);
      ctx.translate(sx, sy);

      drawStadium(simTime, excite);
      drawCornerReticle(simTime);
      drawGoalAndNet(postOffset);

      // Draw defenders sorted back-to-front by z so depth overlaps read cleanly
      const sortedDef = [...shot.defenders].sort((a, b) => a.startZ - b.startZ);
      // Anyone standing well off the line is nearer the camera than the keeper.
      for (const d of sortedDef) if (d.startZ <= 2) drawDefender(d, simTime);
      drawKeeper(simTime);
      for (const d of sortedDef) if (d.startZ > 2) drawDefender(d, simTime);
      drawBallAndTrail(ballPos, Math.max(0, flightT) * shot.spin);

      if (shot.poses) drawPosedStriker(simTime);
      else drawStandardStriker(simTime);
      drawCelebration(simTime);

      drawParticles(rawDt);

      ctx.restore();

      if (impactFlash > 0.01) {
        ctx.save();
        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = impactFlash;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      const vig = ctx.createRadialGradient(
        width / 2,
        height / 2,
        width * 0.3,
        width / 2,
        height / 2,
        width * 0.68,
      );
      vig.addColorStop(0, "transparent");
      vig.addColorStop(1, "rgba(3, 6, 12, 0.48)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);

      drawConfetti();
      drawBanner();
      drawBroadcastSting();

      if (!backdrop && !prefersReduced && (simTime < totalSim || particles.length > 0)) {
        rafId = requestAnimationFrame(frame);
      }
    }

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [shot, shotKey, playNonce, points, backdrop]);

  if (backdrop) {
    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full [image-rendering:pixelated]"
      />
    );
  }

  return (
    <div className="border-bk-border-strong relative aspect-[16/10] w-full overflow-hidden rounded-xl border bg-[#060a10] shadow-2xl shadow-black/60">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`${shot.title} goal replay`}
        className="block h-full w-full [image-rendering:pixelated]"
      />

      <span className="font-display pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded bg-black/55 px-2 py-0.5 text-[10px] font-bold tracking-widest text-slate-200 uppercase backdrop-blur-sm">
        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: shot.accent }} />
        {shot.isMiss ? "Replay · Miss" : "Replay"}
      </span>

      <button
        type="button"
        onClick={() => setPlayNonce((n) => n + 1)}
        aria-label="Replay shot"
        title="Replay"
        className="absolute top-2.5 right-2.5 cursor-pointer rounded bg-black/55 px-2 py-1 text-[10px] font-bold tracking-wider text-slate-200 uppercase backdrop-blur-sm transition-colors hover:bg-black/80"
      >
        ↻ Replay
      </button>
    </div>
  );
}
