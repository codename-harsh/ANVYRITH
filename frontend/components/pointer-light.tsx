"use client";

import { useEffect, useRef } from "react";

type Point = { x: number; y: number; at: number };

// One sample per rendered frame keeps the trail the same length on high-polling mice.
export function PointerLight() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const points: Point[] = [];
    const ripples: (Point & { dark: boolean })[] = [];
    const pulseLife = 620;
    const life = 790;
    // Cache the soft bloom rather than running a full-screen blur on every move.
    function bloom(dark: boolean) {
      const tile = document.createElement("canvas");
      tile.width = tile.height = 128;
      const brush = tile.getContext("2d")!;
      const g = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
      const tint = dark ? "#007f87" : "#22ffdb";
      g.addColorStop(0, dark ? "#007274" : "#baffff");
      g.addColorStop(0.12, tint + "bf");
      g.addColorStop(0.36, tint + "56");
      g.addColorStop(0.66, tint + "19");
      g.addColorStop(1, tint + "00");
      brush.fillStyle = g;
      brush.fillRect(0, 0, 128, 128);
      return tile;
    }
    const mint = bloom(false),
      teal = bloom(true);
    let reading = false;
    let frame = 0;
    let latest: Point | undefined;
    let overLink = false;
    let darkInk = false;
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      latest = undefined;
      points.length = 0;
      ripples.length = 0;
      ctx.clearRect(0, 0, el.width, el.height);
    };
    const resize = () => {
      reset();
      const scale = Math.min(1.5, window.devicePixelRatio);
      el.width = Math.ceil(innerWidth * scale);
      el.height = Math.ceil(innerHeight * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    };
    const draw = (now: number) => {
      frame = 0;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      while (ripples.length && now - ripples[0].at >= pulseLife)
        ripples.shift();
      for (const ring of ripples) {
        const progress = Math.max(0, (now - ring.at) / pulseLife);
        const fade = (1 - progress) ** 1.5;
        const radius = 5 + 43 * (1 - (1 - progress) ** 3);
        ctx.strokeStyle = ring.dark ? "#00645e" : "#54ffdb";
        for (const [width, opacity] of [
          [8, 0.12],
          [1.6, 0.95],
        ]) {
          ctx.globalAlpha = opacity * fade;
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, radius, 0, 2 * Math.PI);
          ctx.stroke();
        }
        if (progress > 0.12) {
          ctx.lineWidth = 1;
          ctx.globalAlpha = 0.6 * fade;
          ctx.strokeStyle = ring.dark ? "#00534e" : "#eafff9";
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, radius * progress, 0, 2 * Math.PI);
          ctx.stroke();
        }
      }
      if (ripples.length) frame = requestAnimationFrame(draw);
      if (!latest) return;
      const head = latest;
      const age = Math.max(0, now - head.at);
      if (age < life && points.at(-1) !== head) points.push(head);
      while (points.length && now - points[0].at > life) points.shift();
      if (age >= life) {
        latest = undefined;
        points.length = 0;
        return;
      }
      const alpha = Math.min(1, (1 - age / life) * 1.7);
      const intensity = reading ? 0.48 : 1;
      const wash = darkInk ? teal : mint;
      const glow = darkInk ? "#008e80" : "#31ffce";
      const ink = darkInk ? "#00453c" : "#f4fffd";
      ctx.lineCap = "round";
      // Join adjacent midpoints so a change of direction leaves a smooth curve.
      const segments = [];
      let stamps = 0;
      // Stamps follow distance rather than event frequency for consistent light.
      for (let i = points.length - 1; i > 0 && stamps < 150; i--) {
        const a = points[i],
          b = points[i - 1];
        const distance = Math.hypot(b.x - a.x, b.y - a.y);
        const steps = Math.ceil(distance / 9);
        for (let j = 0; j < steps && stamps < 150; j++, stamps++) {
          const t = j / steps;
          const w = Math.max(
            0,
            Math.min(1, 1 - (now - a.at + (a.at - b.at) * t) / life),
          );
          const r = (reading ? 33 : 56) * (0.32 + 0.68 * w);
          ctx.globalAlpha =
            0.34 * w * intensity * Math.min(1, distance / steps / 7);
          ctx.drawImage(
            wash,
            a.x + (b.x - a.x) * t - r,
            a.y + (b.y - a.y) * t - r,
            2 * r,
            2 * r,
          );
        }
      }
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i],
          c = points[i + 1] ?? b;
        const curve = new Path2D();
        if (i === 1) curve.moveTo(a.x, a.y);
        else curve.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
        curve.quadraticCurveTo(b.x, b.y, (b.x + c.x) / 2, (b.y + c.y) / 2);
        segments.push({ curve, weight: Math.min(1, 1 - (now - b.at) / life) });
      }
      // Soft edge, mint body and a fine contrasting filament.
      for (const [width, opacity] of [
        [22, 0.08],
        [11, 0.24],
        [6, 0.6],
        [3, 1],
      ]) {
        ctx.strokeStyle = width < 4 ? ink : glow;
        for (const { curve, weight } of segments) {
          ctx.lineWidth = Math.max(0.35, width * weight);
          ctx.globalAlpha = opacity * weight * intensity;
          ctx.stroke(curve);
        }
      }
      ctx.globalAlpha = alpha * intensity;
      ctx.drawImage(wash, head.x - 58, head.y - 58, 116, 116);
      ctx.beginPath();
      ctx.arc(head.x, head.y, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = ink;
      ctx.fill();
      if (overLink) {
        ctx.beginPath();
        ctx.arc(head.x, head.y, 13, 0, Math.PI * 2);
        ctx.strokeStyle = glow;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      if (!frame && age < life) frame = requestAnimationFrame(draw);
    };
    const quiet = (e: PointerEvent) =>
      !(e.target instanceof Element) ||
      !!e.target.closest("input,textarea,select,[contenteditable=true],dialog");
    const onLight = (e: PointerEvent) =>
      e.target instanceof Element &&
      !e.target.closest(
        ".av-tools,.lens-try,.lens-bottom,.lens-signature,.showcase footer",
      ) &&
      document.documentElement.classList.contains("day");
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (quiet(e) || e.buttons !== 0 || !(e.target instanceof Element)) {
        latest = undefined;
        points.length = 0;
        if (!frame) frame = requestAnimationFrame(draw);
        return;
      }
      const now = performance.now();
      if (
        latest &&
        (now - latest.at > life ||
          Math.hypot(latest.x - e.clientX, latest.y - e.clientY) > 600)
      )
        points.length = 0;
      latest = { x: e.clientX, y: e.clientY, at: now };
      if (!points.length) points.push(latest);
      overLink = !!e.target.closest("a,button,[role=button]");
      reading =
        !overLink &&
        !!e.target.closest(
          ".reader,.lab-reader,article,.answer,.editor-av,.text-layer",
        );
      darkInk = onLight(e);
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const press = (e: PointerEvent) => {
      if (e.button !== 0 || quiet(e)) return;
      if (e.pointerType === "mouse") move(e);
      if (ripples.length >= 5) ripples.shift();
      ripples.push({
        x: e.clientX,
        y: e.clientY,
        at: performance.now(),
        dark: onLight(e),
      });
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType === "mouse") reset();
    };
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", press, {
      passive: true,
      capture: true,
    });
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", reset);
    resize();
    return () => {
      reset();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", press, true);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", reset);
    };
  }, []);
  return <canvas aria-hidden className="pointer-light" ref={ref} />;
}
