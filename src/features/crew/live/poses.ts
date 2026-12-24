import type { CrewPose } from "../crew";

/**
 * Every pose, taken from the file the still pictures were rendered from.
 * Units and axes match it: x is right, y is away from the viewer, z is up.
 */
export type Spot = [number, number, number];
export type Name = "ivo" | "collectant" | "negotiator" | "reviewer";
export type Eyes = "open" | "wide" | "focus" | "happy";
export type Mouth = "smile" | "grin" | "flat" | "o";
export type Prop =
  | { kind: "coin"; at: Spot; rot: Spot; r: number }
  | { kind: "paper"; at: Spot; rot: Spot; w: number; h: number; accent: string }
  | { kind: "bubble"; at: Spot; rot: Spot; w: number; h: number; color: string; tail: 1 | -1 }
  | { kind: "lens"; at: Spot; rot: Spot; s: number }
  | { kind: "phone"; at: Spot; rot: Spot }
  | { kind: "badge"; at: Spot; r: number }
  | { kind: "clock"; at: Spot; r: number };
export type Pose = {
  who: Name;
  eyes: Eyes;
  mouth: Mouth;
  look: [number, number];
  turn: number;
  tilt: number;
  hop?: number;
  gap?: number;
  hands: [Spot, Spot];
  props?: Prop[];
  at?: Spot;
};

const blue = "#2A62F0";
const none: Spot = [0, 0, 0];

export const poses: Record<Exclude<CrewPose, `face-${string}` | "crew">, Pose> = {
  "ivo-wave": {
    who: "ivo",
    eyes: "happy",
    mouth: "grin",
    look: [0.2, 0.1],
    turn: -12,
    tilt: -5,
    hands: [
      [-1.35, -0.4, 1.05],
      [1.62, -0.35, 2.75],
    ],
  },
  "ivo-point": {
    who: "ivo",
    eyes: "open",
    mouth: "smile",
    look: [1.1, -0.2],
    turn: 10,
    tilt: 3,
    hands: [
      [-1.3, -0.3, 0.95],
      [1.9, -0.6, 1.35],
    ],
  },
  "ivo-think": {
    who: "ivo",
    eyes: "wide",
    mouth: "flat",
    look: [-0.8, 1],
    turn: -10,
    tilt: -7,
    hands: [
      [-1.3, -0.2, 0.9],
      [0.75, -1.05, 1.12],
    ],
  },
  "ivo-paper": {
    who: "ivo",
    eyes: "open",
    mouth: "smile",
    look: [-0.4, -0.7],
    turn: -14,
    tilt: 2,
    hands: [
      [-0.95, -1.1, 0.75],
      [0.55, -1.3, 0.75],
    ],
    props: [{ kind: "paper", at: [-0.2, -1, 0.75], rot: [-14, 0, 0], w: 1.35, h: 0.95, accent: blue }],
  },
  "ivo-cheer": {
    who: "ivo",
    eyes: "happy",
    mouth: "grin",
    look: [0, 0.4],
    turn: -10,
    tilt: -3,
    hop: 0.28,
    gap: 0.16,
    hands: [
      [-1.65, -0.3, 2.75],
      [1.65, -0.3, 2.85],
    ],
  },
  "collectant-work": {
    who: "collectant",
    eyes: "focus",
    mouth: "smile",
    look: [0.7, -0.9],
    turn: -12,
    tilt: 2,
    hands: [
      [-1.15, -0.3, 0.85],
      [1.25, -0.75, 0.85],
    ],
    props: [{ kind: "phone", at: [1.22, -0.78, 1.45], rot: [-8, -8, -18] }],
  },
  "collectant-ask": {
    who: "collectant",
    eyes: "wide",
    mouth: "o",
    look: [0.2, 0.4],
    turn: -10,
    tilt: -4,
    hands: [
      [-1.2, -0.3, 0.85],
      [1.4, -0.3, 2.55],
    ],
    props: [
      { kind: "bubble", at: [1.5, -0.3, 3.35], rot: [0, 0, 8], w: 1, h: 0.62, color: blue, tail: -1 },
    ],
  },
  "collectant-wait": {
    who: "collectant",
    eyes: "open",
    mouth: "flat",
    look: [1.2, -0.2],
    turn: -6,
    tilt: 3,
    hands: [
      [-1.2, -0.3, 0.85],
      [1.2, -0.6, 0.75],
    ],
    props: [{ kind: "clock", at: [1.35, -0.6, 1.38], r: 0.5 }],
  },
  "collectant-paid": {
    who: "collectant",
    eyes: "happy",
    mouth: "grin",
    look: [0, 0.3],
    turn: -10,
    tilt: -4,
    hop: 0.22,
    gap: 0.12,
    hands: [
      [-1.4, -0.3, 2.5],
      [1.4, -0.3, 2.35],
    ],
    props: [
      { kind: "coin", at: [1.5, -0.3, 3], rot: [82, 0, -14], r: 0.52 },
      { kind: "coin", at: [-1.55, -0.3, 3.05], rot: [75, 0, 25], r: 0.36 },
    ],
  },
  "negotiator-work": {
    who: "negotiator",
    eyes: "open",
    mouth: "smile",
    look: [0.7, 0.1],
    turn: -8,
    tilt: 2,
    hands: [
      [-1.2, -0.4, 0.9],
      [1.25, -0.4, 1.1],
    ],
    props: [
      { kind: "bubble", at: [1.6, -0.3, 2.9], rot: [0, 0, 8], w: 1.05, h: 0.62, color: blue, tail: -1 },
      {
        kind: "bubble",
        at: [1.75, -0.45, 2],
        rot: [0, 0, 8],
        w: 0.85,
        h: 0.52,
        color: "#FFFFFF",
        tail: 1,
      },
    ],
  },
  "negotiator-done": {
    who: "negotiator",
    eyes: "happy",
    mouth: "grin",
    look: [0, 0.2],
    turn: -10,
    tilt: -4,
    hop: 0.15,
    gap: 0.1,
    hands: [
      [-1.3, -0.3, 1],
      [1.35, -0.35, 2.2],
    ],
    props: [{ kind: "badge", at: [1.45, -0.45, 2.85], r: 0.42 }],
  },
  "reviewer-work": {
    who: "reviewer",
    eyes: "open",
    mouth: "smile",
    look: [-0.5, -0.9],
    turn: -12,
    tilt: 3,
    hands: [
      [-1.2, -0.8, 0.8],
      [1.45, -1.1, 0.75],
    ],
    props: [
      { kind: "paper", at: [-1.15, -0.75, 1.2], rot: [-10, 0, 8], w: 1, h: 1.25, accent: "#0FA58C" },
      { kind: "lens", at: [0.95, -1.25, 1.35], rot: none, s: 1.05 },
    ],
  },
  "reviewer-done": {
    who: "reviewer",
    eyes: "happy",
    mouth: "smile",
    look: [0, 0.2],
    turn: -10,
    tilt: -3,
    hands: [
      [-1.4, -0.3, 1],
      [1.4, -0.35, 1.9],
    ],
    props: [{ kind: "badge", at: [1.5, -0.45, 2.5], r: 0.42 }],
  },
};

