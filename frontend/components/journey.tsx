"use client";
import { useEffect, type RefObject } from "react";
import { useMotion } from "./motion";
import { LakeArt } from "./flight";
import { guide } from "@/lib/field-guide";
export function PassageFlight({ page }: { page: number }) {
  return (
    <div className="flying-page" aria-hidden="true">
      <i />
      <i />
      <div>
        <small>Alpine Lakes　/　Field guide 0{page + 1}</small>
        <LakeArt />
        <h3>{guide[page].title}</h3>
        <p>{guide[page].text}</p>
      </div>
    </div>
  );
}
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const ease = (t: number) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
export function useJourney(ref: RefObject<HTMLDivElement | null>) {
  const { playing, gentle } = useMotion();
  useEffect(() => {
    const root = ref.current;
    if (!root || !playing || gentle) return;
    const hero = root.querySelector<HTMLElement>(".lens-hero")!;
    const artwork = hero.querySelector<HTMLElement>(".liquid-stage")!;
    const tools = root.querySelector<HTMLElement>(".av-tools")!;
    const fly = root.querySelector<HTMLElement>(".flying-page")!;
    const demo = root.querySelector<HTMLElement>("#preview")!;
    const lab = demo.querySelector<HTMLElement>(".lab-layout")!;
    const reader = demo.querySelector<HTMLElement>(".lab-reader")!;
    const tour = root.querySelector<HTMLElement>(".tour-track")!;
    const media = matchMedia(
      "(min-width: 960px) and (min-height: 600px) and (pointer:fine)",
    );
    let frame = 0,
      skip = !!location.hash,
      used = false,
      last = -1;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS(line.namespaceURI, "path");
    line.setAttribute("aria-hidden", "true");
    line.classList.add("source-thread");
    line.appendChild(path);
    lab.appendChild(line);
    function draw() {
      frame = 0;
      if (document.hidden) return;
      const y = window.scrollY;
      const start = root!.querySelector<HTMLElement>(".lens-try");
      const paper = reader.querySelector<HTMLElement>("article");
      const btn = demo.querySelector<HTMLElement>(
        ".source-actions button:last-child",
      );
      const mark = reader.querySelector("mark");
      const end = paper?.getBoundingClientRect();
      const from = start?.getBoundingClientRect();
      const bounds = tour.getBoundingClientRect();
      const box = lab.getBoundingClientRect();
      const fold = ease(y / Math.max(1, hero.offsetHeight));
      const rise = ease(
        (innerHeight - tools.getBoundingClientRect().top) /
          Math.max(1, innerHeight * 0.74),
      );
      const a = btn?.getBoundingClientRect(),
        b = mark?.getClientRects()[1] ?? mark?.getClientRects()[0];
      if (y < 2 && !used && !location.hash) skip = false;
      const wide = media.matches;
      const t = end
        ? clamp(y / Math.max(1, end.top + y - innerHeight * 0.24))
        : 0;
      const active =
        wide && !skip && !used && from && end && t > 0.015 && t < 1;
      artwork.style.setProperty("--dive", String(fold));
      tools.style.setProperty("--rise", String(rise));
      demo.style.setProperty("--recede", String(wide && !used ? rise : 0));
      fly.style.visibility = active ? "visible" : "hidden";
      if (active) {
        const lift = ease(t / 0.35),
          unfold = ease((t - 0.24) / 0.56),
          align = ease((t - 0.35) / 0.45);
        const scale = (from.width / end.width) * 0.72;
        const x =
          from.left +
          from.width * 0.5 +
          (end.left + end.width * 0.5 - from.left - from.width * 0.5) * unfold -
          Math.sin(clamp(t / 0.8) * Math.PI) * innerWidth * 0.038;
        const top =
          from.top +
          from.height * 0.5 +
          (end.top + end.height * 0.5 - from.top - from.height * 0.5) *
            ease(t / 0.815);
        fly.style.width = end.width + "px";
        fly.style.height = end.height + "px";
        fly.style.transform =
          "translate3d(" +
          (x - end.width / 2) +
          "px," +
          (top - end.height / 2) +
          "px,0) perspective(1150px) rotateX(" +
          -38 * (1 - unfold) +
          "deg) rotateY(" +
          -22 * (1 - align) +
          "deg) rotateZ(" +
          5 * lift * (1 - align) +
          "deg) scale(" +
          (scale + (1 - scale) * unfold) +
          ")";
        fly.style.opacity = String(
          ease((t - 0.035) / 0.18) * (1 - ease((t - 0.8) / 0.195)),
        );
        fly.style.setProperty("--fan", String(Math.sin(unfold * Math.PI)));
      }
      if (start) start.style.opacity = active ? String(1 - ease(t / 0.26)) : "";
      if (paper)
        paper.style.opacity = active ? String(ease((t - 0.79) / 0.19)) : "";
      if (box.top < innerHeight + 250) reader.classList.add("arrive");
      if (t > 0.86 || (!wide && box.top < innerHeight * 0.4))
        lab.classList.add("resolved");
      const connect =
        wide &&
        a &&
        b &&
        t > 0.85 &&
        box.bottom > 0 &&
        !demo.querySelector(".quiz-body");
      line.style.opacity = connect ? String(ease((t - 0.75) / 0.22)) : "0";
      if (connect) {
        // Coordinates are measured on the transformed demo as it recedes.
        line.setAttribute("viewBox", "0 0 " + box.width + " " + box.height);
        const x = a.right - box.left + 8,
          y = a.top + a.height / 2 - box.top,
          X = b.left - box.left - 3,
          Y = b.top + b.height / 2 - box.top;
        const gutter = box.width * 0.5;
        // Route around the text rather than drawing across the article.
        const edge = end!.left - box.left + 9;
        path.setAttribute(
          "d",
          "M" +
            x +
            " " +
            y +
            " C" +
            gutter +
            " " +
            y +
            " " +
            gutter +
            " " +
            Y +
            " " +
            edge +
            " " +
            Y +
            " H" +
            Math.min(edge + 14, X),
        );
      }
      const phase = wide
        ? Math.floor(
            3 *
              clamp(
                (innerHeight * 0.22 - bounds.top) /
                  Math.max(1, bounds.height - innerHeight * 0.48),
              ),
          )
        : 0;
      const beat =
        bounds.bottom < 0 || bounds.top > innerHeight ? -1 : Math.min(2, phase);
      if (beat !== last) {
        last = beat;
        tour.dispatchEvent(new CustomEvent("step", { detail: beat }));
      }
    }
    const request = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    function stop(e: Event) {
      if (!(e.target instanceof Element)) return;
      if (e.target.closest("#preview")) used = true;
      if (used || e.target.closest("a,button,input")) {
        skip = true;
        request();
      }
    }
    const ro = new ResizeObserver(request);
    [root, lab, reader, tour].forEach((el) => ro.observe(el));
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          reader.classList.add("arrive");
          io.disconnect();
        }
      },
      { rootMargin: "260px" },
    );
    io.observe(reader);
    const update = new MutationObserver(request);
    update.observe(reader, { childList: true, subtree: true });
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);
    document.addEventListener("visibilitychange", request);
    root.addEventListener("pointerdown", stop);
    root.addEventListener("focusin", stop);
    root.addEventListener("click", stop);
    request();
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      ro.disconnect();
      update.disconnect();
      line.remove();
      artwork.style.removeProperty("--dive");
      tools.style.removeProperty("--rise");
      demo.style.removeProperty("--recede");
      fly.style.visibility = "hidden";
      for (const el of root.querySelectorAll<HTMLElement>(
        ".lens-try,.lab-reader article",
      ))
        el.style.removeProperty("opacity");
      root.removeEventListener("pointerdown", stop);
      root.removeEventListener("focusin", stop);
      root.removeEventListener("click", stop);
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", request);
      document.removeEventListener("visibilitychange", request);
    };
  }, [ref, playing, gentle]);
}
