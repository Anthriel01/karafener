import { ShaderMaterial, SRGBColorSpace, Vector2, WebGLRenderTarget, type Camera, type Scene, type WebGLRenderer } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Compact FXAA: estimate the local edge direction from diagonal luma samples.
// Search at most three pixels along it and reject blends outside the local range.
const fragmentShader = `
uniform sampler2D frame;
uniform vec2 pixel;
varying vec2 at;
float luma(vec3 rgb) { return dot(rgb, vec3(0.299, 0.587, 0.114)); }
vec3 sampleAt(vec2 offset) { return texture2D(frame, at + offset * pixel).rgb; }
vec3 resolveEdges() {
  vec3 centre = sampleAt(vec2(0.0));
  float nw = luma(sampleAt(vec2(-1., 1.)));
  float ne = luma(sampleAt(vec2( 1., 1.)));
  float sw = luma(sampleAt(vec2(-1.,-1.)));
  float se = luma(sampleAt(vec2( 1.,-1.)));
  float lo = min(luma(centre), min(min(nw, ne), min(sw, se)));
  float hi = max(luma(centre), max(max(nw, ne), max(sw, se)));
  if (hi - lo < max(0.009, 0.12 * hi)) return centre;
  vec2 along = vec2(sw + se - nw - ne, ne + se - nw - sw);
  float bias = max(0.002, (nw + ne + sw + se) * 0.03125);
  along = clamp(along / (min(abs(along.x), abs(along.y)) + bias), -6., 6.);
  vec3 inner = (sampleAt(along / 6.) + sampleAt(-along / 6.)) * 0.5;
  vec3 outer = (sampleAt(along * 0.5) + sampleAt(-along * 0.5)) * 0.25 + inner * 0.5;
  float value = luma(outer);
  return value < lo || value > hi ? inner : outer;
}
void main() {
  gl_FragColor = vec4(resolveEdges(), 1.0);
  #include <colorspace_fragment>
}
`;

/** Only the WebGL world passes through this target. The DOM overlay stays at CSS resolution. */
export class Resolve {
  private readonly target = new WebGLRenderTarget(1, 1, { colorSpace: SRGBColorSpace });
  private readonly inverse = new Vector2();
  private readonly material = new ShaderMaterial({
    uniforms: { frame: { value: this.target.texture }, pixel: { value: this.inverse } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader, depthTest: false, depthWrite: false,
  });
  private readonly quad = new FullScreenQuad(this.material);

  resize(width: number, height: number): void {
    this.target.setSize(width, height);
    this.inverse.set(1 / width, 1 / height);
  }

  /** Shaders are built per output: compiled for the canvas they would all be linked again for the target. */
  compile(gl: WebGLRenderer, scene: Scene, camera: Camera): void {
    gl.setRenderTarget(this.target);
    gl.compile(scene, camera);
    gl.setRenderTarget(null);
  }

  render(gl: WebGLRenderer, scene: Scene, camera: Camera): void {
    gl.setRenderTarget(this.target);
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    this.quad.render(gl);
  }

  dispose(): void {
    this.quad.dispose();
    this.target.dispose();
    this.material.dispose();
  }
}
