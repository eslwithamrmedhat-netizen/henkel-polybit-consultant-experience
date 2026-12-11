/**
 * Draws a photo or video frame through the grade on the GPU (WebGL2): crop, light sharpening,
 * then the 3D lookup table from grade.ts. The same path renders the preview, photo exports and
 * every frame of a video export.
 */
import type { Frame } from './frame';

const VS = `#version 300 es
in vec2 p;
out vec2 uv;
void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler2D src;
uniform sampler3D lut;
uniform float lutSize;
uniform vec4 crop;      // x, y, w, h in texture space (y from the bottom)
uniform vec2 texel;     // one output pixel, in texture space
uniform float sharpen;  // 0…1
uniform float split;    // output x below which the original is shown (−1: off)
in vec2 uv;
out vec4 o;
void main() {
  vec2 st = crop.xy + uv * crop.zw;
  vec3 c = texture(src, st).rgb;
  if (uv.x < split) { o = vec4(c, 1.0); return; }
  if (sharpen > 0.0) {
    vec3 n = texture(src, st + vec2(texel.x, 0.0)).rgb + texture(src, st - vec2(texel.x, 0.0)).rgb
           + texture(src, st + vec2(0.0, texel.y)).rgb + texture(src, st - vec2(0.0, texel.y)).rgb;
    c = clamp(c + sharpen * (c - n * 0.25), 0.0, 1.0);
  }
  vec3 l = (c * (lutSize - 1.0) + 0.5) / lutSize;
  o = vec4(texture(lut, l).rgb, 1.0);
}`;

export class Grader {
  readonly gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private src: WebGLTexture;
  private lut: WebGLTexture;
  private lutSize = 2;
  private srcW = 1;
  private srcH = 1;
  private u: Record<string, WebGLUniformLocation | null> = {};

  constructor(readonly canvas: HTMLCanvasElement | OffscreenCanvas) {
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: false, antialias: false }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error('This device can’t run the editor (no WebGL2).');
    this.gl = gl;
    const sh = (type: number, text: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
    this.prog = prog;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['src', 'lut', 'lutSize', 'crop', 'texel', 'sharpen', 'split']) this.u[n] = gl.getUniformLocation(prog, n);
    gl.uniform1i(this.u.src, 0);
    gl.uniform1i(this.u.lut, 1);

    this.src = gl.createTexture()!;
    this.lut = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, this.lut);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_3D, k, v);
    // identity until a grade is set
    this.setLut(new Uint8Array([0, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 255, 255, 255, 0, 255, 0, 0, 255, 255, 255, 0, 255, 255, 0, 255, 255, 255, 255, 255, 255, 255]), 2);
  }

  setLut(data: Uint8Array, size: number) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, this.lut);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, size, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this.lutSize = size;
  }

  /** Upload a picture or the current video frame. Mipmaps keep big downscales smooth; skip them when the source is near output size. */
  setSource(img: TexImageSource, w: number, h: number, mipmaps = true) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.src);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    if (mipmaps) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.srcW = w;
    this.srcH = h;
  }

  /** Draw to the whole canvas. `sharpen` 0…100; `split` 0…1 shows the original left of it. */
  draw(frame: Pick<Frame, 'crop'>, sharpen: number, split = -1) {
    const gl = this.gl;
    const W = this.canvas.width;
    const H = this.canvas.height;
    gl.viewport(0, 0, W, H);
    gl.useProgram(this.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.src);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, this.lut);
    const { x, y, w, h } = frame.crop;
    gl.uniform4f(this.u.crop, x, 1 - y - h, w, h);
    // sharpen at the output's pixel size, never finer than the source's
    gl.uniform2f(this.u.texel, Math.max(w / W, 1 / this.srcW), Math.max(h / H, 1 / this.srcH));
    gl.uniform1f(this.u.sharpen, (sharpen / 100) * 0.9);
    gl.uniform1f(this.u.split, split);
    gl.uniform1f(this.u.lutSize, this.lutSize);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  dispose() {
    const gl = this.gl;
    gl.deleteTexture(this.src);
    gl.deleteTexture(this.lut);
    gl.deleteProgram(this.prog);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
