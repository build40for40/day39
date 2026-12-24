import { loudness } from "./episode.ts";
import { type Box, place, type Point, type Pose, smooth, spread } from "./shape.ts";

export interface Frame extends Pose {
  time: number;
  /** The oldest part of the recording drawn so far, while the line is still leaving the mouth. */
  first: number;
  playhead: number;
  /** The phrase being clipped, how much of it has turned yellow, and how bright that yellow is. */
  cut: { from: number; to: number; lit: number; glow: number };
  /** Boxes the light stays out of, because they hold words. */
  shade: { box: Box; amount: number }[];
  photo: Box;
  /** The person in the photo, who stays darker than the light around them. */
  person: Box;
  floor: number;
  /** How far the photo has gone dark, so the clip has the screen to itself. */
  gone: number;
  hand: { x: number; y: number; force: number };
}

export interface Light {
  resize(width: number, height: number, ratio: number): void;
  draw(frame: Frame): void;
  destroy(): void;
}

const SHADES = 10;
/** Points in the curve the shader draws along. */
const ARCH = 9;

const HEAD = `#version 300 es
precision highp float;`;

const PLACE = `${HEAD}
uniform sampler2D uVoice;
uniform float uAspect, uUnrolled, uSize, uAt, uSpan, uHeld, uMiddle, uFirst, uPlayhead, uLit, uGlow;
uniform vec2 uCut;
uniform vec3 uHand, uEdge;
uniform vec4 uWave;
uniform vec2 uArch[${ARCH}];

vec2 voice(float s) { return texture(uVoice, vec2(fract(s), .5)).rg; }

vec2 bend(vec2 a, vec2 b, vec2 c, vec2 d, float t) {
  return .5 * (2. * b + (c - a) * t + (2. * a - 5. * b + 4. * c - d) * t * t + (3. * b - a - 3. * c + d) * t * t * t);
}
vec2 arch(float q) {
  float at = clamp(q, 0., .9999) * ${(ARCH - 1).toFixed(1)};
  int i = int(at);
  return bend(uArch[max(0, i - 1)], uArch[i], uArch[i + 1], uArch[min(${ARCH - 1}, i + 2)], at - float(i));
}
vec2 place(float s, float u) {
  float x = s - uAt, q = 1. - x / uSpan;
  vec2 at;
  if (x > 0.) {
    vec2 d = normalize(arch(q + .004) - arch(q - .004) + 1e-6);
    at = arch(q) + vec2(-d.y, d.x) * u * uSize * smoothstep(0., .07, x) * mix(.1, 1., smoothstep(.02, .3, q));
    vec2 away = at - uHand.xy;
    float near = exp(-dot(away, away) / .012) * smoothstep(0., .1, x) * smoothstep(.1, .35, q);
    at += (away / (length(away) + .03) * .022 + vec2(-away.y, away.x) * .12) * near * uHand.z;
  } else at = vec2(uEdge.x + uEdge.z * (1. + x / uHeld), uEdge.y);

  return mix(at, vec2(uWave.x + (fract(s) - uMiddle) * uWave.z, uWave.y + u * uWave.w), smoothstep(0., 1., uUnrolled));
}

float lit(float s) {
  float x = s - uAt, q = 1. - x / uSpan, f = fract(s);
  float onArch = smoothstep(uSpan, uSpan * .985, x) * smoothstep(-uHeld, -uHeld * .96, x) * step(uFirst, s);
  float ends = smoothstep(.004, .016, f) * smoothstep(.004, .016, 1. - f);
  float said = voice(uPlayhead - max(q, 0.) * .03).g;
  float mouth = exp(-max(q, 0.) / .16) * (1. - uUnrolled);
  float tip = uFirst > -8. ? exp(-pow((s - uFirst) / .01, 2.)) * 3. : 0.;
  float e = .7 + .5 * said * (1. - uUnrolled) + mouth * (.5 + 1.8 * said) + tip;
  if (s < 0. || s > 1.) e *= smoothstep(.12, 0., uUnrolled) + smoothstep(.88, 1., uUnrolled);
  e *= mix(onArch, 1., smoothstep(0., .6, uUnrolled)) * mix(1., ends, smoothstep(0., .02, uUnrolled));
  float inside = smoothstep(uCut.x - .004, uCut.x, s) * smoothstep(uCut.y + .004, uCut.y, s);
  return e * mix(1. - inside * uLit * uGlow * .55, mix(.6, 1.7, inside), uUnrolled);
}

void put(vec2 at) { gl_Position = vec4(at.x / uAspect * 2. - 1., 1. - at.y * 2., 0, 1); }
out vec2 vLight;
`;

