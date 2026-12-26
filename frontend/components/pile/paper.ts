import { CanvasTexture, SRGBColorSpace } from "three";
import { guide } from "@/lib/field-guide";

// A4 in scene units, 1 = 10 cm.
export const PAGE_W = 2.1;
export const PAGE_H = 2.97;
const PAPER = "#f1eadb";
const INK = "#1d1a16";
const SENTENCE =
  "The thermocline is the zone where temperature falls rapidly with depth.";

/** One highlighted run on the page, in 0..1 page coordinates from top left. */
export type Run = { x0: number; x1: number; y0: number; y1: number };

function sheet(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = "alphabetic";
  return { canvas, ctx };
}
function texture(canvas: HTMLCanvasElement) {
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** Page 2 of the bundled Alpine Lakes PDF, with the answer's position. */
export function answerPage(width: number) {
  const height = Math.round((width * PAGE_H) / PAGE_W);
  const { canvas, ctx } = sheet(width, height);
  const u = width / 1000;
  const left = 110 * u,
    right = width - 110 * u;
  ctx.fillStyle = INK;
  ctx.font = `500 ${20 * u}px "Geist Variable", sans-serif`;
  ctx.fillText("Alpine Lakes.pdf", left, 108 * u);
  ctx.textAlign = "right";
  ctx.fillText("2", right, 108 * u);
  ctx.textAlign = "left";
  ctx.fillRect(left, 128 * u, right - left, 2 * u);
  ctx.font = `400 ${92 * u}px Anton, sans-serif`;
  ctx.fillText("LAYERS BENEATH", left, 268 * u);
  ctx.fillText("THE SURFACE", left, 378 * u);

  const { text } = guide[1];
  const start = text.indexOf(SENTENCE),
    end = start + SENTENCE.length;
  ctx.font = `400 ${37 * u}px Georgia, serif`;
  const space = ctx.measureText(" ").width;
  const runs: Run[] = [];
  let x = left,
    y = 480 * u,
    at = 0,
    line = -1;
  for (const word of text.split(" ")) {
    const w = ctx.measureText(word).width;
    if (x + w > right) {
      x = left;
      y += 58 * u;
    }
    ctx.fillText(word, x, y);
    if (at >= start && at < end) {
      if (line !== y) {
        line = y;
        runs.push({
          x0: (x - 9 * u) / width,
          x1: 0,
          y0: (y - 37 * u) / height,
          y1: (y + 14 * u) / height,
        });
      }
      runs[runs.length - 1].x1 = (x + w + 9 * u) / width;
    }
    x += w + space;
    at += word.length + 1;
  }
  return { map: texture(canvas), runs };
}

/** Text greeked for the pile. It is never close enough to read. */
export function pilePage() {
  const { canvas, ctx } = sheet(512, 724);
  ctx.fillStyle = "#1d1a16cc";
  ctx.fillRect(56, 66, 250, 26);
  ctx.fillStyle = "#1d1a1688";
  for (let i = 0; i < 25; i++) {
    let x = 56;
    const y = 130 + i * 21;
    if (i % 8 === 7) continue;
    const stop = i % 8 === 6 ? 270 : 456;
    for (let j = 0; x < stop; j++) {
      const w = 14 + ((i * 31 + j * 47) % 38);
      ctx.fillRect(x, y, Math.min(w, stop - x), 6);
      x += w + 7;
    }
  }
  return texture(canvas);
}

export function cardFaces() {
  const face = (
    label: string,
    title: string[],
    small: string,
    fill: string,
  ) => {
    const { canvas, ctx } = sheet(1024, 640);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 1024, 640);
    ctx.fillStyle = INK;
    ctx.font = '500 30px "Geist Variable", sans-serif';
    ctx.fillText(label, 64, 92);
    ctx.font = "400 104px Anton, sans-serif";
    title.forEach((t, i) => ctx.fillText(t, 64, 270 + i * 124));
    ctx.font = '500 30px "Geist Variable", sans-serif';
    ctx.fillText(small, 64, 576);
    return texture(canvas);
  };
  return [
    face(
      "Question",
      ["WHERE DOES LAKE", "TEMPERATURE DROP", "FASTEST?"],
      "",
      PAPER,
    ),
    face("Answer", ["THE THERMOCLINE"], "Alpine Lakes.pdf, page 2", "#ffe02e"),
  ];
}
