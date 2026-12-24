import { faceOf, found } from "./episode.ts";

/** How much taller a speaker's shot is than the curtain, and how much of its top is hidden, so the face fills the light. */
export const SHOT = 1.34;
export const HEAD = 0.215;
/** A shot's width over its height. */
export const SHAPE = 0.8;
/** How far the last screen's lines reach from its middle at their loudest, against its height. The chosen moment's reach further than the rest. */
export const REACH = 0.3;
export const RAISED = 1.4;
const LOWERED = 0.72;

export const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DArray;

uniform sampler2D uSpeech;
uniform sampler2D uCloth;
uniform sampler2D uEpisode;
uniform sampler2DArray uSharp;
uniform sampler2DArray uSoft;
uniform sampler2DArray uSofter;
uniform sampler2DArray uSmeared;
uniform float uCuts[9];
uniform vec4 uTakes[8];
uniform float uFocus[8];
uniform vec2 uView;
uniform float uPixel;
uniform float uTime;
uniform float uPower;
uniform float uShown;
uniform float uPulse;
uniform vec2 uFrame;
uniform vec2 uHero;
uniform vec2 uEnd;
uniform vec4 uGap;
uniform float uOpen;
uniform vec3 uStrip;
uniform float uPitch;
uniform vec4 uWhole;
uniform vec4 uMoment;
uniform float uPlay;
uniform vec4 uClip;
uniform vec4 uPicture;
uniform vec4 uWave;
uniform float uHug;
uniform float uBloom;
uniform vec3 uFound[${found.length}];
uniform float uChosen[${found.length}];
uniform float uLift;
uniform float uSpread;
out vec4 color;

const vec3 ICE = vec3(0.804, 0.918, 1.0);
const vec3 LIGHT = vec3(1.0, 0.863, 0.361);
const vec3 ROOM = vec3(0.016, 0.020, 0.025);
const float SHOT = ${SHOT.toFixed(3)};
const float HEAD = ${HEAD.toFixed(3)};
const float SHAPE = ${SHAPE.toFixed(3)};
const float REACH = ${REACH.toFixed(3)};
const float RAISED = ${RAISED.toFixed(3)};
const float LOWERED = ${LOWERED.toFixed(3)};
const vec2 FACES = vec2(${faceOf(0)}, ${faceOf(1)});

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

float cloth(float x, float row) {
  ivec2 size = textureSize(uCloth, 0);
  vec2 p = clamp(vec2(x / uView.x, row), 0.0, 1.0) * vec2(size - 1);
  ivec2 i = ivec2(p);
  ivec2 j = min(i + 1, size - 1);
  vec2 f = fract(p);
  return mix(mix(texelFetch(uCloth, i, 0).r, texelFetch(uCloth, ivec2(j.x, i.y), 0).r, f.x),
             mix(texelFetch(uCloth, ivec2(i.x, j.y), 0).r, texelFetch(uCloth, j, 0).r, f.x), f.y);
}

vec2 speech(float t, float lod) { return textureLod(uSpeech, vec2(t / uStrip.z, 0.5), lod).rg; }

// The shot's four copies hold it sharp, then drawn out vertically further and further, so blur turns it into streaks.
vec3 shot(vec2 at, float layer, float blur, float shown) {
  float fine = max(0.0, log2(float(textureSize(uSharp, 0).x) / (shown * uPixel)));
  vec3 p = vec3(clamp(at, 0.0, 1.0), layer);
  float l = clamp(blur, 0.0, 1.0) * 3.0;
  if (l < 1.0) return mix(textureLod(uSharp, p, fine).rgb, texture(uSoft, p).rgb, l);
  if (l < 2.0) return mix(texture(uSoft, p).rgb, texture(uSofter, p).rgb, l - 1.0);
  return mix(texture(uSofter, p).rgb, texture(uSmeared, p).rgb, l - 2.0);
}

// What a clip puts around its picture: the same frame, filling 9:16, blurred and dimmed.
vec3 surround(vec2 at, float layer) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 9; i++) {
    vec2 o = vec2(float(i % 3) - 1.0, float(i / 3) - 1.0) * vec2(0.022, 0.018);
    c += textureLod(uSharp, vec3(clamp(at + o, 0.02, 0.98), layer), 4.2).rgb;
  }
  return c / 9.0 * 0.6;
}

