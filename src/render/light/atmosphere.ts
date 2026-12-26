/** Night ambience (petrol sky, ink ground), one shadow-casting moon and a fixed pool of lamp lights. */
import { Color, DirectionalLight, Group, HemisphereLight, PointLight } from 'three';
import type { Vec2 } from '../../sim/contracts/types';
import type { WorldView } from '../../sim/contracts/view';

export const NIGHT = new Color(0x0a171c);
const POOL = 6;
const SHADOW_HALF = 16;
const SHADOW_SIZE = 1024;
const LAMP_INTENSITY = 7;

interface Slot {
  light: PointLight;
  id: string;
  level: number;
  wanted: boolean;
}

export class Atmosphere {
  readonly root = new Group();
  private readonly moon = new DirectionalLight(0x9cc4d6, 1.55);
  private readonly slots: Slot[] = [];
  private readonly order: { id: string; x: number; z: number; d: number }[] = [];

  constructor() {
    this.root.add(new HemisphereLight(0x6f9aa8, 0x18191a, 1.25), this.moon, this.moon.target);
    this.moon.castShadow = true;
    this.moon.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
    this.moon.shadow.bias = -0.0012;
    this.moon.shadow.normalBias = 0.03;
    const cam = this.moon.shadow.camera;
    cam.left = cam.bottom = -SHADOW_HALF;
    cam.right = cam.top = SHADOW_HALF;
    cam.near = 1;
    cam.far = 60;
    for (let i = 0; i < POOL; i++) {
      const light = new PointLight(0xffa545, 0, 6, 1.6);
      this.root.add(light);
      this.slots.push({ light, id: '', level: 0, wanted: false });
    }
  }

  update(view: WorldView, focus: Readonly<Vec2>, dtMs: number): void {
    // Snapping to shadow texels keeps edges still while the camera glides.
    const texel = (SHADOW_HALF * 2) / SHADOW_SIZE;
    const x = Math.round(focus.x / texel) * texel;
    const z = Math.round(focus.z / texel) * texel;
    this.moon.position.set(x - 9, 17, z + 4);
    this.moon.target.position.set(x, 0, z);
    this.assign(view, focus, dtMs);
  }

  /** The nearest lit lamps get a real light; hand-over fades so nothing pops. */
  private assign(view: WorldView, focus: Readonly<Vec2>, dtMs: number): void {
    let count = 0;
    for (const lamp of view.lamps) {
      if (!lamp.lit) continue;
      const entry = (this.order[count] ??= { id: '', x: 0, z: 0, d: 0 });
      entry.id = lamp.id;
      entry.x = lamp.pos.x;
      entry.z = lamp.pos.z;
      entry.d = Math.hypot(lamp.pos.x - focus.x, lamp.pos.z - focus.z);
      count++;
    }
    this.order.length = count;
    this.order.sort((a, b) => a.d - b.d);
    const near = Math.min(POOL, count);
    for (const slot of this.slots) {
      slot.wanted = false;
      for (let i = 0; i < near; i++) if (this.order[i]!.id === slot.id) slot.wanted = true;
    }
    for (let i = 0; i < near; i++) {
      const lamp = this.order[i]!;
      if (this.slots.some((s) => s.id === lamp.id)) continue;
      const free = this.slots.find((s) => !s.wanted && s.level <= 0);
      if (!free) continue;
      free.id = lamp.id;
      free.wanted = true;
      free.light.position.set(lamp.x, 2.15, lamp.z);
    }
    for (const slot of this.slots) {
      slot.level = Math.max(0, Math.min(1, slot.level + (slot.wanted ? dtMs : -dtMs) / 180));
      slot.light.intensity = slot.level * LAMP_INTENSITY;
      if (slot.level <= 0 && !slot.wanted) slot.id = '';
    }
  }

  dispose(): void {
    this.moon.shadow.map?.dispose();
    for (const slot of this.slots) slot.light.dispose();
  }
}
