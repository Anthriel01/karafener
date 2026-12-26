/** A handful of short copper streaks for blows, blocks and arrow strikes. */
import { Group, Vector3 } from 'three';
import { Ribbon } from './ribbon';

const POOL = 16;
const LIFE_MS = 190;

export class Sparks {
  readonly root = new Group();
  private readonly items = Array.from({ length: POOL }, () => ({
    ribbon: new Ribbon(4, 0xffc48a),
    origin: new Vector3(),
    velocity: new Vector3(),
    age: LIFE_MS,
  }));
  private next = 0;
  private seed = 1;

  constructor() {
    this.root.add(...this.items.map((s) => s.ribbon.mesh));
  }

  burst(at: Vector3, count: number, speed: number, color = 0xffc48a): void {
    for (let i = 0; i < count; i++) {
      const spark = this.items[this.next]!;
      this.next = (this.next + 1) % POOL;
      const angle = this.random() * Math.PI * 2;
      spark.origin.copy(at);
      spark.velocity.set(Math.cos(angle), this.random() * 1.1 - 0.15, Math.sin(angle)).multiplyScalar(speed * (0.55 + this.random() * 0.7));
      spark.age = 0;
      spark.ribbon.uniforms.uColor.value.setHex(color);
    }
  }

  clear(): void {
    for (const spark of this.items) {
      spark.age = LIFE_MS;
      spark.ribbon.mesh.visible = false;
    }
  }

  update(forward: Vector3, dtMs: number): void {
    for (const spark of this.items) {
      spark.age += dtMs;
      const visible = spark.age < LIFE_MS;
      spark.ribbon.mesh.visible = visible;
      if (!visible) continue;
      const t = spark.age / 1000;
      const points = spark.ribbon.points;
      points.forEach((p, i) => {
        const at = Math.max(0, t - (points.length - 1 - i) * 0.014);
        p.copy(spark.origin).addScaledVector(spark.velocity, at);
        p.y -= 6 * at * at;
      });
      spark.ribbon.uniforms.uAlpha.value = 1 - (spark.age / LIFE_MS) ** 2;
      spark.ribbon.commit(0.05, forward, 0.8);
    }
  }

  /** Visual-only randomness, independent of the sim. */
  private random(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  dispose(): void {
    for (const spark of this.items) spark.ribbon.dispose();
  }
}
