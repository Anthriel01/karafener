/** "Why did they see me": one thin line from the most suspicious enemy's head to the hero. */
import { Color, Vector3 } from 'three';
import type { WorldView } from '../../sim/contracts/view';
import { Ribbon } from './ribbon';

const LOW = new Color(0xd9cdb4);
const MID = new Color(0xe0a03a);
const HIGH = new Color(0xd8522a);

export class DetectionLine {
  readonly ribbon = new Ribbon(14, 0xd9cdb4, false);
  private readonly head = new Vector3();
  private alpha = 0;
  private value = 0;

  constructor() {
    this.ribbon.mesh.renderOrder = 19;
    this.ribbon.uniforms.uDash.value = 9;
  }

  update(view: WorldView, feet: Vector3, forward: Vector3, dtMs: number): void {
    const detection = view.detection;
    const actor = detection ? view.actors.find((a) => a.id === detection.actorId && a.alive) : undefined;
    const shown = actor !== undefined && detection !== null && detection.value > 0.04;
    this.alpha = Math.max(0, Math.min(1, this.alpha + (shown ? dtMs : -dtMs) / 140));
    this.ribbon.mesh.visible = this.alpha > 0.01;
    if (shown) {
      this.value = detection.value;
      this.head.set(actor.pos.x, actor.height + 1.75, actor.pos.z);
    }
    if (this.alpha <= 0.01) return;
    const color = this.ribbon.uniforms.uColor.value;
    if (this.value < 0.5) color.copy(LOW).lerp(MID, this.value * 2);
    else color.copy(MID).lerp(HIGH, (this.value - 0.5) * 2);
    this.ribbon.uniforms.uAlpha.value = this.alpha * (0.35 + 0.55 * this.value);
    const points = this.ribbon.points;
    points.forEach((p, i) => {
      const t = i / (points.length - 1);
      p.lerpVectors(this.head, feet, t);
      p.y += Math.sin(t * Math.PI) * 0.35;
    });
    this.ribbon.commit(0.045 + 0.035 * this.value, forward, 0.3);
  }

  dispose(): void {
    this.ribbon.dispose();
  }
}
