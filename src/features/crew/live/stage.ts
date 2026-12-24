import {
  AmbientLight,
  DirectionalLight,
  Group,
  Matrix4,
  Mesh,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { body, eyes, mouth, prop, type Body } from "./build";
import { group as together, poses, type Eyes, type Mouth, type Pose } from "./poses";

/*
 * Draws the live characters. One WebGL renderer serves the whole page and
 * copies each picture onto a plain canvas, so the browser's limit on 3D
 * canvases never matters. It draws only while something is moving.
 */

export type LivePose = keyof typeof poses | "crew";

/** Room around the picture, so a hop or a wave isn't cut off. */
export const MARGIN = 0.16;
/** How long a character keeps watching after the last movement. */
const ATTENTION = 3200;

/** A number that moves to its goal like a weight on a spring. */
class Spring {
  v = 0;
  goal: number;
  constructor(
    public x: number,
    private stiffness = 150,
    private damping = 17,
  ) {
    this.goal = x;
  }
  step(dt: number) {
    this.v += (this.stiffness * (this.goal - this.x) - this.damping * this.v) * dt;
    this.x += this.v * dt;
    if (Math.abs(this.v) > 0.002 || Math.abs(this.goal - this.x) > 0.0008) return true;
    this.x = this.goal;
    this.v = 0;
    return false;
  }
}

class Actor {
  private parts: Body;
  private springs: Record<string, Spring> = {};
  private props: { node: Group; size: Spring; spin: Spring | null; angle: number }[] = [];
  private faces = new Map<string, Group>();
  private blinkAt = 0;
  private happyUntil = 0;
  constructor(
    world: Group,
    public pose: Pose,
    entering: boolean,
  ) {
    this.parts = body(pose.who, world);
    this.parts.root.position.set(...(pose.at ?? [0, 0, 0]));
    this.apply(pose, true);
    if (entering) {
      this.springs.size.x = 0.7;
      this.springs.hop.v = 2.4;
    }
  }
  private aim(name: string, goal: number, jump: boolean, stiffness?: number, damping?: number) {
    const s = (this.springs[name] ??= new Spring(goal, stiffness, damping));
    s.goal = goal;
    if (jump) s.x = goal;
  }
  apply(pose: Pose, jump = false) {
    const changed = pose !== this.pose;
    this.pose = pose;
    this.aim("size", 1, jump);
    this.aim("turn", pose.turn, jump);
    this.aim("tilt", pose.tilt, jump);
    this.aim("hop", pose.hop ?? 0, jump, 190, 12);
    this.aim("gap", pose.gap ?? 0, jump, 190, 12);
    pose.hands.forEach((spot, i) =>
      spot.forEach((n, axis) => this.aim(`hand${i}${axis}`, n, jump, 130, 13)),
    );
    this.watch(null, jump);
    if (!changed && !jump) return;
    for (const p of this.props) p.size.goal = 0;
    for (const p of pose.props ?? []) {
      const size = new Spring(jump ? 1 : 0, 180, 14);
      size.goal = 1;
      // A new coin spins to a stop.
      const spin = p.kind === "coin" ? new Spring(jump ? 0 : Math.PI * 4, 14, 6) : null;
      if (spin) spin.goal = 0;
      const node = prop(this.parts.root, p);
      this.props.push({ node, size, spin, angle: node.rotation.z });
    }
    if (changed) {
      this.blinkAt = performance.now();
      this.springs.hop.v += 1.3;
    }
  }
  /** Looks at a point (-1 to 1 each way), or back to where the pose looks. */
  watch(at: { x: number; y: number } | null, jump = false) {
    this.aim("lookX", at ? at.x * 1.15 : this.pose.look[0], jump, 120, 18);
    this.aim("lookY", at ? at.y : this.pose.look[1], jump, 120, 18);
    this.aim("yaw", at ? at.x * 17 - this.pose.turn * 0.6 : 0, jump, 70, 14);
    this.aim("pitch", at ? -at.y * 9 : 0, jump, 70, 14);
  }
  blink() {
    this.blinkAt = performance.now();
  }
  jump(strength = 1) {
    this.springs.hop.v = 4.2 * strength;
    this.springs.gap.v = 1.6;
    this.springs.tilt.v = (this.pose.tilt < 0 ? 60 : -60) * strength;
    for (const p of this.props) if (p.spin) p.spin.v = 22;
    this.happyUntil = performance.now() + 1100;
  }
  nod(push: number) {
    this.springs.gap.v += push;
    this.springs.pitch.v += push * 40;
  }
  private wear(kind: "eyes" | "mouth", name: string) {
    const key = kind + name;
    if (!this.faces.has(key)) {
      const { face, front } = this.parts;
      this.faces.set(
        key,
        kind === "eyes" ? eyes(face, name as Eyes, front) : mouth(face, name as Mouth, front),
      );
    }
    for (const [k, node] of this.faces) if (k.startsWith(kind)) node.visible = k === key;
    return this.faces.get(key)!;
  }
  step(dt: number, now: number) {
    let moving = false;
    for (const s of Object.values(this.springs)) moving = s.step(dt) || moving;
    for (const p of this.props) {
      moving = p.size.step(dt) || moving;
      if (!p.spin) continue;
      moving = p.spin.step(dt) || moving;
      p.node.rotation.z = p.angle + p.spin.x;
    }
    this.props = this.props.filter((p) => {
      if (p.size.goal || p.size.x > 0.02) return true;
      p.node.removeFromParent();
      return false;
    });
    const n = (name: string) => this.springs[name].x;
    const rad = Math.PI / 180;
    const { root, foot, torso, head, face, glasses, hands, headZ } = this.parts;
    const hop = n("hop");
    const gap = n("gap");
    root.rotation.z = n("turn") * rad;
    root.scale.setScalar(n("size"));
    foot.position.z = 0.22 + Math.max(hop, 0) * 0.4;
    torso.position.z = 0.78 + Math.max(hop, -0.12) * 0.7 + Math.max(gap, -0.1) * 0.5;
    torso.rotation.z = n("yaw") * 0.35 * rad;
    head.position.z = headZ + Math.max(hop, -0.12) + Math.max(gap, -0.1);
    head.rotation.set(n("pitch") * rad, n("tilt") * rad, n("yaw") * rad, "ZYX");
    face.position.set(n("lookX") * 0.16, 0, n("lookY") * 0.12 + 0.03);
    glasses?.position.set(n("lookX") * 0.16, 0, n("lookY") * 0.12 + 0.05);
    hands.forEach((hand, i) =>
      hand.position.set(
        n(`hand${i}0`),
        n(`hand${i}1`),
        n(`hand${i}2`) + (hop - (this.pose.hop ?? 0)) * 0.8,
      ),
    );
    for (const p of this.props)
      p.node.scale.setScalar(Math.max(p.size.x, 0.001) * (p.node.userData.size ??= p.node.scale.x));

    const happy = now < this.happyUntil;
    const lids = this.wear("eyes", happy ? "happy" : this.pose.eyes);
    this.wear("mouth", happy ? "grin" : this.pose.mouth);
    const t = (now - this.blinkAt) / 170;
    lids.scale.z = t < 1 && t >= 0 ? 1 - 0.92 * Math.sin(t * Math.PI) : 1;
    return moving || happy || t < 1;
  }
  remove() {
    this.parts.root.removeFromParent();
  }
}

type Frame = { x: number; y: number; w: number; h: number };
const near = 1;
const far = 60;

export class View {
  visible = true;
  private scene = new Scene();
  private world = new Group();
  private camera = new PerspectiveCamera();
  private actors: Actor[] = [];
  private frame: Record<"x" | "y" | "u", Spring> | null = null;
  private fit: Frame = { x: 0, y: 0, w: 1, h: 1 };
  private context: CanvasRenderingContext2D | null;
  private box = { w: 0, h: 0 };
  private blinks = 0;
  private timer = 0;
  dirty = true;

  constructor(
    private canvas: HTMLCanvasElement,
    pose: LivePose,
    private stage: Stage,
  ) {
    this.context = canvas.getContext("2d");
    this.world.rotation.x = -Math.PI / 2; // The poses are z-up.
    this.scene.add(this.world);
    this.scene.environment = stage.room;
    this.scene.environmentIntensity = 0.34;
    this.scene.add(new AmbientLight("#F1F4FF", 0.5));
    const key = new DirectionalLight("#FFF6EA", 1.75);
    key.position.set(-4, 7.5, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 6;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.03;
    const reach = pose === "crew" ? 7 : 3.4;
    Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach });
    key.target.position.set(0, 1.4, 0);
    const fill = new DirectionalLight("#DCE8FF", 0.4);
    fill.position.set(5, 3, 4);
    const rim = new DirectionalLight("#FFFFFF", 1.1);
    rim.position.set(1.5, 5, -5);
    this.scene.add(key, key.target, fill, rim);
    const crew = pose === "crew";
    const aim = crew ? new Vector3(0.5, 1.65, 0) : new Vector3(0, 1.62, 0);
    this.camera.position.set(aim.x, aim.y + (crew ? 2.6 : 2.2), crew ? 22 : 13);
    this.camera.lookAt(aim);
    this.camera.updateMatrixWorld();
    this.set(pose);
    this.size();
  }

  set(pose: LivePose) {
    const cast = pose === "crew" ? together : [poses[pose]];
    const first = !this.actors.length;
    cast.forEach((next, i) => {
      const now = this.actors[i];
      if (now?.pose.who === next.who) return now.apply(next);
      now?.remove();
      this.actors[i] = new Actor(this.world, next, !first);
    });
    this.measure(cast);
    this.blinks = 4;
    this.rest();
    this.stage.wake();
  }

  /** Finds where the finished pose sits, so it fills the box like the picture. */
  private measure(cast: Pose[]) {
    const world = new Group();
    world.rotation.x = -Math.PI / 2;
    const still = cast.map((pose) => new Actor(world, pose, false));
    still.forEach((a) => a.step(0, Infinity));
    world.updateMatrixWorld(true);
    const at = new Vector3();
    const toView = new Matrix4();
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    world.traverseVisible((node) => {
      if (!(node instanceof Mesh)) return;
      toView.multiplyMatrices(this.camera.matrixWorldInverse, node.matrixWorld);
      const points = node.geometry.getAttribute("position");
      for (let i = 0; i < points.count; i += 3) {
        at.fromBufferAttribute(points, i).applyMatrix4(toView);
        const x = at.x / -at.z;
        const y = at.y / -at.z;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    });
    this.fit = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
    this.place();
  }
  private place() {
    const { w, h } = this.box;
    if (!w || !h) return;
    const u = Math.max(this.fit.w / w, this.fit.h / h);
    // Springs work in whole pixels of a 600px picture, so they settle evenly.
    const goal = { x: this.fit.x * 100, y: this.fit.y * 100, u: u * 10000 };
    if (!this.frame) {
      this.frame = { x: new Spring(goal.x), y: new Spring(goal.y), u: new Spring(goal.u) };
      return;
    }
    for (const k of ["x", "y", "u"] as const) this.frame[k].goal = goal[k];
  }
  /** Reads the space on the page. Only called when it changes. */
  size() {
    const box = this.canvas.parentElement?.getBoundingClientRect();
    if (!box || !box.width || !box.height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const parent = this.canvas.parentElement!;
    // Layout size: a tilted card must not change the drawing size.
    this.box = { w: parent.offsetWidth, h: parent.offsetHeight };
    const width = Math.round(this.box.w * (1 + MARGIN * 2) * scale);
    const height = Math.round(this.box.h * (1 + MARGIN * 2) * scale);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.frame = null;
    }
    this.place();
    this.dirty = true;
    this.stage.wake();
  }

  watch(x: number, y: number) {
    if (!this.visible) return;
    const box = this.canvas.getBoundingClientRect();
    if (!box.width) return;
    this.actors.forEach((actor, i) => {
      const middle = box.left + (box.width * (i + 0.5)) / this.actors.length;
      const limit = (n: number) => Math.max(-1, Math.min(1, n));
      actor.watch({
        x: limit((x - middle) / 420),
        y: limit((box.top + box.height * 0.4 - y) / 360),
      });
    });
    this.blinks = 4;
    this.rest();
  }
  /** Looks away again after a while, blinks a few times, then stays still. */
  private rest() {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.actors.forEach((a) => a.watch(null));
      this.blinkLater();
      this.stage.wake();
    }, ATTENTION);
  }
  private blinkLater() {
    if (this.blinks-- <= 0) return;
    this.timer = window.setTimeout(
      () => {
        this.actors[Math.floor(Math.random() * this.actors.length)].blink();
        this.stage.wake();
        this.blinkLater();
      },
      2200 + Math.random() * 2600,
    );
  }
  /** Reacts to a tap. In the group, the one that was tapped. */
  tap(x: number) {
    const box = this.canvas.getBoundingClientRect();
    const i = Math.floor(((x - box.left) / box.width) * this.actors.length);
    this.actors[Math.max(0, Math.min(this.actors.length - 1, i))]?.jump();
    this.stage.wake();
  }
  cheer() {
    this.actors.forEach((a) => a.jump(0.6));
    this.stage.wake();
  }
  nod(push: number) {
    if (this.visible) this.actors.forEach((a) => a.nod(push));
  }

  draw(dt: number, now: number, renderer: WebGLRenderer) {
    if (!this.frame) this.place();
    if (!this.frame || !this.context) return false;
    let moving = false;
    for (const a of this.actors) moving = a.step(dt, now) || moving;
    for (const s of Object.values(this.frame)) moving = s.step(dt) || moving;
    if (!moving && !this.dirty) return false;
    this.dirty = moving;
    const { width, height } = this.canvas;
    const u = this.frame.u.x / 10000;
    const halfW = (u * this.box.w * (1 + MARGIN * 2)) / 2;
    const halfH = (u * this.box.h * (1 + MARGIN * 2)) / 2;
    const x = this.frame.x.x / 100;
    const y = this.frame.y.x / 100;
    this.camera.projectionMatrix.makePerspective(x - halfW, x + halfW, y + halfH, y - halfH, near, far);
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    this.stage.fit(width, height);
    const full = renderer.domElement.height;
    renderer.setViewport(0, 0, width, height);
    renderer.setScissor(0, 0, width, height);
    renderer.render(this.scene, this.camera);
    this.context.clearRect(0, 0, width, height);
    this.context.drawImage(renderer.domElement, 0, full - height, width, height, 0, 0, width, height);
    return moving;
  }
  close() {
    clearTimeout(this.timer);
    this.stage.leave(this);
  }
}

