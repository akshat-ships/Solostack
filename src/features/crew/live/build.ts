import {
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Eyes, Mouth, Name, Prop, Spot } from "./poses";

/* Real 3D parts for the crew. Shapes and colours match the still pictures. */

const INK = "#0E1533";
const BLUE = "#2A62F0";
const ORANGE = "#FF6E33";
const LINES = "#C3CEE6";
const cast: Record<Name, { head: [number, number, number, number]; cols: [string, string, string] }> = {
  ivo: { head: [2.5, 1.35, 1.12, 0.56], cols: [BLUE, "#6E97FA", "#B4CAFF"] },
  collectant: { head: [1.78, 1.2, 1.72, 0.6], cols: [ORANGE, "#FFA070", "#FFD0B5"] },
  negotiator: { head: [1.5, 1.2, 1.98, 0.6], cols: ["#F6B51E", "#FBCE62", "#FDE6AC"] },
  reviewer: { head: [2.02, 1.2, 1.42, 0.3], cols: ["#0FA58C", "#5CC9B6", "#B2E8DD"] },
};

// Materials and shapes are shared by every character on the page.
const materials = new Map<string, MeshPhysicalMaterial>();
function mat(color: string, roughness = 0.38, coat = 0.25, opacity = 1) {
  const key = [color, roughness, coat, opacity].join();
  let m = materials.get(key);
  if (!m) {
    m = new MeshPhysicalMaterial({
      color,
      roughness,
      clearcoat: coat,
      clearcoatRoughness: 0.25,
      transparent: opacity < 1,
      opacity,
    });
    materials.set(key, m);
  }
  return m;
}
const shapes = new Map<string, BufferGeometry>();
function shape(key: string, make: () => BufferGeometry) {
  let g = shapes.get(key);
  if (!g) shapes.set(key, (g = make()));
  return g;
}

function put(mesh: Mesh, parent: Group, at: Spot = [0, 0, 0]) {
  mesh.position.set(...at);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
export function group(parent: Group, at: Spot = [0, 0, 0], rot: Spot = [0, 0, 0]) {
  const g = new Group();
  g.position.set(...at);
  g.rotation.set(...(rot.map(MathUtils.degToRad) as Spot), "ZYX");
  parent.add(g);
  return g;
}
type Mat = MeshPhysicalMaterial;
function slab(parent: Group, m: Mat, [w, d, h]: Spot, r: number, at?: Spot) {
  const radius = Math.min(r, (Math.min(w, d, h) / 2) * 0.985);
  return put(
    new Mesh(
      shape(`slab${[w, d, h, radius]}`, () => new RoundedBoxGeometry(w, d, h, 8, radius)),
      m,
    ),
    parent,
    at,
  );
}
function ball(parent: Group, m: Mat, r: number, at?: Spot, scale: Spot = [1, 1, 1]) {
  const mesh = put(
    new Mesh(
      shape("ball", () => new SphereGeometry(1, 32, 20)),
      m,
    ),
    parent,
    at,
  );
  mesh.scale.set(r * scale[0], r * scale[1], r * scale[2]);
  return mesh;
}
// Facing the viewer, unlike the file's default of lying flat.
function disc(parent: Group, m: Mat, r: number, depth: number, at?: Spot) {
  return put(
    new Mesh(
      shape(`disc${[r, depth]}`, () => new CylinderGeometry(r, r, depth, 48)),
      m,
    ),
    parent,
    at,
  );
}
function ring(parent: Group, m: Mat, R: number, r: number, at?: Spot) {
  const mesh = put(
    new Mesh(
      shape(`ring${[R, r]}`, () => new TorusGeometry(R, r, 14, 56)),
      m,
    ),
    parent,
    at,
  );
  mesh.rotation.x = Math.PI / 2;
  return mesh;
}
/** Straight strokes with round ends. */
function stroke(parent: Group, m: Mat, r: number, points: Spot[]) {
  for (let i = 1; i < points.length; i++) {
    const a = new Vector3(...points[i - 1]);
    const line = new Vector3(...points[i]).sub(a);
    const length = line.length();
    const mesh = put(
      new Mesh(
        shape(`line${r},${length.toFixed(4)}`, () => new CapsuleGeometry(r, length, 6, 12)),
        m,
      ),
      parent,
    );
    mesh.position.copy(a).addScaledVector(line, 0.5);
    mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), line.normalize());
  }
}
function curve(parent: Group, m: Mat, r: number, points: Spot[]) {
  put(
    new Mesh(
      shape(`curve${r},${points.map((p) => p.map((n) => n.toFixed(3)))}`, () => {
        const path = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
        return new TubeGeometry(path, Math.max(20, points.length * 2), r, 10);
      }),
      m,
    ),
    parent,
  );
  ball(parent, m, r, points[0]);
  ball(parent, m, r, points[points.length - 1]);
}
function arc(R: number, from: number, to: number, [x, y, z]: Spot): Spot[] {
  return Array.from({ length: 13 }, (_, i) => {
    const a = MathUtils.degToRad(from + ((to - from) * i) / 12);
    return [x + R * Math.cos(a), y, z + R * Math.sin(a)];
  });
}