const STRANDS = `${PLACE}
uniform float uSteps, uCount;
void main() {
  float s = uAt + uSpan - 1. + float(gl_VertexID) / uSteps;
  float v = float(gl_InstanceID) / (uCount - 1.) * 2. - 1.;
  v += .09 * sin(v * 9.4) * (1. - v * v);
  float wide = .02 + voice(s).g * 1.5;
  put(place(s, v * wide));
  float edge = pow(abs(v), 6.);
  float core = exp(-v * v * 160.);
  float grain = .5 + .5 * sin(v * 47. + 3.);
  vLight = vec2(lit(s) * mix(.05 + .5 * edge + .1 * grain * grain + 1.1 * core, .05 + .3 * core, uUnrolled), 0);
}`;

const SHEET = `${PLACE}
uniform float uSteps, uCount;
void main() {
  float s = uAt + uSpan - 1. + float(gl_VertexID / 2) / uSteps;
  float v = float(gl_InstanceID + (gl_VertexID & 1)) / uCount * 2. - 1.;
  float wide = .02 + voice(s).g * 1.5;
  vec2 at = place(s, v * wide);
  vec2 a = place(s + .001, v * wide) - at, b = place(s, v * wide + .01) - at;
  put(at);
  vLight = vec2(lit(s) * mix(1., .3, uUnrolled) * min(2.4, .00000013 / (abs(a.x * b.y - a.y * b.x) + .00000004)), 0);
}`;

const BARS = `${PLACE}
uniform float uCount, uPixel, uThick;
const float PARTS = 6.;
void main() {
  float n = floor((uAt + uSpan - 1.) * uCount) + float(gl_InstanceID) + 1.;
  float s = n / uCount;
  float v = float(gl_VertexID / 2) / PARTS * 2. - 1.;
  float tall = .025 + voice(s).r;
  vec2 at = place(s, v * tall);
  vec2 along = place(s, v * tall + .02) - at;
  along /= length(along) + 1e-6;
  at += vec2(-along.y, along.x) * (float(gl_VertexID & 1) - .5) * uThick * uPixel;
  put(at);
  vLight = vec2(lit(s) * mix(1.7, 2.2, uUnrolled) * mix(1., .4, abs(v)) * (.35 + .65 * smoothstep(.0, .3, voice(s).r)), 0);
}`;

const CUT = `${PLACE}
uniform float uPixel, uThick;
void main() {
  float reach = mix(uCut.x, uCut.y, float(gl_VertexID / 2) / 120.);
  float s = min(reach, mix(uCut.x, uCut.y, uLit));
  vec2 at = place(s, 0.);
  vec2 along = place(s + .0012, 0.) - place(s - .0012, 0.);
  along /= length(along) + 1e-6;
  put(at + vec2(-along.y, along.x) * (float(gl_VertexID & 1) - .5) * uThick * uPixel);
  vLight = vec2(0, 2.4 * uGlow * smoothstep(0., .05, uLit));
}`;

const INK = `${HEAD}
in vec2 vLight;
out vec4 color;
void main() { color = vec4(max(vLight, 0.), 0, 1); }`;

const FULL = `${HEAD}
out vec2 uv;
void main() {
  uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.;
  gl_Position = vec4(uv * 2. - 1., 0, 1);
}`;

const DOWN = `${HEAD}
uniform sampler2D uTex;
uniform vec2 uStep;
in vec2 uv;
out vec4 color;
vec4 at(vec2 o) { return min(texture(uTex, uv + o * uStep), 12.); }
void main() { color = at(vec2(0)) * .5 + (at(vec2(1)) + at(vec2(-1)) + at(vec2(1, -1)) + at(vec2(-1, 1))) * .125; }`;

const UP = `${HEAD}
uniform sampler2D uTex;
uniform vec2 uStep;
uniform float uGain;
in vec2 uv;
out vec4 color;
void main() {
  vec4 c = vec4(0);
  for (int i = 0; i < 4; i++) {
    float a = float(i) * 1.5708;
    vec2 d = vec2(cos(a), sin(a));
    c += texture(uTex, uv + d * uStep) + 2. * texture(uTex, uv + vec2(d.x - d.y, d.x + d.y) * .5 * uStep);
  }
  color = c / 12. * uGain;
}`;

