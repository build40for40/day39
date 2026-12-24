import { CROWD, RECORDING } from "./photos.ts";
import type { Frame } from "./scene.ts";

const FLOATS = 10;
const LEVELS = 6;

const BEAM_VERT = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec4 a;
layout(location=2) in vec4 b;
layout(location=3) in vec2 c;
uniform vec2 size;
out vec2 at;
flat out vec4 A;
flat out vec4 B;
flat out vec2 C;
void main() {
  A = a; B = b; C = c;
  float half_ = b.y * 2.0 + b.z * 3.0 + 7.0;
  at = vec2(mix(a.x - half_, a.x + half_, corner.x), mix(a.y - a.z - a.w, a.y + b.x, corner.y));
  gl_Position = vec4(at.x / size.x * 2.0 - 1.0, 1.0 - at.y / size.y * 2.0, 0.0, 1.0);
}`;

const BEAM_FRAG = `#version 300 es
precision highp float;
in vec2 at;
flat in vec4 A;
flat in vec4 B;
flat in vec2 C;
uniform float time;
uniform float reflect_;
uniform float pixel;
out vec4 color;
const vec3 ICE = vec3(0.61, 0.82, 1.0);
const vec3 LIGHT = vec3(1.0, 0.69, 0.12);
void main() {
  float y = A.y - at.y;
  float up = max(A.z, 1.0);
  float x = at.x - A.x;
  float spread = max(B.y * 0.5, 0.42 * pixel) + B.z;
  float amount;
  if (y >= 0.0) {
    float v = min(y / up, 1.0);
    float travel = C.y < 0.0 ? 1.0 : 0.72 + 0.75 * pow(0.5 + 0.5 * sin(v * 5.0 - time * 1.5 + C.y * 6.28), 5.0);
    float beyond = clamp((y - up) / max(A.w, 1.0), 0.0, 1.0);
    float tip = smoothstep(0.0, 3.0 + B.z * 14.0, up + A.w - y);
    amount = (C.y < 0.0 ? 1.0 : 1.0 - 0.45 * v) * travel * pow(1.0 - beyond, 3.0) * tip;
  } else {
    float d = -y / max(B.x, 1.0);
    if (C.y < 0.0) amount = 1.0;
    else {
      spread += d * 1.6;
      x += sin(y * 0.16 + C.y * 20.0 + time * 0.8) * d * 1.2;
      amount = reflect_ * pow(1.0 - clamp(d, 0.0, 1.0), 1.4);
    }
  }
  float line = exp(-x * x / (2.0 * spread * spread)) * max(B.y, 0.5) / spread;
  color = vec4(mix(ICE, LIGHT, C.x) * line * amount * B.w * 1.9, 1.0);
}`;

const FULL_VERT = `#version 300 es
layout(location=0) in vec2 corner;
out vec2 uv;
void main() { uv = corner; gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0); }`;

const DOWN_FRAG = `#version 300 es
precision highp float;
in vec2 uv; uniform sampler2D tex; uniform vec2 texel; out vec4 color;
void main() {
  color = 0.25 * (texture(tex, uv + texel * vec2(-1, -1)) + texture(tex, uv + texel * vec2(1, -1))
    + texture(tex, uv + texel * vec2(-1, 1)) + texture(tex, uv + texel * vec2(1, 1)));
}`;

const UP_FRAG = `#version 300 es
precision highp float;
in vec2 uv; uniform sampler2D tex; uniform vec2 texel; out vec4 color;
void main() {
  vec4 s = 4.0 * texture(tex, uv);
  s += 2.0 * (texture(tex, uv + texel * vec2(1, 0)) + texture(tex, uv - texel * vec2(1, 0)) + texture(tex, uv + texel * vec2(0, 1)) + texture(tex, uv - texel * vec2(0, 1)));
  s += texture(tex, uv + texel) + texture(tex, uv - texel) + texture(tex, uv + texel * vec2(1, -1)) + texture(tex, uv + texel * vec2(-1, 1));
  color = s / 16.0;
}`;

const FINAL_FRAG = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D scene, haze, far, person, crowd;
uniform vec2 size;
uniform float horizon, time, room;
uniform vec3 night;
uniform vec4 stand;
uniform vec3 stalls;
uniform vec2 shown;
uniform float crowdRatio, standRatio, floorAt, nightfall, stagelight;
out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float inside(vec2 p) { return step(0.0, p.x) * step(p.x, 1.0) * step(0.0, p.y) * step(p.y, 1.0); }
void main() {
  vec2 px = vec2(uv.x, 1.0 - uv.y) * size;
  // Glow can only fill so much of the gap between two lines, however many stand close together.
  vec3 bloom = texture(haze, uv).rgb;
  float most = max(bloom.r, max(bloom.g, bloom.b));
  bloom *= room * (1.0 - exp(-most / room)) / max(most, 0.0001);
  float below = max(px.y - horizon, 0.0);
  vec2 q = vec2((px.x - stand.x) / stand.z + 0.5, 1.0 - (stand.y - px.y) / (stand.z * standRatio));
  // The wall is well behind the people, so between the legs of their chairs it's only a glow.
  float close = smoothstep(0.08, 0.5, textureLod(person, q, 5.0).a) * step(abs(q.x - 0.5), 0.5) * step(abs(q.y - 0.5), 0.5) * shown.x * stand.w;
  float seat = smoothstep(0.44, 0.6, q.y) * smoothstep(0.0, 0.1, q.x) * smoothstep(1.0, 0.9, q.x) * shown.x * stand.w;
  close = max(close, seat * (1.0 - smoothstep(1.0, 1.25, q.y)));
  vec3 light = texture(scene, uv).rgb * (1.0 - 0.94 * close) + bloom * 0.6;
  light += texture(far, vec2(uv.x, 1.0 - (horizon - below) / size.y)).rgb * 0.34 * smoothstep(0.0, size.y * 0.09, below) * exp(-below / size.y * 5.0);

  float dusk = 1.0 - 0.96 * smoothstep(nightfall - size.y * 0.09, nightfall, px.y) * step(horizon, px.y) * shown.x;
  light *= dusk;

  vec4 body = texture(person, q) * inside(q);
  float under = q.y - floorAt;
  vec2 m = vec2(q.x + sin(px.y * 0.16 + time * 0.8) * 0.02 * max(under, 0.0), floorAt - under);
  vec4 pool = textureLod(person, m, 1.0 + 6.0 * max(under, 0.0)) * inside(m) * step(0.0, under) * 0.9 * dusk;
  float edge = body.a * (1.0 - smoothstep(0.45, 1.0, textureLod(person, q, 4.0).a));
  body.rgb = pow(body.rgb / max(body.a, 0.001), vec3(0.92)) * body.a;
  body += pool * (1.0 - body.a);
  float touching = textureLod(person, vec2(q.x, floorAt - 0.025), 4.0).a * exp(-abs(under) * 26.0) * step(abs(q.x - 0.5), 0.5);
  light *= 1.0 - 0.75 * touching * shown.x * stand.w;
  body *= shown.x * stand.w;
  vec2 feet = (px - vec2(stand.x, stand.y - stand.z * standRatio * (1.0 - floorAt))) / vec2(stand.z * 0.5, stand.z * 0.045);
  light *= 1.0 - 0.55 * shown.x * stand.w * exp(-dot(feet, feet) * 1.6);

  vec2 k = vec2((px.x - size.x * 0.5) / stalls.y + 0.5, 1.0 - (stalls.x - px.y) / (stalls.y * crowdRatio));
  vec4 seats = texture(crowd, k) * inside(k) * shown.y;
  float sunk = smoothstep(0.3, 0.92, (px.y - stalls.x + stalls.y * crowdRatio) / (size.y - stalls.x + stalls.y * crowdRatio));
  vec3 rim = mix(seats.rgb, dot(seats.rgb, vec3(0.3, 0.5, 0.2)) * vec3(0.86, 0.95, 1.0), 0.92) * 1.35;
  seats.rgb = mix(rim, night * seats.a, sunk);

  vec3 lit = 1.0 - exp(-light * 1.35);
  vec3 seen = night + lit * (1.0 - night);
  vec3 wrap = (1.0 - exp(-bloom)) * 0.07;
  seen = seen * (1.0 - body.a) + body.rgb * vec3(0.94, 0.95, 1.0) * stagelight + wrap * body.a + (1.0 - exp(-bloom * 2.0)) * edge * 0.09 * shown.x * stand.w;
  seen = seen * (1.0 - seats.a) + seats.rgb + wrap * seats.a * (1.0 - sunk);
  seen = mix(seen, night, sunk * shown.y);
  float grain = (hash(floor(gl_FragCoord.xy) + fract(time * 0.37) * 61.0) - 0.5) * 0.018 * (0.35 + dot(seen, vec3(0.8)) + body.a);
  color = vec4(seen + grain + (hash(gl_FragCoord.xy + fract(time) * 61.0) - 0.5) / 160.0, 1.0);
}`;

