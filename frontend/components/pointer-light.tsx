"use client";

import { useEffect, useRef } from "react";

type Point = { x: number; y: number; at: number };

// One sample per rendered frame keeps the trail the same length on high-polling mice.
export function PointerLight() {
  const beacon = useRef<HTMLSpanElement>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const halo = beacon.current!;
    let panel: HTMLElement | null = null;
    let tracked: Point | undefined;
    const release = () => {
      halo.hidden = true;
      panel?.style.removeProperty("--pointer-x");
      panel?.style.removeProperty("--pointer-y");
      panel = null;
    };
    const points: Point[] = [];
    const ripples: (Point & { dark: boolean })[] = [];
    const pulseLife = 700;
    const life = 1060;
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
      release();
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
        const radius = 6 + 61 * (1 - (1 - progress) ** 3);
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
      const intensity = reading ? 0.56 : 1;
      if (panel?.isConnected && tracked !== head) {
        tracked = head;
        const rect = panel.getBoundingClientRect();
        panel.style.setProperty("--pointer-x", head.x - rect.left + "px");
        panel.style.setProperty("--pointer-y", head.y - rect.top + "px");
      }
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
          const r = (reading ? 39 : 68) * (0.36 + 0.64 * w);
          ctx.globalAlpha =
            0.46 * w * intensity * Math.min(1, distance / steps / 7);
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
        const weight = Math.min(1, 1 - (now - b.at) / life);
        segments.push({ curve, weight: Math.pow(Math.max(0, weight), 0.78) });
      }
      // Soft edge, mint body and a fine contrasting filament.
      for (const [width, opacity] of [
        [25, 0.065],
        [13, 0.18],
        [7, 0.51],
        [3.5, 1],
      ]) {
        ctx.strokeStyle = width < 4 ? ink : glow;
        for (const { curve, weight } of segments) {
          ctx.lineWidth = Math.max(0.35, width * weight);
          ctx.globalAlpha = opacity * weight * intensity;
          ctx.stroke(curve);
        }
      }
      // Two delayed strands bend away from the recorded path, then rejoin the tip.
      if (!reading && points.length > 2) {
        for (const side of [-1, 1]) {
          ctx.beginPath();
          let prevX = 0,
            prevY = 0;
          for (let i = 0; i < points.length; i++) {
            const p = points[i],
              next = points[i + 1] ?? p,
              prev = points[i - 1] ?? p;
            const dx = next.x - prev.x,
              dy = next.y - prev.y;
            const len = Math.hypot(dx, dy);
            const u = Math.max(0, Math.min(1, (now - p.at) / life));
            const amp =
              Math.min(19, len * 0.65) *
              Math.sin(Math.PI * u) *
              side *
              (0.72 + 0.28 * Math.sin(11 * u + now * 0.004 + side));
            const px = p.x - (dy * amp) / (len || 1),
              py = p.y + (dx * amp) / (len || 1);
            if (!i) ctx.moveTo(px, py);
            else
              ctx.quadraticCurveTo(
                prevX,
                prevY,
                (prevX + px) / 2,
                (prevY + py) / 2,
              );
            prevX = px;
            prevY = py;
          }
          ctx.lineTo(head.x, head.y);
          ctx.strokeStyle = darkInk
            ? "#06768b"
            : side > 0
              ? "#9feaff"
              : "#58ffd0";
          ctx.globalAlpha = 0.72 * alpha;
          ctx.lineWidth = 1.25;
          ctx.stroke();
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
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      if (
        e.buttons !== 0 ||
        !(e.target instanceof Element) ||
        e.target.closest("dialog")
      ) {
        release();
        return;
      }
      const now = performance.now();
      if (
        latest &&
        (now - latest.at > life ||
          (now - latest.at > 100 &&
            Math.hypot(latest.x - e.clientX, latest.y - e.clientY) > 600))
      )
        points.length = 0;
      latest = { x: e.clientX, y: e.clientY, at: now };
      if (!points.length) points.push(latest);
      overLink = !!e.target.closest("a,button,[role=button],summary");
      const hot = e.target.closest<HTMLElement>(
        ".topic-samples button,.index-empty,.index-controls,.composer,.return-row,.workspace-index .row,.starting-points button,.suggest button",
      );
      if (panel !== hot) {
        release();
        panel = hot;
      }
      halo.hidden = !overLink;
      if (overLink) {
        halo.style.transform =
          "translate3d(" + e.clientX + "px," + e.clientY + "px,0)";
        halo.classList.toggle(
          "on-light",
          onLight(e) || !!e.target.closest(".primary,.lens-cta,.send"),
        );
      }
      reading =
        !overLink &&
        !!e.target.closest(
          ".reader,.lab-reader,article,.answer,.editor-av,.text-layer,input,textarea,select,[contenteditable=true]",
        );
      darkInk = onLight(e);
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const press = (e: PointerEvent) => {
      if (e.button !== 0 || quiet(e)) return;
      if (e.pointerType === "mouse") release();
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
    window.addEventListener("scroll", release, {
      passive: true,
      capture: true,
    });
    window.addEventListener("keydown", release);
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", move, {
      passive: true,
      capture: true,
    });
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
      window.removeEventListener("scroll", release, true);
      window.removeEventListener("keydown", release);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerdown", press, true);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", reset);
    };
  }, []);
  return (
    <>
      <canvas aria-hidden className="pointer-light" ref={ref} />
      <span aria-hidden ref={beacon} className="pointer-beacon" hidden />
    </>
  );
}
