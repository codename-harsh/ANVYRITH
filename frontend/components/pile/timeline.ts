// The film is a pure function of scroll progress (0..1). Nothing here keeps
// state, so scrolling up replays every frame backwards.

export const SHEETS = 412;

export const clamp = (v: number, lo = 0, hi = 1) =>
  Math.min(hi, Math.max(lo, v));
/** Eased 0..1 as p moves from a to b. */
export const ramp = (a: number, b: number, p: number) => {
  const t = clamp((p - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const DIVE = [0.36, 0.58] as const;
export const MARK = [0.655, 0.725] as const;

/** Sheets still below the camera. The scene and the counter both use this. */
export function sheetsLeft(p: number) {
  const t = clamp((p - DIVE[0]) / (DIVE[1] - DIVE[0]));
  return 1 + (SHEETS - 1) * (1 - t) ** 1.6;
}

export function counter(p: number): [string, string] {
  if (p >= (MARK[0] + MARK[1]) / 2) return ["1", "line that answers it"];
  const left = Math.round(sheetsLeft(p));
  return [String(left), left === 1 ? "page left" : "pages in the pile"];
}

// Text is on screen between these points. The camera rests inside them.
export const BEATS = [
  [-1, 0.09],
  [0.14, 0.25],
  [0.37, 0.53],
  [0.625, 0.745],
  [0.8, 0.885],
  [0.94, 2],
] as const;

const FADE = 0.022;
export function beatOpacity(i: number, p: number) {
  const [from, to] = BEATS[i];
  return Math.min(
    clamp((p - from + FADE) / FADE),
    clamp((to + FADE - p) / FADE),
  );
}

type V3 = readonly [number, number, number];
export type Shot = {
  at: number;
  pos: V3;
  look: V3;
  /** 0 keeps the horizon level, 1 looks down with the page upright. */
  down: number;
  /** Moves the subject away from the text, as a share of the frame. */
  shift: readonly [number, number];
};

/** Centre of the marked sentence on the desk, in world units. */
export type Line = { x: number; z: number };

export function shots(phone: boolean, line: Line): Shot[] {
  const s = (x: number, y: number, px = 0, py = 0): [number, number] =>
    phone ? [px, py] : [x, y];
  const far = phone ? 1.75 : 1;
  const v = (x: number, y: number, z: number): V3 => [
    x * far,
    y * far,
    z * far,
  ];
  const hero = s(-0.235, 0, 0, -0.23);
  const close = s(-0.235, 0, 0, -0.2);
  return [
    { at: 0, pos: v(3.7, 2.7, 5.6), look: [0, 0.95, 0], down: 0, shift: hero },
    {
      at: 0.07,
      pos: v(3.6, 2.65, 5.5),
      look: [0, 0.95, 0],
      down: 0,
      shift: hero,
    },
    { at: 0.15, pos: v(3, 2.5, 5.3), look: [0, 1, 0], down: 0, shift: hero },
    {
      at: 0.25,
      pos: v(2.5, 2.4, 5.3),
      look: [0, 0.95, 0],
      down: 0,
      shift: hero,
    },
    // Outside the pile while it opens, so the burst is seen whole.
    {
      at: 0.315,
      pos: [phone ? 7 : 5, 15, phone ? 19 : 13],
      look: [0, 7.5, 0],
      down: 0.1,
      shift: [0, 0],
    },
    {
      at: DIVE[0],
      pos: [0, 21.6, 1.4],
      look: [0, 0, 0],
      down: 1,
      shift: s(-0.14, 0, 0, -0.12),
    },
    {
      at: DIVE[1],
      pos: [0, phone ? 7.4 : 4.6, 0.7],
      look: [0, 0, 0],
      down: 1,
      shift: s(-0.2, 0, 0, -0.18),
    },
    {
      at: 0.635,
      pos: [line.x, phone ? 6.9 : 3.8, line.z + 1.1],
      look: [line.x, 0, line.z],
      down: 1,
      shift: close,
    },
    {
      at: 0.745,
      pos: [line.x, phone ? 6.6 : 3.55, line.z + 1.2],
      look: [line.x, 0, line.z],
      down: 1,
      shift: close,
    },
    {
      at: 0.81,
      pos: v(0.5, 2.1, 3.9),
      look: [0, 0.7, 0],
      down: 0,
      shift: s(-0.235, 0, 0, -0.2),
    },
    {
      at: 0.89,
      pos: v(0.3, 2.1, 3.8),
      look: [0, 0.7, 0],
      down: 0,
      shift: s(-0.235, 0, 0, -0.2),
    },
    {
      at: 1,
      pos: v(1.2, 4.2, 4.5),
      look: [0.5, 0, 0.15],
      down: 0,
      shift: s(-0.235, 0, 0, -0.2),
    },
  ];
}

export function camera(p: number, list: Shot[]): Omit<Shot, "at"> {
  let i = 0;
  while (i < list.length - 2 && p > list[i + 1].at) i++;
  const a = list[i],
    b = list[i + 1];
  const t = ramp(a.at, b.at, p);
  const m3 = (x: V3, y: V3): V3 => [
    mix(x[0], y[0], t),
    mix(x[1], y[1], t),
    mix(x[2], y[2], t),
  ];
  const pos = m3(a.pos, b.pos) as [number, number, number];
  // During the dive the height follows the sheets, not the clock.
  if (p > DIVE[0] && p <= DIVE[1])
    pos[1] = mix(b.pos[1], a.pos[1], (sheetsLeft(p) - 1) / (SHEETS - 1));
  return {
    pos,
    look: m3(a.look, b.look),
    down: mix(a.down, b.down, t),
    shift: [mix(a.shift[0], b.shift[0], t), mix(a.shift[1], b.shift[1], t)],
  };
}
