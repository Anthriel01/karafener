/** The one flat ring every floor mark is made of: solid or broken, with an optional hatched floor inside. */
import { Color, type ShaderMaterial } from 'three';
import { decal, decalMaterial, DECAL_Y } from './ground';

const FRAGMENT = `
uniform float uRadius;   // metres
uniform float uWidth;    // line width, metres
uniform float uDashes;   // 0 = whole circle
uniform float uGap;      // share of each dash left open
uniform float uTurn;     // turns the dashes, in turns
uniform float uFill;     // hatched floor inside the line
uniform float uAlpha;
uniform vec3 uColor;
void main() {
  float r = length(vLocal) * uRadius;
  float edge = uRadius - uWidth;
  float line = smoothstep(edge - uWidth * 0.6, edge, r) * (1.0 - smoothstep(uRadius - uWidth * 0.4, uRadius, r));
  if (uDashes > 0.0) line *= step(uGap, fract((atan(vLocal.x, vLocal.y) / 6.28318 + uTurn) * uDashes));
  float inside = step(r, edge) * uFill * step(0.55, fract((vAt.x - vAt.z) * 2.4));
  float alpha = max(line, inside) * uAlpha;
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(uColor, alpha);
  #include <colorspace_fragment>
}
`;

export interface RingLook {
  width?: number;
  dashes?: number;
  gap?: number;
  turn?: number;
  fill?: number;
}

export class Ring {
  private readonly uniforms = {
    uRadius: { value: 1 },
    uWidth: { value: 0.05 },
    uDashes: { value: 0 },
    uGap: { value: 0.4 },
    uTurn: { value: 0 },
    uFill: { value: 0 },
    uAlpha: { value: 0 },
    uColor: { value: new Color() },
  };
  readonly mesh;

  constructor(color: number, order = 4) {
    this.uniforms.uColor.value.setHex(color);
    this.mesh = decal(decalMaterial(FRAGMENT, this.uniforms), order);
  }

  get color(): Color {
    return this.uniforms.uColor.value;
  }

  /** `y` is the floor height; the decal offset is added here. */
  show(x: number, y: number, z: number, radius: number, alpha: number, look: RingLook = {}): void {
    const u = this.uniforms;
    this.mesh.visible = alpha > 0.005 && radius > 0.02;
    this.mesh.position.set(x, y + DECAL_Y, z);
    this.mesh.scale.setScalar(radius * 2);
    u.uRadius.value = radius;
    u.uAlpha.value = alpha;
    u.uWidth.value = look.width ?? 0.05;
    u.uDashes.value = look.dashes ?? 0;
    u.uGap.value = look.gap ?? 0.4;
    u.uTurn.value = look.turn ?? 0;
    u.uFill.value = look.fill ?? 0;
  }

  hide(): void {
    this.mesh.visible = false;
  }

  dispose(): void {
    (this.mesh.material as ShaderMaterial).dispose();
  }
}

export const rings = (count: number, color: number, order?: number): Ring[] =>
  Array.from({ length: count }, () => new Ring(color, order));

interface Ripple {
  ring: Ring;
  look: RingLook;
  x: number;
  y: number;
  z: number;
  from: number;
  to: number;
  age: number;
  life: number;
  alpha: number;
}

/** Rings that travel once and are gone: a pooled handful, the oldest giving way. */
export class Ripples {
  private readonly items: Ripple[] = rings(16, 0xffffff).map((ring) => ({
    ring,
    look: {},
    x: 0,
    y: 0,
    z: 0,
    from: 0,
    to: 1,
    age: 0,
    life: 0,
    alpha: 0,
  }));
  readonly meshes = this.items.map((i) => i.ring.mesh);
  private next = 0;

  /** `y` is the floor; a negative `delay` is not allowed, a positive one holds the ring back. */
  spawn(
    x: number,
    y: number,
    z: number,
    from: number,
    to: number,
    life: number,
    alpha: number,
    color: number,
    width = 0.07,
    dashes = 0,
    delay = 0,
  ): void {
    const item = this.items[this.next]!;
    this.next = (this.next + 1) % this.items.length;
    Object.assign(item, { x, y, z, from, to, life, alpha, age: -delay });
    item.look.width = width;
    item.look.dashes = dashes;
    item.ring.color.setHex(color);
  }

  update(dtMs: number): void {
    for (const item of this.items) {
      if (item.life <= 0) continue;
      item.age += dtMs;
      const t = item.age / item.life;
      if (t >= 1) {
        item.life = 0;
        item.ring.hide();
      } else if (t >= 0) {
        const eased = 1 - (1 - t) * (1 - t);
        item.ring.show(item.x, item.y, item.z, item.from + (item.to - item.from) * eased, item.alpha * (1 - t * t), item.look);
      }
    }
  }

  clear(): void {
    for (const item of this.items) {
      item.life = 0;
      item.ring.hide();
    }
  }

  dispose(): void {
    for (const item of this.items) item.ring.dispose();
  }
}
