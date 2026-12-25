"use client";
import { useEffect, useRef } from "react";
import { liquidPages } from "./liquid-pages";
import { useMotion } from "./motion";

export function Optics({ section = 0 }: { section?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fallback = useRef<HTMLVideoElement>(null);
  const { playing } = useMotion();
  useEffect(() => {
    const el = canvas.current!;
    if (!playing) return;
    // The interactive glass has its own pause control. System motion settings
    // still govern transitions, parallax and the rest of the reading interface.
    const video = fallback.current;
    let fallbackCleanup: (() => void) | undefined;
    // The poster still has its own light when video autoplay or WebGL is blocked.
    el.parentElement?.setAttribute("data-optics", "waiting");
    function showSheets() {
      if (el.parentElement?.dataset.optics === "waiting")
        el.parentElement.dataset.optics = "sheets";
    }
    function startFilm() {
      if (
        !video ||
        fallbackCleanup ||
        (navigator as Navigator & { connection?: { saveData?: boolean } })
          .connection?.saveData
      )
        return showSheets();
      const film = video;
      let onscreen = false;
      const resume = () => {
        if (document.hidden || !onscreen) film.pause();
        else void film.play().catch(showSheets);
      };
      const ready = () => {
        el.parentElement?.setAttribute("data-optics", "film");
        film.style.opacity = "1";
      };
      film.muted = true;
      film.addEventListener("error", showSheets);
      film.addEventListener("playing", ready);
      film.src = "/liquid-pages.mp4";
      const io = new IntersectionObserver(([entry]) => {
        onscreen = entry.isIntersecting;
        resume();
      });
      io.observe(film);
      document.addEventListener("visibilitychange", resume);
      fallbackCleanup = () => {
        io.disconnect();
        film.pause();
        film.style.opacity = "0";
        film.removeEventListener("playing", ready);
        film.removeEventListener("error", showSheets);
        document.removeEventListener("visibilitychange", resume);
      };
    }
    function setup() {
      const release = start();
      if (!release) startFilm();
      return release;
    }
    function start() {
      const gl = el.getContext("webgl", {
        alpha: false,
        antialias: false,
        depth: false,
        powerPreference: "low-power",
      });
      if (!gl) return;
      const program = gl.createProgram();
      if (!program) return;
      for (const [kind, source] of [
        [
          gl.VERTEX_SHADER,
          "attribute vec2 v;void main(){gl_Position=vec4(v,0.,1.);}",
        ],
        [gl.FRAGMENT_SHADER, liquidPages],
      ] as const) {
        const s = gl.createShader(kind);
        if (!s) {
          gl.deleteProgram(program);
          return;
        }
        gl.shaderSource(s, source);
        gl.compileShader(s);
        gl.attachShader(program, s);
        gl.deleteShader(s);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program);
        return;
      }
      gl.useProgram(program);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW,
      );
      const attr = gl.getAttribLocation(program, "v");
      gl.enableVertexAttribArray(attr);
      gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
      const loc = (name: string) => gl.getUniformLocation(program, name);
      const size = loc("size"),
        time = loc("time"),
        cursor = loc("cursor"),
        progress = loc("scroll");
      const tap = loc("touch");
      let x = 0,
        y = 0,
        sx = 0,
        sy = 0,
        last = 0,
        t = 0,
        id = 0,
        visible = false;
      gl.uniform1f(loc("section"), section);
      const night = loc("night");
      const setLighting = () =>
        gl.uniform1f(
          night,
          document.documentElement.classList.contains("day") ? 0 : 1,
        );
      setLighting();
      const theme = new MutationObserver(setLighting);
      theme.observe(document.documentElement, { attributeFilter: ["class"] });
      // Protect input latency on software renderers and low-power GPUs. Lower
      // only the decorative surface resolution, never the text or pointer.
      let density = 1;
      let slowFrames = 0;
      const resize = () => {
        const w = el.clientWidth,
          h = el.clientHeight;
        if (!w || !h) return;
        const scale = Math.min(
          devicePixelRatio,
          1.65,
          Math.sqrt((section ? 1500000 : 1230000) / (w * h)),
        );
        // Keep the glass rim legible when a desktop GPU switches to a phone-sized viewport.
        const floor = section ? Math.min(1, 380 / w) : Math.min(0.75, 460 / w);
        const ratio = Math.min(scale, Math.max(floor, scale * density));
        const width = Math.max(1, Math.round(w * ratio));
        const height = Math.max(1, Math.round(h * ratio));
        if (el.width === width && el.height === height && last) return;
        el.width = width;
        el.height = height;
        gl.viewport(0, 0, el.width, el.height);
        gl.uniform2f(size, el.width, el.height);
      };
      const press = (event: PointerEvent) => {
        if (!tap || !visible || event.button !== 0) return;
        const rect = el.getBoundingClientRect();
        const px = (event.clientX - rect.left) / rect.width,
          py = (event.clientY - rect.top) / rect.height;
        if (px >= 0 && px <= 1 && py >= 0 && py <= 1)
          gl.uniform3f(tap, px, py, Math.max(0.01, t));
      };
      const interval =
        section || matchMedia("(pointer:coarse)").matches ? 32 : 16;
      const paint = (now: number) => {
        if (now - last >= interval) {
          if (last && now - last > Math.max(70, interval * 1.6)) {
            if (++slowFrames >= 4 && density > 0.4) {
              density = Math.max(0.4, density * 0.7);
              slowFrames = 0;
              resize();
            }
          } else slowFrames = 0;
          t += Math.min(120, now - last) / 1000;
          last = now;
          sx += (x - sx) * 0.072;
          sy += (y - sy) * 0.072;
          gl.uniform2f(cursor, sx, sy);
          gl.uniform1f(time, t);
          gl.uniform1f(progress, Math.min(1, window.scrollY / innerHeight));
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          if (el.style.opacity !== "1") {
            el.parentElement?.setAttribute("data-optics", "glass");
            el.style.opacity = "1";
          }
        }
        id = requestAnimationFrame(paint);
      };
      const resume = () => {
        cancelAnimationFrame(id);
        last = 0;
        if (visible && !document.hidden && !gl.isContextLost())
          id = requestAnimationFrame(paint);
        if (gl.isContextLost()) {
          el.style.opacity = "0";
          el.parentElement?.setAttribute("data-optics", "waiting");
          startFilm();
        }
      };
      const observe = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        resume();
      });
      const move = (e: PointerEvent) => {
        if (visible && e.pointerType === "mouse") {
          x = (e.clientX / innerWidth) * 2 - 1;
          y = (e.clientY / innerHeight) * 2 - 1;
        }
      };
      const ro = new ResizeObserver(resize);
      resize();
      ro.observe(el);
      observe.observe(el);
      document.addEventListener("visibilitychange", resume);
      window.addEventListener("pointermove", move);
      if (tap) window.addEventListener("pointerdown", press, { passive: true });
      el.addEventListener("webglcontextlost", resume);
      return () => {
        cancelAnimationFrame(id);
        el.style.opacity = "0";
        theme.disconnect();
        ro.disconnect();
        observe.disconnect();
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerdown", press);
        document.removeEventListener("visibilitychange", resume);
        el.removeEventListener("webglcontextlost", resume);
        gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
      };
    }
    // Paint the lightweight poster and enable input before compiling the shaders.
    let dispose: (() => void) | undefined;
    let idle: number | undefined;
    const stage = el.parentElement;
    const frame = requestAnimationFrame(() => {
      if (typeof window.requestIdleCallback === "function") {
        idle = window.requestIdleCallback(
          () => {
            dispose = setup();
          },
          { timeout: 180 },
        );
      } else dispose = setup();
    });
    return () => {
      cancelAnimationFrame(frame);
      if (idle !== undefined) window.cancelIdleCallback(idle);
      dispose?.();
      fallbackCleanup?.();
      stage?.removeAttribute("data-optics");
    };
  }, [playing, section]);
  return (
    <>
      <video
        aria-hidden="true"
        className="optic-film"
        muted
        loop
        playsInline
        preload="none"
        ref={fallback}
      />
      <canvas ref={canvas} aria-hidden className="optic-canvas" />
      <div className="optic-sheets" aria-hidden>
        <i />
        <i />
        <i />
      </div>
    </>
  );
}
