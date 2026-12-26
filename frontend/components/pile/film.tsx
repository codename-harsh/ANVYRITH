"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, Pause, Play } from "lucide-react";
import { useMotion } from "@/components/motion";
import type { Pile } from "./scene";
import { beatOpacity, counter } from "./timeline";

// Keep in step with the same query in marker.css.
const TALL = "(max-width: 760px), (max-aspect-ratio: 6/5)";
const questions = [
  ["en", "What is a thermocline?"],
  ["hi", "थर्मोक्लाइन क्या है?"],
  ["hi-Latn", "Thermocline kya hota hai?"],
] as const;

export function Film({
  button,
  storage,
}: {
  button: ReactNode;
  storage: string;
}) {
  const { playing, toggle } = useMotion();
  const [supported, setSupported] = useState(true);
  const moving = playing && supported;
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!moving) return;
    const section = root.current!;
    const surface = canvas.current!;
    const beats = [...section.querySelectorAll<HTMLElement>("[data-beat]")];
    const [number, unit] = section.querySelectorAll<HTMLElement>(
      ".mk-count b, .mk-count span",
    );
    const phone = matchMedia(TALL);
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let pile: Pile | undefined;
    let frame = 0,
      last = 0,
      shown = -1,
      visible = true,
      stopped = false;
    let quality = 1,
      slow = 0;

    const target = () => {
      const box = section.getBoundingClientRect();
      const travel = box.height - innerHeight;
      return Math.min(1, Math.max(0, -box.top / Math.max(1, travel)));
    };
    // Rewriting the same value still costs a style and layout pass, and most
    // frames change nothing here, so only write what changed.
    const wrote: unknown[] = [];
    const changed = (slot: number, value: unknown) =>
      wrote[slot] !== value && ((wrote[slot] = value), true);
    function text(p: number) {
      beats.forEach((el, i) => {
        const o = Math.round(beatOpacity(i, p) * 100) / 100;
        if (!changed(i, o)) return;
        el.style.opacity = String(o);
        el.style.transform = `translateY(${(1 - o) * 22}px)`;
        // Hidden beats must not catch clicks or keyboard focus.
        el.inert = o < 0.5;
        el.style.visibility = o ? "visible" : "hidden";
        // Paper fills the frame during the dive, so darken it behind the text.
        if (i === 2) section.style.setProperty("--shade", String(o));
      });
      const [n, label] = counter(p);
      if (changed(beats.length, n)) number.textContent = n;
      if (changed(beats.length + 1, label)) unit.textContent = label;
    }
    function tick(now: number) {
      frame = 0;
      if (stopped || !visible || document.hidden) return;
      const dt = Math.min(0.25, last ? (now - last) / 1000 : 0.016);
      // Consecutive frames only: a wake-up gap is not a slow frame.
      if (last && pile) {
        slow = now - last > 24 ? slow + 1 : Math.max(0, slow - 0.5);
        if (slow > 24 && quality > 0.5) {
          quality *= 0.78;
          slow = 0;
          pile.quality(quality);
        }
      }
      last = now;
      const goal = target();
      if (shown < 0) shown = goal;
      shown += (goal - shown) * (1 - Math.exp(-dt * 8));
      pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-dt * 5));
      pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-dt * 5));
      if (Math.abs(goal - shown) < 0.00004) shown = goal;
      text(shown);
      pile?.draw(shown, pointer);
      const settled =
        shown === goal &&
        Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) <
          0.002;
      if (settled) last = 0;
      else frame = requestAnimationFrame(tick);
    }
    // Draw only while something changes. An idle page costs no GPU time.
    const wake = () => {
      if (!frame && !stopped) frame = requestAnimationFrame(tick);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      pointer.tx = (e.clientX / innerWidth) * 2 - 1;
      pointer.ty = (e.clientY / innerHeight) * 2 - 1;
      wake();
    };
    const lost = (e: Event) => {
      e.preventDefault();
      setSupported(false);
    };
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      last = 0;
      if (visible) wake();
    });
    const size = new ResizeObserver(() => {
      pile?.resize(phone.matches);
      wake();
    });

    async function start() {
      try {
        const [{ createPile }] = await Promise.all([
          import("./scene"),
          document.fonts.load("400 92px Anton"),
          document.fonts.load('500 20px "Geist Variable"'),
        ]);
        if (stopped) return;
        pile = createPile(surface, phone.matches);
        pile.resize(phone.matches);
        shown = target();
        pile.draw(shown, pointer);
        surface.dataset.ready = "true";
        wake();
      } catch {
        // No WebGL: the same story is told with stills.
        if (!stopped) setSupported(false);
      }
    }
    text(target());
    void start();
    seen.observe(section);
    size.observe(surface);
    surface.addEventListener("webglcontextlost", lost);
    addEventListener("scroll", wake, { passive: true });
    addEventListener("pointermove", move, { passive: true });
    document.addEventListener("visibilitychange", wake);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      seen.disconnect();
      size.disconnect();
      surface.removeEventListener("webglcontextlost", lost);
      removeEventListener("scroll", wake);
      removeEventListener("pointermove", move);
      document.removeEventListener("visibilitychange", wake);
      delete surface.dataset.ready;
      for (const el of beats) {
        el.removeAttribute("style");
        el.inert = false;
      }
      pile?.dispose();
    };
  }, [moving]);

  const still = (n: number) =>
    !moving && (
      <picture>
        <source media={TALL} srcSet={`/pile-${n}-tall.webp`} />
        <img src={`/pile-${n}.webp`} alt="" loading="lazy" />
      </picture>
    );

  return (
    <section
      ref={root}
      className="mk-film"
      data-film={moving ? "scroll" : "still"}
      aria-label="How ANVYRITH works"
    >
      <div className="mk-stage">
        {moving && (
          // A new canvas each time: a disposed WebGL context cannot be reused.
          <canvas ref={canvas} key="film" aria-hidden />
        )}
        <div className="mk-beat mk-open" data-beat>
          {still(0)}
          <div>
            <h1>
              Ask your PDF.
              <br />
              See the <mark>exact&nbsp;line.</mark>
            </h1>
            <p>
              For students and researchers. Ask in English, Hindi or Hinglish
              and check the answer on the page it came from.
            </p>
            <div className="mk-actions">
              {button}
              <a href="#preview">
                Try a sample <ArrowDown size={17} />
              </a>
            </div>
            <small>PDF up to 25 MB. {storage}.</small>
          </div>
        </div>
        <div className="mk-beat" data-beat>
          {still(1)}
          <div>
            <h2>Ask it your way.</h2>
            <ul className="mk-ask">
              {questions.map(([lang, q]) => (
                <li key={lang} lang={lang}>
                  {q}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mk-beat" data-beat>
          {still(2)}
          <div>
            <h2>Skip the pages you don’t need.</h2>
            <p>ANVYRITH looks for the passages that match your question.</p>
          </div>
        </div>
        <div className="mk-beat" data-beat>
          {still(3)}
          <div>
            <h2>Here is the line.</h2>
            <p>
              Open the citation and read around it before you trust the answer.
            </p>
          </div>
        </div>
        <div className="mk-beat" data-beat>
          {still(4)}
          <div>
            <h2>Now make it stick.</h2>
            <p>Turn the passage into a note or a revision card.</p>
          </div>
        </div>
        <div className="mk-beat" data-beat>
          {still(5)}
          <div>
            <h2>Your PDF next.</h2>
            <div className="mk-actions">
              {button}
              <a href="#preview">
                Try a sample <ArrowDown size={17} />
              </a>
            </div>
          </div>
        </div>
        {moving && (
          <div className="mk-count" aria-hidden>
            <b>412</b>
            <span>pages in the pile</span>
          </div>
        )}
        {supported && (
          <button
            className="mk-motion"
            onClick={toggle}
            aria-pressed={!playing}
          >
            {playing ? <Pause size={15} /> : <Play size={15} />}
            {playing ? "Stop motion" : "Play motion"}
          </button>
        )}
      </div>
    </section>
  );
}