float box(vec2 d, vec2 half_) {
  vec2 q = abs(d) - half_;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}

float smear(float t, float v, float tight) {
  float drift = (noise(vec2(v * 2.6, uTime * 0.13)) - 0.5) * 0.10 + (noise(vec2(v * 9.0, uTime * 0.2 + 7.0)) - 0.5) * 0.022;
  float a = t + drift;
  float fine = speech(a, 0.4 + tight).g * 1.25 + speech(a, 1.6 + tight).r * 0.30;
  float band = speech(a + drift, 4.2).r * 0.62 + speech(a - drift * 2.0, 5.6).r * 0.42;
  return band * (0.52 + 1.15 * fine) + fine * 0.10 + 0.018;
}

// x: the line, y: the time at its centre. Counted from the start of the moment, so no line is ever cut short at its ends.
vec2 bars(float t, float y, float tallest, float pitch, float pps) {
  float mid = uMoment.x + (floor(t * pps / pitch) + 0.5) * pitch / pps;
  float loud = speech(mid, clamp(log2(pitch / pps * 4096.0 / uStrip.z), 0.0, 6.0)).r;
  float tall = max(1.5, pow(loud, 0.85) * tallest * 1.12);
  float line = 1.0 - smoothstep(pitch * 0.14, pitch * 0.14 + 1.0 / uPixel, abs(uMoment.x + t - mid) * pps);
  return vec2(line * smoothstep(1.0, -0.2, abs(y) - tall), mid);
}