class Stage {
  private renderer: WebGLRenderer;
  private views = new Set<View>();
  private raf = 0;
  private last = 0;
  private scrolled = 0;
  room: Scene["environment"];
  constructor(private onLost: () => void) {
    this.renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(2, 2, false);
    this.renderer.setScissorTest(true);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    const maker = new PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.room = maker.fromScene(room, 0.04).texture;
    room.dispose();
    maker.dispose();
    this.renderer.domElement.addEventListener("webglcontextlost", this.onLost);
  }
  enter(canvas: HTMLCanvasElement, pose: LivePose) {
    if (!this.views.size) this.listen(true);
    const view = new View(canvas, pose, this);
    this.views.add(view);
    this.wake();
    return view;
  }
  leave(view: View) {
    this.views.delete(view);
    if (!this.views.size) this.listen(false);
  }
  /** Grows the shared drawing area. It never shrinks, which avoids flicker. */
  fit(width: number, height: number) {
    const c = this.renderer.domElement;
    if (c.width >= width && c.height >= height) return;
    this.renderer.setSize(Math.max(c.width, width), Math.max(c.height, height), false);
  }
  wake() {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }
  private tick = (now: number) => {
    // Small steps keep the springs steady after a slow frame.
    const dt = Math.min((now - this.last) / 1000, 0.04);
    this.last = now;
    let moving = false;
    for (const view of this.views)
      if (view.visible) moving = view.draw(dt, now, this.renderer) || moving;
    this.raf = moving ? requestAnimationFrame(this.tick) : 0;
  };
  private look(x: number, y: number) {
    for (const view of this.views) view.watch(x, y);
    this.wake();
  }
  private onPointer = (e: PointerEvent) => this.look(e.clientX, e.clientY);
  /** While someone types, the character reads along. */
  private onType = (e: Event) => {
    if (!(e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement)) return;
    const box = e.target.getBoundingClientRect();
    const along = Math.min(1, ((e.target.value?.length ?? 0) % 60) / 60);
    this.look(box.left + box.width * along, box.top + box.height / 2);
  };
  private onScroll = () => {
    const moved = window.scrollY - this.scrolled;
    this.scrolled = window.scrollY;
    if (Math.abs(moved) < 4) return;
    for (const view of this.views) view.nod(Math.max(-0.14, Math.min(0.14, moved / 400)));
    this.wake();
  };
  private listen(on: boolean) {
    const change = on ? window.addEventListener : window.removeEventListener;
    const quiet = { passive: true };
    change("pointermove", this.onPointer as EventListener, quiet);
    change("pointerdown", this.onPointer as EventListener, quiet);
    change("focusin", this.onType, quiet);
    change("input", this.onType, quiet);
    change("scroll", this.onScroll, quiet);
    this.scrolled = window.scrollY;
  }
}

let stage: Stage | null = null;
let broken = false;
const lost = new Set<() => void>();
/** Adds a character to a canvas. Returns null where 3D isn't available. */
export function join(canvas: HTMLCanvasElement, pose: LivePose, onLost: () => void) {
  if (broken) return null;
  try {
    stage ??= new Stage(() => {
      broken = true;
      for (const tell of lost) tell();
    });
    const view = stage.enter(canvas, pose);
    lost.add(onLost);
    return {
      view,
      close() {
        lost.delete(onLost);
        view.close();
      },
    };
  } catch {
    broken = true;
    return null;
  }
}
