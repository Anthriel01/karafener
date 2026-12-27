/**
 * The shadow stage (v3) and the shades. A lampless shade leaves a stain where it will stand again. On
 * Hayalî's stage the strings are visible: from the lamp at its back to the stolen shadow, so that the
 * lamp is seen to be the thing to swallow. The cloth billows before it takes a side.
 */
import { Group, Mesh, ShaderMaterial, PlaneGeometry, Vector3 } from 'three';
import { lerp, type Vec2 } from '../../core/math';
import type { SimEvent } from '../../sim/contracts/events';
import type { WorldView } from '../../sim/contracts/view';
import { heightAt } from '../../sim/world/terrain';
import { faceOf } from './cloth';
import type { Puffs } from './puffs';
import { Ribbon } from './ribbon';
import { rings, type Ripples, type RingLook } from './rings';

const STAINS = 6;
const THREADS = 3;
const SNAPS = 4;
const SNAP_MS = 620;
const PULL_MS = 1100;

/** Drawn over whatever stands between it and the camera. */
function onTop(ribbon: Ribbon): void {
  (ribbon.mesh.material as ShaderMaterial).depthTest = false;
  ribbon.mesh.renderOrder = 10;
}
const WISP_MS = 650;
/** The echo the last scene leaves for the player to swallow (sim/bosses/mechanics/finale). */
const OWN_SHADOW = 'finale:shadow';
const THREAD = 0xd9d2c4;
const PALE = 0xdfe6dd;
const INK = 0x05090c;

