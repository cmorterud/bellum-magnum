// The gas mask's drawings as finished pictures. They are full-screen SVG with
// cloth noise and soft edges, and showing them as they are had Chrome work all
// of that out when the mask went on, in the middle of a battle: 0.6 s without a
// picture the first time (Tesla T4, 2026-12-25), and a shorter hitch each time
// after. So each is painted once, while the battle loads, and only shown later.

import { yieldToBrowser } from "./engine/sliced-work";

export const maskPaintRules = {
  // How far a picture reaches past each edge of the view, as a share of it: the
  // mask tilts as it goes on, and must not show its own edge.
  margin: 0.06,
  // Canvas pixels for each CSS pixel at most, and across at most.
  sharpest: 1.5,
  widest: 2560,
  // Canvas pixels down that are painted at once.
  strip: 128,
};

export type MaskPicture = { svg: string; soft?: boolean };

// The size of a picture in canvas pixels. A soft one has nothing finer than its
// blur, so half as many each way are enough.
export function pictureSize(width: number, height: number, ratio: number, soft = false) {
  const { margin, sharpest, widest } = maskPaintRules,
    across = width * (1 + 2 * margin),
    scale = Math.min(Math.min(sharpest, ratio) * across, widest) / across / (soft ? 2 : 1);
  return { width: Math.max(1, Math.round(across * scale)), height: Math.max(1, Math.round(height * (1 + 2 * margin) * scale)) };
}

// The drawing on its own, with the margin round its 160 x 90 view.
export function standalone(svg: string, size: { width: number; height: number }) {
  // The drawing fills the view, cut at two of its edges.
  const grown = 1 + 2 * maskPaintRules.margin,
    k = Math.max(size.width / 160, size.height / 90) / grown,
    w = size.width / k,
    h = size.height / k;
  return svg.replace(
    /^<svg[^>]*>/,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" viewBox="${80 - w / 2} ${45 - h / 2} ${w} ${h}">`,
  );
}

// One layer of the mask: a canvas that keeps its picture while hidden.
export class MaskLayer {
  private canvas?: HTMLCanvasElement;
  private wanted = "";
  constructor(private readonly root: HTMLElement) {
    root.style.inset = `${-maskPaintRules.margin * 100}%`;
  }
  async paint(picture: MaskPicture, view: { width: number; height: number; ratio: number }) {
    const size = pictureSize(view.width, view.height, view.ratio, picture.soft),
      text = standalone(picture.svg, size);
    if (text === this.wanted) return;
    this.wanted = text;
    const image = new Image(size.width, size.height);
    image.src = `data:image/svg+xml,${encodeURIComponent(text)}`;
    await image.decode();
    // A later picture was asked for meanwhile.
    if (text !== this.wanted) return;
    const canvas = document.createElement("canvas");
    Object.assign(canvas, size);
    if (typeof OffscreenCanvas === "function") {
      // Taking the bitmap has it painted now. A canvas nobody sees may put it
      // off until it is shown.
      // In strips with a pause after each: a whole one holds the page up for 0.2 s.
      const whole = canvas.getContext("2d")!,
        { strip } = maskPaintRules;
      for (let y = 0; y < size.height; y += strip) {
        const off = new OffscreenCanvas(size.width, Math.min(strip, size.height - y));
        off.getContext("2d")!.drawImage(image, 0, -y);
        const painted = off.transferToImageBitmap();
        whole.drawImage(painted, 0, y);
        painted.close();
        await yieldToBrowser();
        if (text !== this.wanted) return;
      }
    } else canvas.getContext("2d")!.drawImage(image, 0, 0);
    this.canvas?.remove();
    this.root.append((this.canvas = canvas));
  }
}