/** The four together, as in the group picture. */
export const group: Pose[] = [
  {
    who: "negotiator",
    eyes: "open",
    mouth: "smile",
    look: [0.2, 0],
    turn: -10,
    tilt: -2,
    at: [-4.35, 0.3, 0],
    hands: [
      [-1.2, -0.3, 2],
      [1.2, -0.3, 0.9],
    ],
  },
  {
    who: "ivo",
    eyes: "happy",
    mouth: "grin",
    look: [0.2, 0.1],
    turn: -6,
    tilt: -3,
    at: [-1.45, -0.9, 0],
    hands: [
      [-1.5, -0.3, 2.6],
      [1.35, -0.4, 1],
    ],
  },
  {
    who: "collectant",
    eyes: "open",
    mouth: "grin",
    look: [-0.2, 0],
    turn: 4,
    tilt: 2,
    at: [1.5, -0.7, 0],
    hands: [
      [-1.15, -0.3, 0.9],
      [1.25, -0.4, 1],
    ],
    props: [{ kind: "coin", at: [1.3, -0.65, 1.5], rot: [80, 0, -12], r: 0.5 }],
  },
  {
    who: "reviewer",
    eyes: "open",
    mouth: "smile",
    look: [-0.4, 0],
    turn: 14,
    tilt: 2,
    at: [4.55, 0.2, 0],
    hands: [
      [-1.2, -0.4, 0.9],
      [1.45, -0.4, 1],
    ],
    props: [{ kind: "lens", at: [1.55, -0.55, 1.55], rot: none, s: 1 }],
  },
];
