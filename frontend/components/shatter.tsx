"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMotion } from "./motion";
import { fall, mesh, type Shard } from "@/lib/shards";

// Leaving the landing page breaks it like glass from the point that was
// tapped, and the pieces drop to show the workspace behind them.
const CRACK = 240,
  FROST = 140,
  FALL = 760,
  // A slow page load must not leave the visitor behind frosted glass.
  WAIT = 2500;

const Shatter = createContext<(url: string, from?: Element) => void>(() => {});
export const useShatter = () => useContext(Shatter);

const trace = (c: CanvasRenderingContext2D, s: Shard) => {
  c.beginPath();
  s.points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
};

export function ShatterProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { playing, gentle } = useMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef(0);
  const here = useRef(path);
  useEffect(() => {
    here.current = path;
  }, [path]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const leave = useCallback(
    (url: string, x: number, y: number) => {
      const surface = canvas.current;
      const c = surface?.getContext("2d");
      if (frame.current) return;
      if (!surface || !c || !playing || gentle) {
        router.push(url);
        return;
      }
      const width = innerWidth,
        height = innerHeight,
        ratio = Math.min(devicePixelRatio, 1.5);
      surface.width = width * ratio;
      surface.height = height * ratio;
      surface.dataset.on = "true";
      const shards = mesh(x, y, width, height);
      const reach = Math.max(...shards.map((s) => s.distance));
      const start = performance.now(),
        origin = here.current;
      let pushed = false,
        dropped = 0;
      const draw = (now: number) => {
        const t = now - start;
        c.setTransform(ratio, 0, 0, ratio, 0, 0);
        c.clearRect(0, 0, width, height);
        c.lineJoin = "round";
        if (!pushed && t >= CRACK + FROST) {
          pushed = true;
          router.push(url);
        }
        if (pushed && !dropped && (here.current !== origin || t > WAIT))
          dropped = now;
        const front = Math.min(1, t / CRACK) * reach;
        const frost = Math.min(1, Math.max(0, (t - CRACK) / FROST));
        for (const s of shards) {
          if (s.distance > front) continue;
          const p = dropped ? fall(s, reach, (now - dropped) / FALL) : null;
          if (p && p.alpha <= 0) continue;
          c.save();
          if (p) {
            c.translate(s.cx + p.x, s.cy + p.y);
            c.rotate(p.turn);
            c.scale(p.scale, p.scale);
            c.translate(-s.cx, -s.cy);
          }
          trace(c, s);
          c.globalAlpha = frost * (p?.alpha ?? 1);
          c.fillStyle = s.shade;
          c.fill();
          c.globalAlpha = s.glint * 0.3 * (p?.alpha ?? 1);
          c.fillStyle = "#f4eee3";
          c.fill();
          c.globalAlpha = p?.alpha ?? 1;
          c.strokeStyle = s.lit ? "#ffe02e" : "#f4eee399";
          c.lineWidth = (s.lit ? 1.2 : 0.5) + 1.6 * (1 - s.distance / reach);
          c.stroke();
          c.restore();
        }
        if (dropped && now - dropped > FALL) {
          frame.current = 0;
          delete surface.dataset.on;
          c.clearRect(0, 0, width, height);
          return;
        }
        frame.current = requestAnimationFrame(draw);
      };
      frame.current = requestAnimationFrame(draw);
    },
    [router, playing, gentle],
  );

  useEffect(() => {
    if (path !== "/") return;
    function click(e: MouseEvent) {
      if (
        e.defaultPrevented ||
        e.button ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        e.altKey ||
        !(e.target instanceof Element)
      )
        return;
      const link = e.target.closest<HTMLAnchorElement>("a[href]");
      if (
        !link ||
        link.target ||
        link.hasAttribute("download") ||
        link.origin !== location.origin ||
        link.pathname === "/"
      )
        return;
      // Next's Link leaves a prevented click alone, so navigation happens once.
      e.preventDefault();
      const box = link.getBoundingClientRect();
      // A keyboard press has no pointer position.
      const tapped = e.detail > 0;
      leave(
        link.pathname + link.search + link.hash,
        tapped ? e.clientX : box.x + box.width / 2,
        tapped ? e.clientY : box.y + box.height / 2,
      );
    }
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, [path, leave]);

  const from = useCallback(
    (url: string, element?: Element) => {
      const box = element?.getBoundingClientRect();
      leave(
        url,
        box ? box.x + box.width / 2 : innerWidth / 2,
        box ? box.y + box.height / 2 : innerHeight / 2,
      );
    },
    [leave],
  );
  return (
    <Shatter.Provider value={from}>
      {children}
      <canvas ref={canvas} className="shatter" aria-hidden />
    </Shatter.Provider>
  );
}
