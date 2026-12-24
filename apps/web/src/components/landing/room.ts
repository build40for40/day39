import { onBeforeUnmount, onMounted, reactive, ref, type Ref } from "vue";
import { LENGTH_MS, phraseAt, phrases, timecode } from "./episode.ts";
import { createLight, createPlainLight, type Frame, type Light } from "./light.ts";
import { type Box, nearest, type Point, smooth, wrap } from "./shape.ts";

/** Phrases that cut themselves one after another, until someone takes over. */
const HIGHLIGHTS = [2, 3, 1];
const FIRST = 2;
const NOT_WAITING = -9;
const SPAN = 0.5;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const lengthOf = (i: number) => phrases[i]!.to - phrases[i]!.from;
const middleOf = (i: number) => (phrases[i]!.from + phrases[i]!.to) / 2;
const START = middleOf(0);
const REACH = middleOf(phrases.length - 1) - START;

/** Where things are in the photo, as fractions of it. */
const PHOTO = { ratio: 5504 / 3072, mouth: [0.8008, 0.596], person: { x: 0.695, y: 0.53, w: 0.17, h: 0.37 }, middle: 0.78, right: 0.87, floor: 0.85 };

export function useRoom(page: Ref<HTMLElement | undefined>, canvas: Ref<HTMLCanvasElement | undefined>, photo: Ref<HTMLImageElement | undefined>) {
  const phrase = ref(FIRST);
  const clip = ref({ moment: FIRST, busy: false });
  const now = ref("");
  const dragging = ref(false);
  /** How visible each of the two screens is. */
  const scenes = reactive([1, 0]);

  let light: Light | undefined;
  let still = false;
  let wanted = FIRST;
  let calmUntil = 0;
  let playhead = phrases[FIRST]!.from;
  let pointer: { x: number; y: number } | undefined;
  let held: number | undefined;
  let grab = (_x: number, _start: boolean) => {};
  let wake = () => {};
  let stop = () => {};

  const cut = (i: number) => {
    wanted = (i + phrases.length) % phrases.length;
    calmUntil = performance.now() + 14_000;
    wake();
  };

  const show = (i: number) => {
    const el = page.value!;
    scrollTo({ top: el.getBoundingClientRect().top + scrollY + (el.offsetHeight - innerHeight) * i, behavior: still ? "instant" : "smooth" });
  };

  onMounted(() => {
    const root = page.value!;
    const surface = canvas.value!;
    const picture = photo.value!;
    const stage = surface.parentElement!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const shades = [...root.querySelectorAll<HTMLElement>("[data-shade]")];
    const [hangs, rests] = [...root.querySelectorAll<HTMLElement>("[data-slot]")] as [HTMLElement, HTMLElement];
    let width = 1;
    let height = 1;
    let narrow = false;
    let quality = 1;
    let slow = 0;
    let raf = 0;
    let before = 0;
    let seen = true;
    let at = 0;
    let plays = 0;
    let landed = FIRST;
    let grabbed = 0;
    let travel = 1;
    let unveiled = 0;
    /** How far the floor has risen to catch the waveform. */
    let sunk = 0;
    /** The middle of the stretch being cut on the waveform, and how long it is. */
    let centre = middleOf(FIRST);
    let long = lengthOf(FIRST);
    const lean = { x: 0, y: 0 };
    /** One cut at a time: the old yellow goes out, the new phrase lights up, and the line slides until it reaches the clip. */
    const cutting = { lit: 0, slid: 0, opened: 0, from: phrases[FIRST]!.from - SPAN, by: SPAN + lengthOf(FIRST), held: lengthOf(FIRST), arriving: true };

    const frame: Frame = {
      time: 14,
      unrolled: 0,
      arch: [],
      size: 0,
      at: 0,
      span: SPAN,
      held: cutting.held,
      edge: { x: 0, y: 0, w: 0 },
      wave: { x: 0, y: 0, w: 1, h: 0, middle: centre },
      first: phrases[FIRST]!.from,
      playhead,
      cut: { from: 0, to: 0, lit: 0, glow: 1 },
      shade: [],
      photo: { x: 0, y: 0, w: 1, h: 1 },
      person: { x: 0, y: 0, w: 0, h: 0 },
      floor: 1,
      gone: 0,
      hand: { x: 9, y: 9, force: 0 },
    };

    surface.dataset.renderer = "webgl";
    light = createLight(surface, picture) ?? undefined;
    if (!light) {
      const plain = surface.cloneNode() as HTMLCanvasElement;
      plain.dataset.renderer = "plain";
      surface.replaceWith(plain);
      light = createPlainLight(plain);
    }

    const set = (name: string, value: string) => root.style.getPropertyValue(name) !== value && root.style.setProperty(name, value);
    const px = (v: number) => `${(v * height).toFixed(2)}px`;

    /** Hangs the photo, and returns where the speaker's mouth is. A narrow screen gets a smaller room, so the clip has space beside it. */
    const hang = (): Point => {
      const a = width / height;
      const w = narrow ? 0.62 * PHOTO.ratio : Math.max(a, PHOTO.ratio) * 1.01;
      const h = w / PHOTO.ratio;
      const x = narrow ? a - PHOTO.right * w : Math.min(0, Math.max(a - w, a * 0.84 - w * PHOTO.middle));
      const y = 1.006 - h;
      const p = PHOTO.person;
      frame.photo = { x, y, w, h };
      frame.person = { x: x + p.x * w, y: y + p.y * h, w: p.w * w, h: p.h * h };
      frame.floor = mix(y + PHOTO.floor * h, 0.72, sunk);
      Object.assign(picture.style, { left: px(x), top: px(y), width: px(w), height: px(h) });
      return [x + PHOTO.mouth[0]! * w, y + PHOTO.mouth[1]! * h];
    };

    const layout = () => {
      width = stage.clientWidth;
      height = stage.clientHeight;
      narrow = width / height < 0.9;
      set("--mouth", px(hang()[0]));
      light!.resize(width, height, Math.min(devicePixelRatio, width < 700 ? 2 : 1.5) * quality);
    };

    const toBox = (el: HTMLElement, origin: DOMRect): Box => {
      const r = el.getBoundingClientRect();
      return { x: (r.left - origin.left) / height, y: (r.top - origin.top) / height, w: r.width / height, h: r.height / height };
    };

    const pose = (origin: DOMRect) => {
      const a = width / height;
      const [mx, my] = hang();
      const edge = toBox(hangs, origin);
      frame.edge = edge;
      const [cx, cy] = [edge.x + edge.w, edge.y];
      const top = narrow ? cy - 0.1 : 0.115;
      const across = mx - cx;
      const near = narrow ? 0.6 : 1;
      const points: Point[] = [
        [mx, my],
        [mx - 0.032 * near, my - 0.022 * near],
        [mx - 0.042 * near, my - 0.085 * near],
        [mx - across * (narrow ? 0.14 : 0.05), mix(top, my, 0.48)],
        [mx - across * 0.18, mix(top, my, 0.12)],
        [mx - across * 0.5, top],
        [mx - across * 0.83, mix(top, cy, 0.22)],
        [mx - across * 0.96, mix(top, cy, 0.62)],
        [cx, cy],
      ];
      frame.arch = points.map(([x, y], i) => {
        const free = Math.sin((Math.PI * i) / 8) ** 2 * near;
        return [x + free * (lean.x + 0.008 * Math.sin(frame.time * 0.5 + i * 0.7)), y + free * (lean.y + 0.008 * Math.sin(frame.time * 0.37 + i * 0.9))];
      });
      frame.size = narrow ? 0.034 : 0.085;

      const rest = toBox(rests, origin);
      const side = rest.x + rest.w / 2;
      travel = a - side * 2;
      const x = side + (travel * (centre - START)) / REACH;
      frame.wave = { x, y: rest.y, w: rest.w / long, h: narrow ? 0.07 : 0.14, middle: centre };

      const flat = smooth(0, 1, frame.unrolled);
      const left = mix(edge.x, x - rest.w / 2, flat);
      set("--clip-x", px(left));
      set("--clip-y", px(mix(edge.y, rest.y, flat) + flat / height));
      set("--clip-w", px(mix(edge.w, rest.w, flat)));
      set("--handle-x", px(x));
    };

    const advance = (dt: number) => {
      const flat = at > 0.5;
      if (still || flat) {
        if (phrase.value !== wanted || cutting.slid < 1 || !cutting.opened) {
          if (landed !== wanted) playhead = phrases[wanted]!.from;
          phrase.value = landed = wanted;
          Object.assign(cutting, { lit: 1, slid: 1, opened: 1, from: phrases[wanted]!.to, by: 0, held: lengthOf(wanted), arriving: false });
        }
        if (still) playhead = mix(phrases[wanted]!.from, phrases[wanted]!.to, 0.45);
      } else if (wanted !== phrase.value && !cutting.arriving) {
        cutting.opened = 0;
        cutting.lit = Math.max(0, cutting.lit - dt / 0.3);
        if (!cutting.lit) {
          const rest = wrap(frame.at);
          phrase.value = wanted;
          Object.assign(cutting, { slid: 0, from: rest, by: wrap(phrases[wanted]!.to - rest), held: frame.held });
          playhead = phrases[wanted]!.from;
        }
      } else if (cutting.slid < 1) {
        if (!cutting.arriving || cutting.slid > 0.16) cutting.lit = Math.min(1, cutting.lit + dt / 0.5);
        if (cutting.arriving || cutting.lit === 1) cutting.slid = Math.min(1, cutting.slid + dt / (0.9 + (cutting.arriving ? 2.4 : 1.7) * cutting.by));
      } else {
        landed = phrase.value;
        cutting.arriving = false;
        cutting.lit = 1;
        cutting.opened = Math.min(1, cutting.opened + dt / 0.45);
      }

      const leaving = wanted !== phrase.value;
      const slid = cutting.arriving ? 1 - (1 - cutting.slid) ** 2 : smooth(0, 1, cutting.slid);
      const { from, to } = phrases[phrase.value]!;
      frame.at = cutting.from + cutting.by * slid;
      frame.held = mix(cutting.held, to - from, slid);
      frame.first = cutting.arriving ? from : NOT_WAITING;
      const end = cutting.from + cutting.by;
      frame.cut = { from: end - (to - from), to: end, lit: leaving ? 1 : smooth(0, 1, cutting.lit), glow: leaving ? cutting.lit : 1 };

      const ease = still ? 1 : 1 - Math.exp(-dt * (held === undefined ? 9 : 22));
      centre += ((held ?? middleOf(landed)) - centre) * ease;
      long += (lengthOf(landed) - long) * ease;
      if (flat || still) Object.assign(frame.cut, { from: centre - long / 2, to: centre + long / 2 });

      if (still || !cutting.opened || (playhead >= from - 0.001 && playhead <= to + 0.012)) return;
      if (playhead > to) plays++;
      playhead = from;
      if (plays > 1 && !flat && performance.now() > calmUntil) {
        plays = 0;
        wanted = HIGHLIGHTS[(HIGHLIGHTS.indexOf(wanted) + 1) % HIGHLIGHTS.length]!;
      }
    };

    const render = (dt: number) => {
      const target = Math.min(1, Math.max(0, -root.getBoundingClientRect().top / Math.max(1, root.offsetHeight - height)));
      at = still ? Math.round(target) : at + (target - at) * (1 - Math.exp(-dt * 9));
      frame.unrolled = smooth(0.3, 0.85, at);
      frame.gone = smooth(0.25, 0.6, at);
      sunk = smooth(0.45, 0.8, at);
      set("--gone", frame.gone.toFixed(2));
      [1 - smooth(0.14, 0.32, at), smooth(0.62, 0.84, at)].forEach((o, i) => (scenes[i] = Math.round(o * 100) / 100));

      if (!still) {
        frame.time += dt;
        if (cutting.opened) playhead += (dt * 1000) / LENGTH_MS;
        const ease = 1 - Math.exp(-dt * 2.6);
        lean.x += ((pointer ? (pointer.x / width - 0.7) * 0.07 : 0) - lean.x) * ease;
        lean.y += ((pointer ? (pointer.y / height - 0.4) * 0.05 : 0) - lean.y) * ease;
        const quick = 1 - Math.exp(-dt * 7);
        frame.hand.force += ((pointer ? 1 - smooth(0.05, 0.3, at) : 0) - frame.hand.force) * quick;
        if (pointer) {
          const first = frame.hand.force < 0.05 ? 1 : quick;
          frame.hand.x += (pointer.x / height - frame.hand.x) * first;
          frame.hand.y += (pointer.y / height - frame.hand.y) * first;
        }
      }
      advance(dt);
      frame.playhead = playhead;

      const origin = stage.getBoundingClientRect();
      pose(origin);
      frame.shade = shades.map((el) => ({ box: toBox(el, origin), amount: scenes[Number(el.dataset.shade || NaN)] ?? 1 })).filter((s) => s.amount > 0.01);
      unveiled = Math.max(unveiled, cutting.opened);
      set("--opened", smooth(0, 1, unveiled).toFixed(3));

      const { from, to } = phrases[landed]!;
      const busy = !cutting.opened;
      if (!busy) set("--played", Math.min(1, Math.max(0, (playhead - from) / (to - from))).toFixed(3));
      if (clip.value.moment !== landed || clip.value.busy !== busy) clip.value = { moment: landed, busy };
      now.value = timecode(centre - long / 2);
      light!.draw(frame);
    };

    const tick = (t: number) => {
      raf = 0;
      const dt = before ? Math.min(0.05, (t - before) / 1000) : 0.016;
      if (before) slow = slow * 0.96 + (t - before) * 0.04;
      before = t;
      if (slow > 24 && quality > 0.55) {
        quality *= 0.8;
        slow = 12;
        layout();
      }
      render(dt);
      if (!still && seen && !document.hidden) raf = requestAnimationFrame(tick);
    };
    wake = () => {
      if (!raf && seen && !document.hidden) {
        before = 0;
        raf = requestAnimationFrame(tick);
      }
    };

    const settle = () => {
      still = calm.matches;
      layout();
      wake();
    };

    const point = (e: PointerEvent | Touch) => {
      const r = stage.getBoundingClientRect();
      pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
      calmUntil = Math.max(calmUntil, performance.now() + 5000);
    };
    const leave = () => (pointer = undefined);
    const click = (e: MouseEvent) => {
      if (at > 0.3 || (e.target as HTMLElement).closest("a, button, input")) return;
      const r = stage.getBoundingClientRect();
      const found = nearest((e.clientX - r.left) / height, (e.clientY - r.top) / height, frame);
      if (found.distance > 0.1) return;
      const i = phraseAt(found.s);
      cut(i === wanted ? i + 1 : i);
    };
    const release = () => {
      held = undefined;
      dragging.value = false;
    };
    const touch = (e: TouchEvent) => point(e.touches[0]!);

    const listeners = new AbortController();
    const on = { signal: listeners.signal, passive: true };
    root.addEventListener("pointermove", (e) => e.pointerType === "mouse" && point(e), on);
    root.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && leave(), on);
    root.addEventListener("touchstart", touch, on);
    root.addEventListener("touchmove", touch, on);
    root.addEventListener("touchend", leave, on);
    root.addEventListener("touchcancel", leave, on);
    root.addEventListener("click", click, on);
    addEventListener("pointerup", release, on);
    addEventListener("pointercancel", release, on);
    addEventListener("scroll", wake, on);
    document.addEventListener("visibilitychange", wake, on);
    calm.addEventListener("change", settle, on);
    picture.addEventListener("load", wake, on);

    const sized = new ResizeObserver(() => {
      layout();
      wake();
    });
    sized.observe(stage);
    const watch = new IntersectionObserver(([e]) => {
      seen = e!.isIntersecting;
      wake();
    });
    watch.observe(stage);
    settle();

    grab = (x, start) => {
      const from = x / height;
      if (start) {
        const apart = from - frame.wave.x;
        held = Math.abs(apart) < rests.offsetWidth / height / 2 ? centre : centre + (apart / travel) * REACH;
        dragging.value = true;
      } else held = (held ?? centre) + ((from - grabbed) / travel) * REACH * (narrow ? 0.6 : 1);
      grabbed = from;
      held = Math.min(START + REACH, Math.max(START, held));
      cut(phraseAt(held));
    };

    stop = () => {
      cancelAnimationFrame(raf);
      seen = false;
      listeners.abort();
      sized.disconnect();
      watch.disconnect();
      light?.destroy();
    };
  });
  onBeforeUnmount(() => stop());

  /** Drags the clip along the waveform. `x` is in pixels, and `start` is true when the finger or button goes down. */
  const drag = (x: number, start: boolean) => grab(x, start);

  const next = () => {
    cut(wanted + 1);
    return timecode(phrases[wanted]!.from);
  };

  return { phrase, clip, now, dragging, scenes, cut, drag, show, next };
}