const ROOM = `${HEAD}
uniform sampler2D uScene, uBloom, uPhoto;
uniform float uAspect, uFloor, uHasPhoto, uSeed, uGone;
uniform vec4 uPhotoBox, uPerson;
uniform vec4 uShade[${SHADES}];
uniform float uShadeBy[${SHADES}];
in vec2 uv;
out vec4 color;
float inside(vec2 p, vec4 b, float soft) {
  vec2 d = abs(p - b.xy - b.zw * .5) - b.zw * .5;
  return 1. - smoothstep(0., soft, length(max(d, 0.)));
}
void main() {
  vec2 p = vec2(uv.x * uAspect, 1. - uv.y);
  vec2 sharp = texture(uScene, uv).rg;
  vec2 glow = texture(uBloom, uv).rg;

  float grain = fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
  float under = smoothstep(uFloor, uFloor + .06 + .14 * uGone, p.y);
  vec2 mirror = vec2(uv.x, 1. - (uFloor - (p.y - uFloor) * 2.6));
  vec2 back = vec2(0);
  if (under > 0.) for (int i = -16; i <= 16; i++) back += mix(1., 2. - abs(float(i)) / 8.5, uGone) * textureLod(uBloom, mirror + vec2((fract(float(i) * .618 + grain) - .5) * .13 * uGone, (float(i) + grain - .5) * (.0075 + .004 * uGone)), 0.).rg;
  back *= under / 33. * mix(1., 5. * smoothstep(1., .8, p.y), uGone);

  vec2 q = (p - uPhotoBox.xy) / uPhotoBox.zw;
  vec3 photo = texture(uPhoto, q).rgb * uHasPhoto * smoothstep(0., .22, q.x) * smoothstep(0., .3, q.y) * (1. - uGone);
  float who = inside(p, uPerson, .05);

  float shade = 1., dim = 1.;
  for (int i = 0; i < ${SHADES}; i++) {
    shade *= 1. - uShadeBy[i] * inside(p, uShade[i], .07);
    dim *= 1. - uShadeBy[i] * inside(p, uShade[i], .2) * .7;
  }

  float ice = (sharp.r + glow.r * mix(.55, .1, who * (1. - uGone))) * shade;
  float warm = sharp.g + glow.g * .4;
  float reach = glow.r * .7 + back.r * .35;

  vec3 col = vec3(.0353, .0431, .051) * .55 + photo * mix(1., dim, under) * (1. + min(reach, 1.) * vec3(.75, .85, .95));
  col += (photo.g * back.g * vec3(1.5, 1.25, .5) + back.r * vec3(.05, .075, .095)) * shade;
  col += (1. - exp(-ice * vec3(.58, .84, 1.06))) * (1. - .85 * min(1., warm));
  col += vec3(1., .863, .361) * (1. - exp(-warm * 1.5));
  color = vec4(col + (grain - .5) * .012, 1);
}`;

type Uniforms = Record<string, WebGLUniformLocation | null>;
interface Target {
  tex: WebGLTexture;
  buffer: WebGLFramebuffer;
  w: number;
  h: number;
}