interface Target {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
}

type Uniforms = Record<string, WebGLUniformLocation | null>;

/** Draws the room with WebGL 2. Throws when the browser can't, so the caller can draw it flat. */
export class Light {
  private gl: WebGL2RenderingContext;
  private programs: Record<"beam" | "down" | "up" | "final", { program: WebGLProgram; at: Uniforms }>;
  private beamData = new Float32Array();
  private beamBuffer: WebGLBuffer;
  private beamVao: WebGLVertexArrayObject;
  private quadVao: WebGLVertexArrayObject;
  private targets: Target[] = [];
  private person: WebGLTexture;
  private crowd: WebGLTexture;

  constructor(
    private canvas: HTMLCanvasElement,
    private night: [number, number, number],
  ) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl || !gl.getExtension("EXT_color_buffer_float")) throw new Error("No WebGL 2 with float targets");
    this.gl = gl;
    this.programs = {
      beam: this.program(BEAM_VERT, BEAM_FRAG, ["size", "time", "reflect_", "pixel"]),
      down: this.program(FULL_VERT, DOWN_FRAG, ["tex", "texel"]),
      up: this.program(FULL_VERT, UP_FRAG, ["tex", "texel"]),
      final: this.program(FULL_VERT, FINAL_FRAG, [
        ...["scene", "haze", "far", "person", "crowd", "size", "horizon", "time", "night", "room"],
        ...["stand", "stalls", "shown", "crowdRatio", "standRatio", "floorAt", "nightfall", "stagelight"],
      ]),
    };

    const corners = gl.createBuffer();
    const attribute = (index: number, count: number, stride: number, offset: number, divisor: number) => {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, count, gl.FLOAT, false, stride, offset);
      gl.vertexAttribDivisor(index, divisor);
    };
    this.quadVao = gl.createVertexArray();
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    attribute(0, 2, 0, 0, 0);

    this.beamBuffer = gl.createBuffer();
    this.beamVao = gl.createVertexArray();
    gl.bindVertexArray(this.beamVao);
    attribute(0, 2, 0, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.beamBuffer);
    attribute(1, 4, FLOATS * 4, 0, 1);
    attribute(2, 4, FLOATS * 4, 16, 1);
    attribute(3, 2, FLOATS * 4, 32, 1);

    this.person = this.picture();
    this.crowd = this.picture();
  }

  show(which: "person" | "crowd", image: HTMLImageElement) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this[which]);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  private program(vert: string, frag: string, names: string[]) {
    const gl = this.gl;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vert],
      [gl.FRAGMENT_SHADER, frag],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || "The shader didn't link");
    return { program, at: Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)])) };
  }

  private texture(filter: number) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  /** Empty until its photo has loaded. */
  private picture() {
    const gl = this.gl;
    const tex = this.texture(gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }

  private resize(w: number, h: number) {
    if (this.targets[0]?.w === w && this.targets[0].h === h) return;
    const gl = this.gl;
    this.canvas.width = w;
    this.canvas.height = h;
    this.dropTargets();
    this.targets = Array.from({ length: LEVELS + 1 }, (_, i) => {
      const size = { w: Math.max(2, w >> i), h: Math.max(2, h >> i) };
      const tex = this.texture(gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, size.w, size.h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, fbo, ...size };
    });
  }

  private dropTargets() {
    for (const t of this.targets) {
      this.gl.deleteTexture(t.tex);
      this.gl.deleteFramebuffer(t.fbo);
    }
    this.targets = [];
  }

  private pass(kind: "down" | "up", from: Target, to: Target) {
    const gl = this.gl;
    const { program, at } = this.programs[kind];
    gl.useProgram(program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo);
    gl.viewport(0, 0, to.w, to.h);
    gl.bindTexture(gl.TEXTURE_2D, from.tex);
    gl.uniform1i(at.tex!, 0);
    gl.uniform2f(at.texel!, 1 / from.w, 1 / from.h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  draw(frame: Frame, ratio: number) {
    const gl = this.gl;
    this.resize(Math.round(frame.width * ratio), Math.round(frame.height * ratio));

    if (this.beamData.length !== frame.beams.length * FLOATS) this.beamData = new Float32Array(frame.beams.length * FLOATS);
    frame.beams.forEach((b, i) => this.beamData.set([b.x, b.base, b.up, b.trail, b.down, b.width, b.soft, b.glow, b.warm, b.seed], i * FLOATS));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.beamBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.beamData, gl.DYNAMIC_DRAW);

    const [full, ...blurs] = this.targets as [Target, ...Target[]];
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, full.fbo);
    gl.viewport(0, 0, full.w, full.h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const beam = this.programs.beam;
    gl.useProgram(beam.program);
    gl.uniform2f(beam.at.size!, frame.width, frame.height);
    gl.uniform1f(beam.at.time!, frame.time);
    gl.uniform1f(beam.at.reflect_!, frame.reflect);
    gl.uniform1f(beam.at.pixel!, 1 / ratio);
    gl.bindVertexArray(this.beamVao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, frame.beams.length);

    gl.bindVertexArray(this.quadVao);
    gl.disable(gl.BLEND);
    this.targets.slice(1).forEach((to, i) => this.pass("down", this.targets[i]!, to));
    gl.enable(gl.BLEND);
    for (let i = blurs.length - 1; i > 0; i--) this.pass("up", blurs[i]!, blurs[i - 1]!);
    gl.disable(gl.BLEND);

    const { program, at } = this.programs.final;
    gl.useProgram(program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, full.w, full.h);
    [full.tex, blurs[0]!.tex, this.person, this.crowd, blurs[3]!.tex].forEach((tex, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tex);
    });
    gl.uniform1i(at.scene!, 0);
    gl.uniform1i(at.haze!, 1);
    gl.uniform1i(at.person!, 2);
    gl.uniform1i(at.crowd!, 3);
    gl.uniform1i(at.far!, 4);
    gl.uniform2f(at.size!, frame.width, frame.height);
    gl.uniform1f(at.horizon!, frame.horizon);
    gl.uniform1f(at.time!, frame.time);
    gl.uniform1f(at.room!, Math.min(1.1, 0.11 * frame.spacing));
    gl.uniform3f(at.night!, ...this.night);
    gl.uniform4f(at.stand!, frame.person.x, frame.person.y, frame.person.width, frame.person.there);
    gl.uniform3f(at.stalls!, frame.crowd.y, frame.crowd.width, 0);
    gl.uniform2f(at.shown!, frame.person.alpha, frame.crowd.alpha);
    gl.uniform1f(at.crowdRatio!, CROWD.height / CROWD.width);
    gl.uniform1f(at.standRatio!, RECORDING.height / RECORDING.width);
    gl.uniform1f(at.floorAt!, RECORDING.feet);
    gl.uniform1f(at.nightfall!, frame.floor);
    gl.uniform1f(at.stagelight!, frame.person.light);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  dispose() {
    this.dropTargets();
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