export function eyes(parent: Group, kind: Eyes, y: number) {
  const g = group(parent);
  const ink = mat(INK, 0.18, 0.6);
  const white = mat("#FFFFFF", 0.3);
  for (const side of [-1, 1]) {
    const x = side * 0.36;
    if (kind === "open") {
      ball(g, ink, 0.135, [x, y + 0.02, 0], [1, 0.45, 1.5]);
      ball(g, white, 0.042, [x + 0.04, y - 0.045, 0.085], [1, 0.5, 1]);
    } else if (kind === "wide") {
      ball(g, ink, 0.155, [x, y + 0.02, 0.02], [1, 0.45, 1.55]);
      ball(g, white, 0.05, [x + 0.045, y - 0.05, 0.12], [1, 0.5, 1]);
    } else if (kind === "focus") {
      ball(g, ink, 0.135, [x, y + 0.02, -0.03], [1.05, 0.45, 0.95]);
      ball(g, white, 0.036, [x + 0.04, y - 0.045, 0.02], [1, 0.5, 1]);
      const from = side < 0 ? 55 : 45;
      curve(g, ink, 0.03, arc(0.17, from, from + 80, [x, y, 0.14]));
    } else curve(g, ink, 0.046, arc(0.15, 15, 165, [x, y, -0.06]));
  }
  return g;
}
export function mouth(parent: Group, kind: Mouth, y: number) {
  const g = group(parent);
  const ink = mat(INK, 0.18, 0.6);
  if (kind === "smile") curve(g, ink, 0.032, arc(0.13, 205, 335, [0, y, -0.2]));
  if (kind === "flat")
    stroke(g, ink, 0.03, [
      [-0.08, y, -0.27],
      [0.08, y, -0.27],
    ]);
  if (kind === "o") ball(g, ink, 0.06, [0, y + 0.02, -0.28], [1, 0.45, 1.1]);
  if (kind === "grin") {
    // The lower half of a ball, closed on top.
    const half = shape("grin", () => {
      const s = new SphereGeometry(0.17, 32, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
      return s.rotateX(Math.PI / 2);
    });
    put(new Mesh(half, ink), g, [0, y + 0.03, -0.2]).scale.set(1, 0.4, 1);
    const lid = shape("lid", () => new CylinderGeometry(0.17, 0.17, 0.004, 32).rotateX(Math.PI / 2));
    put(new Mesh(lid, ink), g, [0, y + 0.03, -0.2]).scale.set(1, 0.4, 1);
  }
  return g;
}

export type Body = {
  root: Group;
  foot: Group;
  torso: Group;
  head: Group;
  /** Eyes, mouth and glasses move together when it looks around. */
  face: Group;
  glasses: Group | null;
  hands: [Mesh, Mesh];
  /** Half the head's depth, where the face sits. */
  front: number;
  headZ: number;
};
export function body(who: Name, parent: Group): Body {
  const {
    head: [w, d, h, r],
    cols,
  } = cast[who];
  const [hm, tm, fm] = cols.map((c) => mat(c));
  const black = mat(INK, 0.25, 0.5);
  const root = group(parent);
  const foot = group(root);
  slab(foot, fm, [1.02, 0.86, 0.4], 0.2);
  const torso = group(root);
  slab(torso, tm, [1.5, 1.05, 0.56], 0.28);
  const head = group(root);
  slab(head, hm, [w, d, h], r);
  const face = group(head);
  let glasses: Group | null = null;
  const front = -d / 2;
  if (who === "ivo") {
    stroke(head, tm, 0.05, [
      [0, 0, h / 2 - 0.05],
      [0.06, 0, h / 2 + 0.3],
    ]);
    ball(head, mat(ORANGE), 0.15, [0.08, 0, h / 2 + 0.42]);
  }
  if (who === "collectant") slab(head, tm, [w * 0.56, 0.86, 0.2], 0.1, [0, 0, h / 2 + 0.09]);
  if (who === "negotiator") {
    const band = Array.from({ length: 31 }, (_, i): Spot => {
      const a = MathUtils.degToRad(i * 6);
      return [(w / 2 + 0.06) * Math.cos(a), 0, (h / 2 + 0.07) * Math.abs(Math.sin(a)) ** 0.55];
    });
    curve(head, black, 0.055, band);
    for (const side of [-1, 1])
      slab(head, black, [0.2, 0.5, 0.56], 0.09, [side * (w / 2 + 0.05), 0, -0.02]);
    stroke(head, black, 0.03, [
      [-w / 2 - 0.08, -0.2, -0.25],
      [-w / 2 - 0.02, -0.55, -0.5],
      [-0.42, -0.78, -0.58],
    ]);
    ball(head, mat(ORANGE), 0.085, [-0.4, -0.79, -0.58]);
  }
  if (who === "reviewer") {
    glasses = group(head);
    for (const side of [-1, 1]) ring(glasses, black, 0.3, 0.042, [side * 0.37, front - 0.06, 0]);
    stroke(glasses, black, 0.036, [
      [-0.08, front - 0.06, 0.04],
      [0.08, front - 0.06, 0.04],
    ]);
  }
  const hand = () => ball(root, hm, 0.23, undefined, [1, 0.85, 1.05]);
  return { root, foot, torso, head, face, glasses, hands: [hand(), hand()], front, headZ: 1.12 + h / 2 };
}

export function prop(parent: Group, p: Prop) {
  const g = group(parent, p.at, "rot" in p ? p.rot : undefined);
  const white = mat("#FFFFFF", 0.4);
  if (p.kind === "coin") {
    // The file lays coins flat, then stands them up with `rot`.
    const face = group(g, [0, 0, 0], [-90, 0, 0]);
    const dark = mat("#E79A0C", 0.35, 0.3);
    disc(face, mat("#FFC42E", 0.28, 0.5), p.r, 0.17);
    ring(face, dark, p.r * 0.8, 0.025, [0, -0.085, 0]);
    const s = p.r * 0.42;
    const y = -0.1;
    const line = p.r * 0.075;
    stroke(face, dark, line, [
      [-s, y, s],
      [s, y, s],
    ]);
    stroke(face, dark, line, [
      [-s, y, s * 0.42],
      [s, y, s * 0.42],
    ]);
    curve(face, dark, line, [
      [-s, y, s],
      [s * 0.1, y, s * 0.9],
      [s * 0.38, y, s * 0.42],
      [s * 0.1, y, -0.06 * s],
      [-s, y, -0.16 * s],
    ]);
    stroke(face, dark, line, [
      [-s * 0.8, y, -0.16 * s],
      [s * 0.55, y, -s * 1.15],
    ]);
  }
  if (p.kind === "paper") {
    const line = mat(LINES, 0.5);
    slab(g, mat("#FFFFFF", 0.5, 0.1), [p.w, 0.07, p.h], 0.1);
    slab(g, mat(p.accent), [p.w * 0.45, 0.03, 0.1], 0.05, [-p.w * 0.18, -0.045, p.h * 0.33]);
    for (let i = 0; i < 3; i++)
      slab(g, line, [p.w * (i < 2 ? 0.72 : 0.5), 0.03, 0.065], 0.03, [
        -p.w * (i < 2 ? 0.04 : 0.15),
        -0.045,
        p.h * (0.13 - 0.15 * i),
      ]);
  }
  if (p.kind === "bubble") {
    const m = mat(p.color);
    slab(g, m, [p.w, 0.24, p.h], 0.2);
    slab(g, m, [0.26, 0.2, 0.26], 0.05, [p.tail * p.w * 0.24, 0, -p.h * 0.45]).rotation.y = Math.PI / 4;
    const dot = mat(p.color === "#FFFFFF" ? BLUE : "#FFFFFF");
    for (const i of [-1, 0, 1]) ball(g, dot, 0.065, [i * 0.21, -0.13, 0.02], [1, 0.5, 1]);
  }
  if (p.kind === "lens") {
    g.scale.setScalar(p.s);
    ring(g, mat(INK, 0.25, 0.5), 0.38, 0.065);
    disc(g, mat("#CFF3FF", 0.05, 1, 0.35), 0.36, 0.03);
    stroke(g, mat(ORANGE), 0.085, [
      [0.27, 0, -0.3],
      [0.62, 0, -0.72],
    ]);
  }
  if (p.kind === "phone") {
    slab(g, mat(INK, 0.25, 0.5), [0.62, 0.11, 1.12], 0.12);
    slab(g, mat("#EAF1FF", 0.4), [0.52, 0.03, 0.96], 0.07, [0, -0.055, 0]);
    slab(g, mat(LINES), [0.3, 0.03, 0.12], 0.05, [-0.07, -0.08, 0.25]);
    slab(g, mat(ORANGE), [0.34, 0.03, 0.16], 0.06, [0.05, -0.08, 0.02]);
  }
  if (p.kind === "badge") {
    disc(g, mat("#0C9A6B"), p.r, 0.16);
    const r = p.r;
    stroke(g, white, 0.05, [
      [-r * 0.42, -0.1, 0],
      [-r * 0.1, -0.1, -r * 0.32],
      [r * 0.45, -0.1, r * 0.36],
    ]);
  }
  if (p.kind === "clock") {
    disc(g, white, p.r, 0.2);
    ring(g, mat(INK, 0.3), p.r, 0.07, [0, -0.02, 0]);
    stroke(g, mat(INK), 0.035, [
      [0, -0.12, 0],
      [0, -0.12, p.r * 0.6],
    ]);
    stroke(g, mat(ORANGE), 0.035, [
      [0, -0.12, 0],
      [p.r * 0.42, -0.12, -p.r * 0.1],
    ]);
  }
  return g;
}