const BILLOW_VERTEX = `
varying vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const BILLOW_FRAGMENT = `
uniform float uT;
uniform float uAlpha;
varying vec2 vAt;
void main() {
  float y = vAt.y * 2.0;
  // Folds hanging from the rail (narrow above, wide below), pushed sideways from the middle.
  float x = vAt.x * 2.0 / (1.0 - 0.3 * y);
  float wave = sin(abs(x) * 13.0 - uT * 13.0 + y * 0.7);
  float body = (1.0 - smoothstep(0.4, 0.85, abs(x))) * (1.0 - smoothstep(0.82, 1.0, abs(y))) * uAlpha;
  // Mostly the dark between the folds: a bright crest would read as fire.
  float alpha = body * smoothstep(0.1, 0.9, abs(wave)) * mix(0.82, 0.45, step(0.0, wave));
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(mix(vec3(0.07, 0.04, 0.025), vec3(0.68, 0.6, 0.46), smoothstep(-0.3, 0.3, wave)), alpha);
  #include <colorspace_fragment>
}
`;

export class ShadowStage {
  readonly root = new Group();
  private readonly stains = rings(STAINS, INK, 3);
  private readonly rims = rings(STAINS, PALE, 4);
  private readonly strings = Array.from({ length: THREADS }, () => {
    const ribbon = new Ribbon(14, THREAD);
    onTop(ribbon);
    return ribbon;
  });
  private readonly snaps = Array.from({ length: SNAPS }, () => ({
    ribbon: new Ribbon(12, THREAD),
    from: new Vector3(),
    to: new Vector3(),
    bow: 0,
    age: SNAP_MS,
  }));
  /** The player drawing their own shadow back in. */
  private readonly pull = { ribbon: new Ribbon(20, INK, false), spine: new Ribbon(20, PALE), from: new Vector3(), age: PULL_MS };
  private readonly billowUniforms = { uT: { value: 0 }, uAlpha: { value: 0 } };
  private readonly billow: Mesh;
  private billowAge = 0;
  private billowLife = 0;
  private readonly look: RingLook = {};
  private readonly draws = rings(3, PALE, 5);
  private wispMs = 0;
  private nextSnap = 0;
  private time = 0;

  constructor(
    private readonly ripples: Ripples,
    private readonly puffs: Puffs,
  ) {
    this.billow = new Mesh(
      new PlaneGeometry(1, 1),
      new ShaderMaterial({
        uniforms: this.billowUniforms,
        vertexShader: BILLOW_VERTEX,
        fragmentShader: BILLOW_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: 2,
      }),
    );
    this.billow.renderOrder = 9;
    this.billow.visible = false;
    for (const ribbon of [this.pull.ribbon, this.pull.spine]) onTop(ribbon);
    this.root.add(this.billow, this.pull.ribbon.mesh, this.pull.spine.mesh, ...this.strings.map((s) => s.mesh), ...this.snaps.map((s) => s.ribbon.mesh));
    for (const r of [...this.stains, ...this.rims, ...this.draws]) this.root.add(r.mesh);
  }

  handle(event: SimEvent, view: WorldView): void {
    if (event.type === 'shade:dissolved') {
      this.smoke(view, event.pos, 8, 0x0b1418, 0.25);
      this.ripples.spawn(event.pos.x, heightAt(view.level, event.pos), event.pos.z, 1.5, 0.45, 420, 0.8, PALE, 0.08, 12);
    } else if (event.type === 'shade:reformed') {
      this.smoke(view, event.pos, 8, 0x0b1418, 1.1);
      this.ripples.spawn(event.pos.x, heightAt(view.level, event.pos), event.pos.z, 0.35, 1.8, 520, 0.85, PALE, 0.1);
    } else if (event.type === 'curtain:ripple') {
      this.ripple(view, event.pos, event.side, event.inMs);
    } else if (event.type === 'hayali:swapped') {
      const a = heightAt(view.level, event.from);
      const b = heightAt(view.level, event.to);
      for (let i = 0; i < 3; i++) {
        this.snap(event.from.x, a + 0.6 + i * 0.5, event.from.z, event.to.x, b + 2.1 - i * 0.6, event.to.z, (i - 1) * 0.6);
      }
      this.smoke(view, event.from, 5, 0x1a1420, 1);
      this.smoke(view, event.to, 5, 0x1a1420, 1);
    } else if (event.type === 'shadow:struck') {
      const y = heightAt(view.level, event.pos);
      for (let i = 0; i < SNAPS; i++) {
        const a = i * 1.7;
        const { x, z } = event.pos;
        this.snap(x + Math.sin(a) * 0.9, y + 0.3 + i * 0.45, z + Math.cos(a) * 0.9, x - Math.sin(a) * 0.9, y + 1.9 - i * 0.4, z - Math.cos(a) * 0.9, i % 2 ? 0.5 : -0.5);
      }
      this.ripples.spawn(event.pos.x, y, event.pos.z, 0.3, 1.6, 380, 0.9, PALE, 0.12, 7);
    } else if (event.type === 'boss:finale') {
      this.finale(view, event.stage, event.pos);
    }
  }

  private finale(view: WorldView, stage: 'kneel' | 'absorbed' | 'lamp-out' | 'done', pos: Readonly<Vec2>): void {
    const y = heightAt(view.level, pos);
    if (stage === 'kneel') {
      for (let i = 0; i < 3; i++) this.ripples.spawn(pos.x, y, pos.z, 4.5, 0.6, 900, 0.75, PALE, 0.1, 0, i * 260);
    } else if (stage === 'absorbed') {
      this.pull.from.set(pos.x, y + 0.9, pos.z);
      this.pull.age = 0;
      this.smoke(view, pos, 8, 0x05090c, 1);
      // It goes in: rings close on the one who swallowed it.
      const at = view.player.pos;
      for (let i = 0; i < 3; i++) this.ripples.spawn(at.x, view.player.height, at.z, 1.9, 0.35, 520, 0.9, PALE, 0.11, 0, 250 + i * 200);
    } else if (stage === 'lamp-out') {
      this.smoke(view, pos, 6, 0x8a989c, 2.3);
      this.ripples.spawn(pos.x, y, pos.z, 4, 0.3, 560, 0.85, PALE, 0.07, 20);
    }
  }

  private smoke(view: WorldView, pos: Readonly<Vec2>, count: number, color: number, lift: number): void {
    const y = heightAt(view.level, pos) + lift;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.puffs.emit(pos.x + Math.sin(a) * 0.35, y + (i % 3) * 0.25, pos.z + Math.cos(a) * 0.35, color, 0.85, 700 + i * 60, Math.sin(a) * 0.5, 0.45, Math.cos(a) * 0.5, 0.8);
    }
  }

  private snap(ax: number, ay: number, az: number, bx: number, by: number, bz: number, bow: number): void {
    const item = this.snaps[this.nextSnap]!;
    this.nextSnap = (this.nextSnap + 1) % SNAPS;
    item.from.set(ax, ay, az);
    item.to.set(bx, by, bz);
    item.bow = bow;
    item.age = 0;
  }

  /** On the near face of the curtain, at the run where it presses; the floor shows which side. */
  private ripple(view: WorldView, pos: Readonly<Vec2>, side: number, ms: number): void {
    let best: ReturnType<typeof faceOf> | null = null;
    let near = Infinity;
    for (const screen of view.screens) {
      if (screen.kind !== 'perde') continue;
      const face = faceOf(screen.rect);
      const run = face.run === 'x' ? pos.x : pos.z;
      const away = Math.max(face.from - run, run - face.to, 0);
      if (away < near) {
        near = away;
        best = face;
      }
    }
    if (!best) return;
    const run = Math.min(best.to - 0.9, Math.max(best.from + 0.9, best.run === 'x' ? pos.x : pos.z));
    const x = best.run === 'x' ? run : best.plane;
    const z = best.run === 'x' ? best.plane : run;
    this.billow.position.set(x, view.player.height + 1.2, z);
    this.billow.rotation.y = best.run === 'x' ? 0 : Math.PI / 2;
    this.billow.scale.set(2.3, 2.1, 1);
    this.billowAge = 0;
    this.billowLife = ms;
    const reach = side * 1.1;
    const fx = best.run === 'x' ? run : best.plane + reach;
    const fz = best.run === 'x' ? best.plane + reach : run;
    const floor = view.player.height;
    for (let i = 0; i < 3; i++) this.ripples.spawn(fx, floor, fz, 0.2, 1.5, ms * 0.7, 0.75, PALE, 0.08, 0, i * ms * 0.15);
  }

  update(view: WorldView, forward: Vector3, alpha: number, dtMs: number): void {
    this.time += dtMs / 1000;
    this.wispMs -= dtMs;
    this.summons(view);
    this.shades(view);
    this.puppet(view, forward, alpha);
    for (const item of this.snaps) {
      item.age += dtMs;
      const t = item.age / SNAP_MS;
      item.ribbon.mesh.visible = t < 1;
      if (t >= 1) continue;
      this.string(item.ribbon, item.from, item.to, item.bow * (1 + t * 2), t * 0.8);
      const u = item.ribbon.uniforms;
      u.uHead.value = 1;
      u.uTail.value = 4;
      u.uAlpha.value = 1 - t * t;
      item.ribbon.commit(0.07, forward, 0.3);
    }
    if (this.billowLife > 0) {
      this.billowAge += dtMs;
      const t = this.billowAge / this.billowLife;
      this.billow.visible = t < 1;
      if (t >= 1) this.billowLife = 0;
      this.billowUniforms.uT.value = this.billowAge / 1000;
      this.billowUniforms.uAlpha.value = Math.min(1, t * 5) * (1 - t ** 3);
    }
    const pull = this.pull;
    pull.age += dtMs;
    const t = pull.age / PULL_MS;
    pull.ribbon.mesh.visible = pull.spine.mesh.visible = t < 1;
    if (t < 1) {
      this.to.set(view.player.pos.x, view.player.height + 0.7, view.player.pos.z);
      this.string(pull.ribbon, pull.from, this.to, 0.9 * (1 - t), 0);
      const u = pull.ribbon.uniforms;
      u.uHead.value = Math.min(1, t * 2);
      u.uTail.value = Math.max(0.15, 1.6 - t * 1.6);
      u.uAlpha.value = 0.95;
      pull.ribbon.commit(0.75 * (1 - t * 0.6), forward, 0.5);
      this.string(pull.spine, pull.from, this.to, 0.9 * (1 - t), 0);
      const s = pull.spine.uniforms;
      s.uHead.value = u.uHead.value;
      s.uTail.value = u.uTail.value;
      s.uAlpha.value = 0.9;
      pull.spine.commit(0.09, forward, 0.3);
    }
  }

  private readonly from = new Vector3();
  private readonly to = new Vector3();

  private string(ribbon: Ribbon, from: Vector3, to: Vector3, bow: number, fall: number): void {
    const points = ribbon.points;
    points.forEach((p, i) => {
      const k = i / (points.length - 1);
      const arc = Math.sin(k * Math.PI);
      p.lerpVectors(from, to, k);
      p.x += arc * bow * 0.5;
      p.y -= arc * (fall + 0.25);
      p.z -= arc * bow * 0.5;
    });
  }

  /** At the end the player's own shadow waits, with rings drawing in towards it: swallow this. */
  private summons(view: WorldView): void {
    const echo = view.echoes.find((c) => c.id === OWN_SHADOW);
    if (!echo) {
      for (const ring of this.draws) ring.hide();
      return;
    }
    const y = heightAt(view.level, echo.pos);
    this.draws.forEach((ring, i) => {
      const t = (this.time * 0.75 + i / this.draws.length) % 1;
      this.look.width = 0.09;
      this.look.dashes = 0;
      this.look.fill = 0;
      ring.show(echo.pos.x, y, echo.pos.z, lerp(2.4, 0.5, t), 0.85 * t, this.look);
    });
  }

  /** Where a shade went out of the light it waits: a dark stain with a restless rim. */
  private shades(view: WorldView): void {
    let used = 0;
    const wisp = this.wispMs <= 0;
    if (wisp) this.wispMs = WISP_MS;
    for (const actor of view.actors) {
      const stain = this.stains[used];
      const rim = this.rims[used];
      if (!stain || !rim || !actor.alive || !actor.dissolved) continue;
      used++;
      this.look.width = 0.55;
      this.look.dashes = 0;
      this.look.fill = 1;
      stain.show(actor.pos.x, actor.height, actor.pos.z, 0.62, 0.62, this.look);
      this.look.width = 0.05;
      this.look.dashes = 9;
      this.look.gap = 0.55;
      this.look.turn = this.time * 0.09 + actor.id;
      this.look.fill = 0;
      rim.show(actor.pos.x, actor.height, actor.pos.z, 0.68 + Math.sin(this.time * 2.4 + actor.id) * 0.06, 0.72, this.look);
      if (wisp) this.puffs.emit(actor.pos.x + Math.sin(this.time * 3 + actor.id) * 0.25, actor.height + 0.15, actor.pos.z, 0x8fa3a8, 0.5, 1100, 0, 0.55, 0, 0.45);
    }
    for (let i = used; i < STAINS; i++) {
      this.stains[i]!.hide();
      this.rims[i]!.hide();
    }
  }

  /** Threads from the lamp at its back down to the stolen shadow. */
  private puppet(view: WorldView, forward: Vector3, alpha: number): void {
    const stage = view.shadowStage;
    const shadow = stage?.shadow;
    const lamp = stage?.backlightLampId ? view.lamps.find((l) => l.id === stage.backlightLampId) : undefined;
    if (!shadow || !lamp || !lamp.lit) {
      for (const s of this.strings) s.mesh.visible = false;
      return;
    }
    const x = lerp(shadow.prevPos.x, shadow.pos.x, alpha);
    const z = lerp(shadow.prevPos.z, shadow.pos.z, alpha);
    const y = view.player.height;
    this.from.set(lamp.pos.x, heightAt(view.level, lamp.pos) + 2.25, lamp.pos.z);
    this.strings.forEach((ribbon, i) => {
      // Head and both hands.
      const hand = i - 1;
      this.to.set(x + hand * 0.34, y + (hand === 0 ? 1.85 : 0.95), z - hand * 0.34);
      this.string(ribbon, this.from, this.to, hand * 0.35, Math.sin(this.time * 1.7 + i) * 0.08);
      const u = ribbon.uniforms;
      // A pulse runs from the lamp to the puppet.
      u.uHead.value = 1;
      u.uTail.value = 5;
      u.uAlpha.value = 0.6 + 0.35 * Math.max(0, Math.sin(this.time * 4 - i));
      ribbon.mesh.visible = true;
      ribbon.commit(0.085, forward, 0.1);
    });
  }

  clear(): void {
    this.billowLife = 0;
    this.billow.visible = false;
    this.pull.age = PULL_MS;
    this.pull.ribbon.mesh.visible = this.pull.spine.mesh.visible = false;
    for (const s of this.strings) s.mesh.visible = false;
    for (const s of this.snaps) {
      s.age = SNAP_MS;
      s.ribbon.mesh.visible = false;
    }
    for (const r of [...this.stains, ...this.rims, ...this.draws]) r.hide();
  }

  dispose(): void {
    this.billow.geometry.dispose();
    (this.billow.material as ShaderMaterial).dispose();
    this.pull.ribbon.dispose();
    this.pull.spine.dispose();
    for (const s of this.strings) s.dispose();
    for (const s of this.snaps) s.ribbon.dispose();
    for (const r of [...this.stains, ...this.rims, ...this.draws]) r.dispose();
  }
}
