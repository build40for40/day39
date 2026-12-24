import { MOMENT, SECONDS, type Stretch } from "./episode.ts";

const SETTLE = 0.45;
const LIFT = 1.7;
/** The cut starts a little before the moment is over. */
const EARLY = 2.6;
/** How long a clip rests at its end before it plays again. */
export const REST = 0.8;

/** Where a clip rests when nothing moves: most of the way through. */
export const resting = (clip: Stretch) => clip.from + (clip.to - clip.from) * 0.62;

/** The playhead. It plays by itself, goes where it's dragged, and cuts out the moment when it reaches it. */
export class Scrub {
  time = MOMENT.from - 0.4;
  /** What's playing. It's inside the clip while one is cut out. */
  heard = this.time;
  private cut: Stretch = MOMENT;
  /** How many clips it has cut, so the next can show the other speaker. */
  cuts = 0;
  /** 0 is in the wall, 1 is lifted out as a clip. */
  lift = 0;
  /** Holds the episode where it is. Dragging still works. */
  paused = false;
  cutting = false;
  private speed = 0;
  private target: number | null = null;
  private rested = 0;
  private since = Infinity;

  seek(time: number) {
    this.target = Math.min(SECONDS - 0.05, Math.max(0, time));
    this.since = 0;
  }

  /** Moves the playhead by a few seconds, for the keyboard. */
  nudge(by: number) {
    this.seek((this.target ?? this.time) + by);
  }

  /** Someone is moving the playhead, or just was. */
  get scrubbing() {
    return this.since < 1.2;
  }

  private get inside() {
    return this.time >= this.cut.from && this.time < this.cut.to;
  }

  step(dt: number, onStage: boolean) {
    this.since += dt;
    if (!onStage) {
      this.cutting = false;
      this.target = null;
      this.lift = Math.max(0, this.lift - dt * 2);
      return;
    }

    if (this.target !== null) {
      this.speed += ((this.target - this.time) * 90 - this.speed * 15) * dt;
      this.time += this.speed * dt;
      const still = Math.abs(this.speed) < 0.6 && Math.abs(this.target - this.time) < 0.3;
      this.rested = still ? this.rested + dt : 0;
      if (this.cutting && !this.inside) this.cutting = false;
      if (this.rested >= SETTLE && this.lift === 0) {
        if (this.inside) this.start();
        this.target = null;
      }
    } else if (!this.cutting && this.lift === 0 && !this.paused) {
      this.time += dt;
      if (this.inside && this.time >= this.cut.to - EARLY) this.start();
      if (this.time > SECONDS) this.time = this.cut.from - 3;
    } else if (this.cutting && !this.paused) {
      if (this.heard >= this.cut.to + REST) {
        this.cutting = false;
        this.time = this.cut.to + 0.05;
      }
    }

    this.lift = Math.min(1, Math.max(0, this.lift + ((this.cutting ? 1 : -2.4) * dt) / LIFT));
    if (this.lift > 0) this.heard = this.paused ? resting(this.cut) : Math.min(this.heard + dt, this.cut.to + REST);
    else this.heard = this.time;
  }

  private start() {
    this.cutting = true;
    this.cuts++;
    this.heard = this.cut.from;
  }

  /** Straight to the finished clip, or to a time with nothing cut out, for people who asked for less motion. */
  settle(time = resting(this.cut)) {
    this.time = this.heard = time;
    this.lift = this.inside ? 1 : 0;
  }
}
