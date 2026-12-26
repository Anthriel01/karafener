/** Shared pieces of the ground-plane effects: flat quads with a small shader, drawn over the floor. */
import { AdditiveBlending, Mesh, NormalBlending, PlaneGeometry, ShaderMaterial, type IUniform } from 'three';

/** Height above the floor, so decals never z-fight with it. */
export const DECAL_Y = 0.035;

/** A unit quad lying on the ground, centred, with uv 0..1. */
export const groundQuad = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

const VERTEX = `
varying vec2 vLocal;
varying vec3 vAt;
void main() {
  vLocal = position.xz * 2.0;
  vAt = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
}
`;

export function decalMaterial(
  fragment: string,
  uniforms: Record<string, IUniform>,
  additive = false,
): ShaderMaterial {
  return new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: `varying vec2 vLocal;\nvarying vec3 vAt;\n${fragment}`,
    transparent: true,
    depthWrite: false,
    blending: additive ? AdditiveBlending : NormalBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

export function decal(material: ShaderMaterial, order: number): Mesh {
  const mesh = new Mesh(groundQuad, material);
  mesh.renderOrder = order;
  mesh.visible = false;
  return mesh;
}
