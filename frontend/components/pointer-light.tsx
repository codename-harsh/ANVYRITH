"use client";

import { useEffect, useRef } from "react";

type Point = { x: number; y: number; at: number };

// One sample per rendered frame keeps the trail the same length on high-polling mice.
export type TrailStyle = "fine" | "dots" | "twin";
export function PointerLight({ style }: { style: TrailStyle }) {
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
    const life = 420;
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
      // Limit the tail in both time and CSS pixels, even on fast flicks.
      const length = reading ? 105 : 185;
      let prevX = 0,
        prevY = 0,
        travelled = 0,
        nextDot = 9;
      ctx.shadowBlur = 4;
      ctx.shadowColor = glow;
      for (let i = points.length - 1; i > 0; i--) {
        const a = points[i],
          b = points[i - 1];
        const dx = b.x - a.x,
          dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (!dist) continue;
        const ratio = Math.min(1, (length - travelled) / dist);
        const weight = Math.max(
          0,
          Math.min(1 - (now - a.at) / life, 1 - travelled / length),
        );
        ctx.globalAlpha = intensity * weight;
        if (style === "dots") {
          while (nextDot <= travelled + dist * ratio) {
            const t = (nextDot - travelled) / dist;
            ctx.fillStyle = darkInk ? ink : "#90ffe9";
            ctx.beginPath();
            ctx.arc(
              a.x + dx * t,
              a.y + dy * t,
              0.55 + 1.35 * weight,
              0,
              Math.PI * 2,
            );
            ctx.fill();
            nextDot += 9;
          }
        } else {
          // Split along the normal so vertical strokes also show two threads.
          const spread =
            style === "twin"
              ? 3 * Math.sin((Math.PI * (travelled + dist * ratio)) / length)
              : 0;
          const offsetX = (-dy * spread) / dist,
            offsetY = (dx * spread) / dist;
          for (const side of style === "twin" ? [-1, 1] : [0]) {
            ctx.beginPath();
            ctx.moveTo(a.x + side * prevX, a.y + side * prevY);
            ctx.lineTo(
              a.x + dx * ratio + side * offsetX,
              a.y + dy * ratio + side * offsetY,
            );
            ctx.lineWidth = (side ? 1.25 : 1.7) * (0.3 + 0.7 * weight);
            ctx.strokeStyle = darkInk ? ink : side > 0 ? "#b6caff" : "#8cffe7";
            ctx.stroke();
          }
          prevX = offsetX;
          prevY = offsetY;
        }
        travelled += dist;
        if (travelled >= length) {
          points.splice(0, i - 1);
          break;
        }
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = alpha * intensity;
      ctx.drawImage(wash, head.x - 12, head.y - 12, 24, 24);
      ctx.beginPath();
      ctx.arc(head.x, head.y, 1.65, 0, Math.PI * 2);
      ctx.fillStyle = ink;
      ctx.fill();
      if (!frame && age < life) frame = requestAnimationFrame(draw);
    };
    const quiet = (e: PointerEvent) =>
      !(e.target instanceof Element) ||
      !!e.target.closest("input,textarea,select,[contenteditable=true],dialog");
    const onLight = (e: PointerEvent) =>
      e.target instanceof Element &&
      !e.target.closest(
        ".study-launcher,.av-tools,.lens-try,.lens-bottom,.lens-signature,.showcase footer",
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
  }, [style]);
  return (
    <>
      <canvas
        data-trail={style}
        aria-hidden
        className="pointer-light"
        ref={ref}
      />
      <span aria-hidden ref={beacon} className="pointer-beacon" hidden />
    </>
  );
}