export function createLight(canvas: HTMLCanvasElement, photo: HTMLImageElement): Light | null {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;
  gl.getExtension("OES_texture_float_linear");

  const build = (vertex: string, fragment: string) => {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(shader));
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    const at: Uniforms = {};
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(program, i)!.name;
      at[name.replace("[0]", "")] = gl.getUniformLocation(program, name);
    }
    return { program, at };
  };

  const strands = build(STRANDS, INK);
  const sheet = build(SHEET, INK);
  const bars = build(BARS, INK);
  const cut = build(CUT, INK);
  const down = build(FULL, DOWN);
  const up = build(FULL, UP);
  const room = build(FULL, ROOM);
  if (!strands || !sheet || !bars || !cut || !down || !up || !room) return null;

  const texture = (filter: number) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  };

  const voice = texture(gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, loudness.length / 2, 1, 0, gl.RG, gl.UNSIGNED_BYTE, Uint8Array.from(loudness, (v) => Math.min(255, v * 255)));

  const picture = texture(gl.LINEAR);
  let hasPhoto = 0;
  const develop = () => {
    gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
    hasPhoto = 1;
  };
  if (photo.complete && photo.naturalWidth) develop();
  else photo.addEventListener("load", develop, { once: true });

  gl.bindVertexArray(gl.createVertexArray());

  let targets: { scene: Target; bloom: Target[]; soft: WebGLFramebuffer; samples: WebGLRenderbuffer } | undefined;
  let height = 1;
  let wide = 1;
  let aspect = 1;

  const target = (w: number, h: number): Target => {
    const tex = texture(gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, w, h, 0, gl.RG, gl.HALF_FLOAT, null);
    const buffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, buffer, w, h };
  };

  const release = () => {
    if (!targets) return;
    for (const t of [targets.scene, ...targets.bloom]) {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.buffer);
    }
    gl.deleteFramebuffer(targets.soft);
    gl.deleteRenderbuffer(targets.samples);
  };

  const into = (t: { buffer: WebGLFramebuffer; w: number; h: number } | null) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t?.buffer ?? null);
    gl.viewport(0, 0, t?.w ?? canvas.width, t?.h ?? canvas.height);
  };
  const read = (unit: number, tex: WebGLTexture, where: WebGLUniformLocation | null) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(where!, unit);
  };
  const cover = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  const box = (where: WebGLUniformLocation | null, b: Box) => gl.uniform4f(where, b.x, b.y, b.w, b.h);

  const pose = (at: Uniforms, f: Frame) => {
    read(0, voice, at.uVoice!);
    gl.uniform1f(at.uAspect!, aspect);
    gl.uniform1f(at.uUnrolled!, f.unrolled);
    gl.uniform1f(at.uSize!, f.size);
    gl.uniform1f(at.uAt!, f.at);
    gl.uniform1f(at.uSpan!, f.span);
    gl.uniform1f(at.uHeld!, f.held);
    gl.uniform1f(at.uMiddle!, f.wave.middle);
    gl.uniform1f(at.uFirst!, f.first);
    gl.uniform1f(at.uPlayhead!, f.playhead);
    gl.uniform1f(at.uLit!, f.cut.lit);
    gl.uniform1f(at.uGlow!, f.cut.glow);
    gl.uniform2f(at.uCut!, f.cut.from, f.cut.to);
    gl.uniform3f(at.uEdge!, f.edge.x, f.edge.y, f.edge.w);
    gl.uniform3f(at.uHand!, f.hand.x, f.hand.y, f.hand.force);
    gl.uniform2fv(at.uArch!, f.arch.flat());
    box(at.uWave!, f.wave);
  };

  return {
    resize(width, tall, ratio) {
      const w = Math.max(1, Math.round(width * ratio));
      const h = Math.max(1, Math.round(tall * ratio));
      if (targets && canvas.width === w && canvas.height === h) return;
      canvas.width = w;
      canvas.height = h;
      height = tall;
      wide = width;
      aspect = w / h;
      release();
      const samples = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, samples);
      const most = Math.max(0, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RG16F, gl.SAMPLES) as Int32Array));
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, most), gl.RG16F, w, h);
      const soft = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, soft);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, samples);
      const bloom: Target[] = [];
      for (let i = 1; i <= 6; i++) bloom.push(target(Math.max(2, w >> i), Math.max(2, h >> i)));
      targets = { scene: target(w, h), bloom, soft, samples };
    },

    draw(f) {
      if (!targets) return;
      const { scene, bloom, soft } = targets;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      into({ buffer: soft, w: scene.w, h: scene.h });
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(sheet.program);
      pose(sheet.at, f);
      gl.uniform1f(sheet.at.uSteps!, 600);
      gl.uniform1f(sheet.at.uCount!, 10);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 1202, 10);
      gl.useProgram(strands.program);
      pose(strands.at, f);
      gl.uniform1f(strands.at.uSteps!, 700);
      gl.uniform1f(strands.at.uCount!, 23);
      gl.drawArraysInstanced(gl.LINE_STRIP, 0, 701, 23);

      const strip = (p: typeof bars, vertices: number, copies: number, thick: number) => {
        gl.useProgram(p.program);
        pose(p.at, f);
        gl.uniform1f(p.at.uPixel!, 1 / height);
        gl.uniform1f(p.at.uThick!, thick);
        if (p.at.uCount) gl.uniform1f(p.at.uCount, copies);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, vertices, copies);
      };
      strip(bars, 14, wide < 700 ? 200 : 330, 1.7);
      if (f.cut.lit > 0) strip(cut, 242, 1, 2);

      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, soft);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.buffer);
      gl.blitFramebuffer(0, 0, scene.w, scene.h, 0, 0, scene.w, scene.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);

      gl.disable(gl.BLEND);
      gl.useProgram(down.program);
      let from2: Target = scene;
      bloom.forEach((b) => {
        into(b);
        read(0, from2.tex, down.at.uTex!);
        gl.uniform2f(down.at.uStep!, 1 / from2.w, 1 / from2.h);
        cover();
        from2 = b;
      });
      gl.enable(gl.BLEND);
      gl.useProgram(up.program);
      for (let i = bloom.length - 1; i > 0; i--) {
        into(bloom[i - 1]!);
        read(0, bloom[i]!.tex, up.at.uTex!);
        gl.uniform2f(up.at.uStep!, 1 / bloom[i]!.w, 1 / bloom[i]!.h);
        gl.uniform1f(up.at.uGain!, 0.9);
        cover();
      }
      gl.disable(gl.BLEND);

      into(null);
      gl.useProgram(room.program);
      const at = room.at;
      read(0, scene.tex, at.uScene!);
      read(2, bloom[0]!.tex, at.uBloom!);
      read(3, picture, at.uPhoto!);
      gl.uniform1f(at.uAspect!, aspect);
      gl.uniform1f(at.uFloor!, f.floor);
      gl.uniform1f(at.uGone!, f.gone);
      gl.uniform1f(at.uHasPhoto!, hasPhoto);
      gl.uniform1f(at.uSeed!, (f.time * 60) % 97);
      box(at.uPhotoBox!, f.photo);
      box(at.uPerson!, f.person);
      const shades = new Float32Array(SHADES * 4);
      const amounts = new Float32Array(SHADES);
      f.shade.slice(0, SHADES).forEach((s, i) => {
        shades.set([s.box.x, s.box.y, s.box.w, s.box.h], i * 4);
        amounts[i] = s.amount;
      });
      gl.uniform4fv(at.uShade!, shades);
      gl.uniform1fv(at.uShadeBy!, amounts);
      cover();
    },

    destroy() {
      release();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

/** The same drawing without WebGL: fewer lines and no bloom, over the photo itself. */
export function createPlainLight(canvas: HTMLCanvasElement): Light {
  const ctx = canvas.getContext("2d")!;
  let size = 1;
  const stroke = (points: [number, number][], colour: string, alpha: number, width: number) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x * size, y * size) : ctx.moveTo(x * size, y * size)));
    ctx.strokeStyle = colour;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width * (size / 900);
    ctx.stroke();
  };
  return {
    resize(width, tall, ratio) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(tall * ratio);
      size = canvas.height;
    },
    draw(f) {
      const styles = getComputedStyle(canvas);
      const ice = styles.getPropertyValue("--ice");
      const yellow = styles.getPropertyValue("--light");
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = "lighter";
      const { from, to, lit, glow } = f.cut;
      const start = f.at + f.span - 1;
      const loose = 1 - smooth(0, 0.6, f.unrolled);
      const shown = (s: number) => loose < 0.5 || (s >= f.first && s > f.at - f.held);
      const near = (s: number) => Math.abs(s - Math.round(s)) < 0.004;
      for (const v of [-1, -0.5, 0, 0.5, 1]) {
        let run: Point[] = [];
        const flush = () => {
          if (run.length > 1) {
            stroke(run, ice, 0.05, 9);
            stroke(run, ice, v ? 0.12 : 0.6, 1.4);
          }
          run = [];
        };
        for (let i = 0; i <= 500; i++) {
          const s = start + i / 500;
          if (!shown(s) || (loose < 0.5 && near(s))) flush();
          else run.push(place(s, v * spread(s, 1), f));
        }
        flush();
      }
      for (let i = 0; i < 300; i++) {
        const s = start + i / 300;
        if (!shown(s) || (loose > 0.5 && s < f.at)) continue;
        const tall = spread(s, 0);
        stroke([-1, 0, 1].map((v) => place(s, v * tall, f)), ice, (s > from && s < to) === loose < 0.5 ? 0.9 : 0.3, 1.5);
      }
      if (lit) {
        const line = Array.from({ length: 81 }, (_, i) => place(from + (to - from) * (i / 80) * lit, 0, f));
        stroke(line, yellow, 0.2 * glow, 9);
        stroke(line, yellow, glow, 2.6);
      }
    },
    destroy() {},
  };
}