vec3 playhead(vec3 c, float along, float reach) {
  float line = abs(along);
  c = mix(c, LIGHT, (1.0 - smoothstep(0.9, 0.9 + 1.0 / uPixel, line)) * step(reach, 1.0));
  return c + LIGHT * exp(-line / 6.0) * 0.26 * smoothstep(1.0, 0.45, reach);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uView.y * uPixel - gl_FragCoord.y) / uPixel;
  float rim = box(p - uClip.xy, uClip.zw * 0.5);
  bool cutting = uLift > 0.0;
  bool within = cutting && rim < 0.0;
  bool ending = within && uSpread > 0.0;

  // Inside the piece that's been cut out, the curtain is drawn as it hung before the cut, carried along with the picture.
  vec2 q = p;
  vec2 frame = ending ? uEnd : uFrame;
  float tall = uHero.y - uHero.x;
  vec2 shotSize = vec2(SHAPE, 1.0) * tall * SHOT;
  float middle = (uMoment.x + uMoment.y) * 0.5 * uStrip.x - uStrip.y;
  if (within && !ending) {
    frame = uHero;
    vec2 from = vec2(middle + (0.5 - uMoment.w) * shotSize.x, uHero.x + (0.5 - HEAD) * shotSize.y);
    q = from + (p - uPicture.xy) * shotSize / uPicture.zw;
  }
  float beam = frame.x, floor_ = frame.y, high = floor_ - beam;
  float v = (q.y - beam) / high;
  float hang = clamp(v, 0.0, 1.0);
  float free = within && !ending ? 1.0 - smoothstep(0.0, 0.4, uLift) : 1.0;

  float pps = uStrip.x;
  int k = 0;
  float guess = (q.x + uStrip.y) / pps;
  for (int i = 1; i < 8; i++) if (guess >= uCuts[i]) k = i;
  vec4 take = uTakes[k];
  float cx = (take.x + take.y) * 0.5 * pps - uStrip.y;
  float half_ = (take.y - take.x) * 0.5 * pps;
  float window = uFocus[k] * (cutting && !within ? 1.0 - smoothstep(0.0, 0.12, uLift) : 1.0) * (uWhole.x > 0.0 ? 0.0 : 1.0);
  float w = smoothstep(0.0, 0.3, window);

  float thread = noise(vec2(q.x / 3.0, float(k))) * 0.55 + noise(vec2(q.x / 17.0, uTime * 0.15)) * 0.45 - 0.5;
  float heart = cx + (0.5 - (take.z > 0.5 ? FACES.y : FACES.x)) * shotSize.x * 0.8;
  float away = abs(q.x - heart) / high + thread * 0.2 * window * window + 0.35 * pow(max(hang - 0.5, 0.0), 2.0);
  // The window opens and shuts from its middle, so a face is sharp or hidden and never see-through.
  float blur = window > 0.0 ? smoothstep(0.38 * window, 0.70 * window, away) : 1.0;
  float loose = 1.0 - w * (1.0 - smoothstep(0.0, 16.0, abs(q.x - cx) - half_));
  if (k == int(uMoment.z)) blur = max(blur, uPulse * w);

  float give = min(blur, loose);
  float sway = cloth(q.x, hang) * pow(hang, 1.15) * give;
  float slope = (cloth(q.x + 14.0, hang) - cloth(q.x - 14.0, hang)) * hang * give;

  float x = q.x - sway;
  float covered = 1.0, bunch = 1.0, side = 0.0;
  if (uOpen > 0.0 && !within) {
    float curl = uOpen * (10.0 * sin(hang * 5.0 + uTime * 0.6) + 30.0 * hang * hang);
    float l = uGap.z + curl, r = uGap.w - curl;
    if (x < l) {
      bunch = clamp(uGap.x / max(uGap.z, 1.0), 0.6, 7.0);
      side = l - x;
      covered = smoothstep(0.0, 1.5 / uPixel, side);
      x = uGap.x - side * bunch;
    } else if (x > r) {
      bunch = clamp((uView.x - uGap.y) / max(uView.x - uGap.w, 1.0), 0.6, 7.0);
      side = x - r;
      covered = smoothstep(0.0, 1.5 / uPixel, side);
      x = uGap.y + side * bunch;
    } else {
      covered = 0.0;
      side = -min(x - l, r - x);
    }
  }
  float t = (x + uStrip.y) / pps;
  if (t < 0.0) t = 2.0 - t * 0.7;
  if (t > uStrip.z) t = uStrip.z - 2.0 - (t - uStrip.z) * 0.7;

  vec2 at = vec2((x - cx) / shotSize.x + (take.z > 0.5 ? FACES.y : FACES.x), v / SHOT + HEAD);
  float edge = smoothstep(0.0, 0.16, at.x) * smoothstep(1.0, 0.84, at.x);
  vec3 photo = shot(at, take.w, blur * free, within ? uPicture.z : shotSize.x) * uShown;

  float tight = max(log2(bunch * 112.0 / pps), 0.0) * 0.8;
  float raw = smear(t, v, tight);
  float fold = noise(vec2(x / 120.0 + 3.0, uTime * 0.07 + v * 0.35)) * 0.65 + noise(vec2(x / 37.0, uTime * 0.09 - v * 0.2)) * 0.35;
  fold = mix(1.0, 0.45 + 1.1 * fold, 0.75);
  if (uOpen > 0.0 && !within) fold *= mix(1.0, 0.30 + pow(0.5 + 0.5 * sin(side * 0.13 + sin(hang * 3.0) * 0.8), 1.4), uOpen);
  float cloud = noise(vec2(x / 460.0 + uTime * 0.03, v * 2.4 + 5.0));
  float weight = smoothstep(-0.05, 0.10, v) * (1.0 - 0.72 * smoothstep(0.58 + 0.22 * cloud, 1.04, v));
  float hem = mix(1.0, 1.0 - smoothstep(floor_ - 5.0, floor_ + 1.0, q.y + 5.0 * noise(vec2(x / 70.0, uTime * 0.2))), free);
  float column = dot(texture(uSmeared, vec3(clamp(at.x, 0.0, 1.0), 0.45, take.w)).rgb, vec3(0.333)) * uShown;
  float footage = mix(0.42, 0.10 + column * 2.6, edge);
  float g = (footage * (0.34 + 1.7 * raw) + raw * 1.25 + 0.10) * fold * weight * (0.72 + 0.5 * cloud) * (1.0 + clamp(slope * 0.055, -0.65, 1.3)) * 1.7;
  g *= uView.x < 700.0 ? 1.6 : 1.0;
  g = 0.96 * (1.0 - exp(-1.2 * g));
  g *= 0.76 + 0.40 * smoothstep(0.0, 0.42, speech(t, 0.6 + tight).g + 0.30 * noise(vec2(x / 5.0, v * 1.5)));
  if (ending) g *= 0.14;
  vec3 wall = ICE * pow(vec3(min(g, 1.0)), vec3(1.75, 1.45, 1.28)) * 1.06;

  float veil = smoothstep(0.02, 0.92, blur) * free;
  photo = mix(photo, ICE * pow(vec3(dot(photo, vec3(0.25, 0.6, 0.15))), vec3(1.28, 1.10, 1.0)) * 1.08, 0.32 + 0.4 * smoothstep(0.0, 0.5, veil));
  photo *= 1.0 - 0.72 * smoothstep(0.05, 0.6, veil);
  float seen = (1.0 - smoothstep(0.5, 1.0, blur)) * mix(1.0, edge, veil);
  vec3 sheet = photo * mix(1.0, seen, free) + wall * veil * (1.0 - 0.45 * w * (1.0 - smoothstep(0.55, 1.0, abs(q.x - cx) / high)));
  if (uOpen > 0.0 && !within) sheet *= mix(1.0, 0.5 + 0.9 * exp(-side / 90.0) * uBloom, uLift);

  vec3 stage = ROOM;
  if (covered == 0.0) stage += ICE * exp(side / 46.0) * 0.10 * raw;
  if (cutting) {
    float around_ = max(rim, 0.0), under = p.y - uClip.y - uClip.w * 0.5, across = p.x - uClip.x;
    float lit = uLift * uLift * (1.0 - uSpread) * uBloom;
    stage += ICE * (exp(-around_ / 20.0) * 0.05 + exp(-around_ / 150.0) * 0.13 * (under > 0.0 ? exp(-under / 12.0) : 1.0)) * lit;
    if (under > 0.0) stage += ICE * exp(-pow(across / (uClip.z * 0.72), 2.0)) * (exp(-under / 34.0) * (uView.x < 900.0 ? 0.03 : 0.13) + exp(-under / 2.5) * 0.30) * lit;
    // The light the curtain gives up runs in towards the clip.
    float far = across < 0.0 ? uClip.x - uClip.z * 0.5 - uGap.z : uGap.w - uClip.x - uClip.z * 0.5;
    float d = (abs(across) - uClip.z * 0.5) / max(far, 1.0);
    if (d > 0.0 && d < 1.0 && uSpread == 0.0) {
      float threads = pow(noise(vec2(d * far / 9.0 + uLift * 60.0, sign(across) * 9.0 + 20.0)), 5.0);
      stage += ICE * threads * uLift * (1.0 - uLift) * 2.6 * (1.0 - d * 0.7) * weight * hem;
    }
  }
  vec3 c = mix(stage, sheet, covered * hem);
  float below = p.y - uFrame.y;
  if (!within && below > -6.0) {
    float pool = exp(-max(below, 0.0) / 9.0) * 0.32;
    c = mix(c, stage + ICE * speech(t, 5.0).r * (1.0 - (1.0 - loose) * 0.8) * (1.0 - uWhole.x) * pool * covered, smoothstep(-6.0, 2.0, below));
  }

  if (ending) {
    float count = floor(uView.x / uWhole.z);
    float i = floor(p.x / uWhole.z);
    float loud = texelFetch(uEpisode, ivec2(int(i / count * 255.0), 0), 0).r;
    float along = (i + 0.5) * uWhole.z;
    float y = abs(p.y - (beam + floor_) * 0.5);
    float kept = 0.12, raised = LOWERED, clear = 1.0, marks = 0.0, px = 1.0 / uPixel;
    for (int n = 0; n < ${found.length}; n++) {
      float chosen = uChosen[n], strong = mix(0.42, 1.0, chosen);
      vec2 ends = floor(uFound[n].xy * count) * uWhole.z;
      if (along > ends.x && along < ends.y) { kept = mix(0.42, 1.25, chosen); raised = mix(LOWERED, RAISED, chosen); }
      clear *= step(uWhole.z, min(abs(along - ends.x), abs(along - ends.y)));
      float hug = uFound[n].z * high * REACH * mix(LOWERED, RAISED, chosen) + 12.0;
      float inward = min(p.x - ends.x, ends.y - p.x), thick = mix(0.6, 1.1, chosen);
      float post = (1.0 - smoothstep(thick, thick + px, abs(inward))) * step(y, hug);
      float foot = step(0.0, inward) * step(inward, 10.0) * (1.0 - smoothstep(thick, thick + px, abs(y - hug)));
      marks = max(marks, max(post, foot) * strong);
      c += ICE * smoothstep(-1.0, 1.0, inward) * step(y, hug) * 0.055 * chosen * uWhole.x;
    }
    float bar_ = max(1.5, loud * high * REACH * raised * uWhole.x * (1.0 + 0.03 * sin(uTime * 1.3 + i * 0.7)));
    float bar = clear * (1.0 - smoothstep(uWhole.z * 0.16, uWhole.z * 0.16 + px, abs(p.x - along))) * (1.0 - smoothstep(bar_ - 1.0, bar_ + 0.5, y));
    c += ICE * uWhole.x * (bar * kept + marks * 0.9 + clear * exp(-max(y - bar_, 0.0) / 12.0) * loud * 0.09 * (raised - LOWERED) / (RAISED - LOWERED));
    c = mix(c, playhead(c, p.x - uWhole.y * uView.x, y / (uWhole.w * high)), uWhole.x);
  }

  if (within) {
    vec2 in_ = (p - uPicture.xy) / uPicture.zw + 0.5;
    vec3 around = surround(0.5 + (p - uClip.xy) / (uClip.w * 104.0 / 96.0 * vec2(SHAPE, 1.0)), uTakes[int(uMoment.z)].w) * uShown;
    if (uSpread > 0.0 || free == 0.0) {
      vec3 made = shot(in_, uTakes[int(uMoment.z)].w, max(uPulse, uSpread), uPicture.z) * uShown;
      made = mix(around, made, smoothstep(0.0, 0.025, min(in_.y, 1.0 - in_.y)));
      c = mix(made, c, smoothstep(0.1, 0.8, uSpread));
    } else if (in_.y < 0.0 || in_.y > 1.0) c = around;
    c = mix(c, ICE, (1.0 - smoothstep(0.0, 1.2, -rim)) * 0.8 * (1.0 - smoothstep(0.3, 1.0, uLift)));
  }

  float flown = 1.0 - smoothstep(0.15, 0.4, uSpread);
  if (flown > 0.0) {
    vec2 d = p - uWave.xy;
    if (abs(d.x) < uWave.z * 0.5) {
      float dur = uMoment.y - uMoment.x;
      vec2 b = bars((d.x / uWave.z + 0.5) * dur, d.y, uWave.w, uPitch, uWave.z / dur);
      float solid = (1.0 - smoothstep(1.2, 2.0, abs(d.y))) * smoothstep(0.7, 1.0, uLift);
      c = mix(c, mix(ICE, vec3(1.0), uLift), flown * max(b.x * (1.0 - smoothstep(0.02, 0.14, uLift)), solid) * (b.y <= uPlay ? 1.0 : 0.42));
    }
    float yellow = flown * (1.0 - smoothstep(0.02, 0.14, uLift));
    c = mix(c, playhead(c, d.x - ((uPlay - uMoment.x) / (uMoment.y - uMoment.x) - 0.5) * uWave.z, abs(d.y) / (uWave.w * 1.3)), yellow);
    float inward = uWave.z * 0.5 + 9.0 - abs(d.x), px = 1.0 / uPixel;
    float post = (1.0 - smoothstep(0.75, 0.75 + px, abs(inward))) * step(abs(d.y), uHug);
    float foot = step(0.0, inward) * step(inward, 9.0) * (1.0 - smoothstep(0.75, 0.75 + px, abs(abs(d.y) - uHug)));
    c = mix(c, ICE, max(post, foot) * flown * (1.0 - smoothstep(0.02, 0.14, uLift)));
  }

  float shade = smoothstep(uFrame.x - 0.5, uFrame.x + 0.5, p.y);
  if (shade < 1.0) {
    float up = uFrame.x - p.y;
    float spill = (speech((p.x + uStrip.y) / pps, 6.5).r + 0.15) * (1.0 - 0.5 * uOpen) * (1.0 - 0.7 * uWhole.x);
    vec3 iron = vec3(0.004, 0.005, 0.007) + ICE * spill * (exp(-up / 1.1) * 0.6 + exp(-up / 14.0) * 0.035);
    c = mix(iron, c, shade);
  }

  if (!within || ending) c *= 1.0 - 0.32 * pow(abs(p.x / uView.x - 0.5) * 2.0, 6.0);
  c /= max(1.0, max(c.r, max(c.g, c.b)));
  c *= uPower;
  c += (hash(gl_FragCoord.xy) - 0.5) * 0.012;
  color = vec4(max(c, 0.0), 1.0);
}`;
