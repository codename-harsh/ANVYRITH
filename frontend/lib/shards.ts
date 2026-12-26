// Geometry for the glass-break transition. Kept apart from the canvas code so
// it can be tested without a browser.
export type Shard = {
  points: [number, number][];
  cx: number;
  cy: number;
  distance: number;
  spin: number;
  lit: boolean;
  // How much light the piece catches, 0 to 1.
  glint: number;
  shade: string;
};

const RAYS = 15;
const RINGS = [0, 0.06, 0.16, 0.34, 0.62, 1];
const SHADES = ["#0b0a09", "#12100d", "#191612", "#0f0e0c"];

// Cracks run out from the tap as rays, and rings join them into pieces. The
// outermost ring lies past the farthest corner, so the pieces cover the screen.
export function mesh(
  x: number,
  y: number,
  width: number,
  height: number,
  random = Math.random,
): Shard[] {
  const far = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  const slice = (Math.PI * 2) / RAYS;
  const last = RINGS.length - 1;
  const rays = Array.from(
    { length: RAYS },
    (_, i) => (i + (random() - 0.5) * 0.6) * slice,
  );
  const grid = rays.map((angle) =>
    RINGS.map((ring, k): [number, number] => {
      const wobble = k && k < last ? 1 + (random() - 0.5) * 0.62 : 1;
      const r = ring * far * wobble * (k === last ? 1.5 : 1);
      const a = angle + (k && k < last ? (random() - 0.5) * 0.12 : 0);
      return [x + Math.cos(a) * r, y + Math.sin(a) * r];
    }),
  );
  const shards: Shard[] = [];
  const add = (points: [number, number][]) => {
    const cx = points.reduce((n, p) => n + p[0], 0) / points.length;
    const cy = points.reduce((n, p) => n + p[1], 0) / points.length;
    shards.push({
      points,
      cx,
      cy,
      distance: Math.hypot(cx - x, cy - y),
      spin: (random() - 0.5) * 2.4,
      lit: random() < 0.07,
      glint: random() ** 3,
      shade: SHADES[Math.floor(random() * SHADES.length)],
    });
  };
  for (let i = 0; i < RAYS; i++) {
    const a = grid[i],
      b = grid[(i + 1) % RAYS];
    for (let k = 0; k < last; k++) {
      if (!k) add([a[0], a[1], b[1]]);
      else if (random() < 0.62) {
        add([a[k], a[k + 1], b[k + 1]]);
        add([a[k], b[k + 1], b[k]]);
      } else add([a[k], a[k + 1], b[k + 1], b[k]]);
    }
  }
  return shards;
}

// Where a piece is at progress p (0 to 1). Pieces near the tap let go first.
export function fall(s: Shard, reach: number, p: number) {
  const delay = (s.distance / reach) * 0.35;
  const t = Math.min(1, Math.max(0, (p - delay) / (1 - delay)));
  return {
    x: s.spin * 60 * t,
    y: 1100 * t * t - 40 * t,
    turn: s.spin * t,
    scale: 1 - 0.25 * t,
    alpha: 1 - Math.max(0, (t - 0.45) / 0.55),
  };
}
