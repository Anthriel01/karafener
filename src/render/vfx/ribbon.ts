/** A camera-facing strip through a list of points, rewritten in place every frame. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial, Vector3 } from 'three';

const VERTEX = `
attribute float along;
attribute float across;
varying float vAlong;
varying float vAcross;
void main() {
  vAlong = along;
  vAcross = across;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT = `
uniform vec3 uColor;
uniform float uAlpha;
uniform float uHead;    // position of the travelling light along the strip
uniform float uTail;    // length of its tail
uniform float uDash;    // dashes per metre-equivalent (0 = solid)
varying float vAlong;
varying float vAcross;
void main() {
  float behind = uHead - vAlong;
  float body = step(0.0, behind) * (1.0 - smoothstep(0.0, uTail, behind));
  float soft = 1.0 - smoothstep(0.35, 1.0, abs(vAcross));
  float core = 1.0 - smoothstep(0.0, 0.35, abs(vAcross));
  float dash = uDash > 0.0 ? step(0.42, fract(vAlong * uDash)) : 1.0;
  float alpha = body * (soft * 0.6 + core * 0.4) * dash * uAlpha;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(uColor + core * body * 0.25, alpha);
  #include <colorspace_fragment>
}
`;

const side = new Vector3();
const tangent = new Vector3();
const view = new Vector3();

export class Ribbon {
  readonly mesh: Mesh;
  readonly uniforms: { uColor: { value: Color }; uAlpha: { value: number }; uHead: { value: number }; uTail: { value: number }; uDash: { value: number } };
  readonly points: Vector3[];
  private readonly positions: Float32Array;

  constructor(segments: number, color: number, additive = true) {
    this.points = Array.from({ length: segments }, () => new Vector3());
    this.positions = new Float32Array(segments * 2 * 3);
    const along = new Float32Array(segments * 2);
    const across = new Float32Array(segments * 2);
    const index = new Uint16Array((segments - 1) * 6);
    for (let i = 0; i < segments; i++) {
      along[i * 2] = along[i * 2 + 1] = i / (segments - 1);
      across[i * 2] = -1;
      across[i * 2 + 1] = 1;
      if (i < segments - 1) index.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.positions, 3));
    geometry.setAttribute('along', new BufferAttribute(along, 1));
    geometry.setAttribute('across', new BufferAttribute(across, 1));
    geometry.setIndex(new BufferAttribute(index, 1));
    this.uniforms = {
      uColor: { value: new Color(color) },
      uAlpha: { value: 1 },
      uHead: { value: 1 },
      uTail: { value: 2 },
      uDash: { value: 0 },
    };
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: 2,
      ...(additive ? { blending: AdditiveBlending } : {}),
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }

  /** Rebuilds the strip from `points`; `forward` is the camera's view direction. */
  commit(width: number, forward: Vector3, taper = 0.6): void {
    const n = this.points.length;
    view.copy(forward);
    for (let i = 0; i < n; i++) {
      const p = this.points[i]!;
      tangent.subVectors(this.points[Math.min(n - 1, i + 1)]!, this.points[Math.max(0, i - 1)]!);
      side.crossVectors(tangent, view).normalize();
      const k = i / (n - 1);
      const w = (width / 2) * (1 - taper * Math.abs(k * 2 - 1) ** 2);
      this.positions.set([p.x - side.x * w, p.y - side.y * w, p.z - side.z * w], i * 6);
      this.positions.set([p.x + side.x * w, p.y + side.y * w, p.z + side.z * w], i * 6 + 3);
    }
    this.mesh.geometry.attributes.position!.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as ShaderMaterial).dispose();
  }
}
