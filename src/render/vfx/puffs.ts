/** A few soft wisps (breath, snuffed wick, crumbling cloth): pooled, never a swarm. */
import { Group, Sprite, SpriteMaterial, Vector3 } from 'three';
import { glowTexture } from './textures';

const POOL = 18;

export class Puffs {
  readonly root = new Group();
  private readonly items = Array.from({ length: POOL }, () => {
    const sprite = new Sprite(new SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false }));
    sprite.visible = false;
    return { sprite, velocity: new Vector3(), age: 0, life: 0, size: 0.3, strength: 1 };
  });
  private next = 0;

  constructor() {
    this.root.add(...this.items.map((i) => i.sprite));
  }

  /** `vx`, `vy`, `vz` in m/s. */
  emit(x: number, y: number, z: number, color: number, size: number, life: number, vx = 0, vy = 0.45, vz = 0, strength = 0.75): void {
    const item = this.items[this.next]!;
    this.next = (this.next + 1) % POOL;
    item.sprite.position.set(x, y, z);
    item.sprite.material.color.setHex(color);
    item.velocity.set(vx, vy, vz);
    item.age = 0;
    item.life = life;
    item.size = size;
    item.strength = strength;
  }

  clear(): void {
    for (const item of this.items) {
      item.life = 0;
      item.sprite.visible = false;
    }
  }

  update(dtMs: number): void {
    for (const item of this.items) {
      if (item.life <= 0) continue;
      item.age += dtMs;
      const t = item.age / item.life;
      item.sprite.visible = t < 1;
      if (t >= 1) {
        item.life = 0;
        continue;
      }
      item.sprite.position.addScaledVector(item.velocity, dtMs / 1000);
      item.velocity.multiplyScalar(1 - Math.min(1, dtMs / 600));
      item.sprite.scale.setScalar(item.size * (0.45 + t));
      item.sprite.material.opacity = item.strength * Math.min(1, t * 6) * (1 - t);
    }
  }

  dispose(): void {
    for (const item of this.items) item.sprite.material.dispose();
  }
}
