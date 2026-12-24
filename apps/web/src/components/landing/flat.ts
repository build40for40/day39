import { CROWD, RECORDING } from "./photos.ts";
import { lerp } from "./room.ts";
import type { Frame } from "./scene.ts";

export interface Colours {
  night: string;
  ice: string;
  light: string;
}

/** The same room on a plain 2D canvas, for browsers without WebGL 2. */
export class Flat {
  private ctx: CanvasRenderingContext2D;
  private person?: HTMLImageElement;
  private crowd?: HTMLImageElement;

  constructor(
    private canvas: HTMLCanvasElement,
    private colours: Colours,
  ) {
    this.ctx = canvas.getContext("2d", { alpha: false })!;
  }

  show(which: "person" | "crowd", image: HTMLImageElement) {
    this[which] = image;
  }

  draw(frame: Frame, ratio: number) {
    const { ctx, canvas } = this;
    canvas.width = Math.round(frame.width * ratio);
    canvas.height = Math.round(frame.height * ratio);
    ctx.scale(ratio, ratio);
    ctx.fillStyle = this.colours.night;
    ctx.fillRect(0, 0, frame.width, frame.height);

    ctx.globalCompositeOperation = "lighter";
    for (const b of frame.beams) {
      ctx.fillStyle = b.warm > 0.5 ? this.colours.light : this.colours.ice;
      const strips = [
        { size: 46, alpha: 0.018 },
        { size: 14, alpha: 0.05 },
        { size: b.width + b.soft * 2, alpha: 0.8 },
      ];
      for (const { size, alpha } of strips) {
        ctx.globalAlpha = Math.min(1, alpha * b.glow);
        ctx.fillRect(b.x - size / 2, b.base - b.up, size, b.up);
        ctx.globalAlpha *= frame.reflect * 0.4;
        ctx.fillRect(b.x - size / 2, b.base, size, b.down);
      }
    }
    ctx.globalCompositeOperation = "source-over";

    const { person, crowd } = frame;
    const place = (image: HTMLImageElement | undefined, x: number, y: number, width: number, height: number, alpha: number) => {
      if (!image) return;
      ctx.globalAlpha = alpha;
      ctx.drawImage(image, x - width / 2, y - height, width, height);
    };
    place(this.person, person.x, person.y, person.width, (person.width * RECORDING.height) / RECORDING.width, person.alpha * person.there);
    place(this.crowd, frame.width / 2, crowd.y, crowd.width, (crowd.width * CROWD.height) / CROWD.width, crowd.alpha);
    ctx.globalAlpha = crowd.alpha;
    const top = crowd.y - (crowd.width * CROWD.height) / CROWD.width;
    const sunk = ctx.createLinearGradient(0, lerp(top, frame.height, 0.3), 0, lerp(top, frame.height, 0.92));
    sunk.addColorStop(0, `${this.colours.night}00`);
    sunk.addColorStop(1, this.colours.night);
    ctx.fillStyle = sunk;
    ctx.fillRect(0, 0, frame.width, frame.height);
    ctx.globalAlpha = 1;
  }

  dispose() {}
}
