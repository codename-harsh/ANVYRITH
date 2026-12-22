"use client";
import { useEffect, useRef, useState } from "react";
import { Menu, X, ArrowUpRight, Instagram, Linkedin } from "lucide-react";
import { PointerLight, type TrailStyle } from "./pointer-light";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  MousePointer2,
  Check,
  ChevronDown,
  HardDrive,
  Cloud,
  ChartNoAxesCombined,
} from "lucide-react";
import { Toaster } from "sonner";
import { ThemeToggle } from "./theme-toggle";
import { useWorkspace } from "./auth-gate";

import { MotionProvider, MotionButton, useMotion } from "./motion";

function Mark() {
  return (
    <svg
      width="35"
      height="35"
      viewBox="0 0 48 48"
      fill="currentColor"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="av-fold" x1="0" y1="0" x2=".6" y2="1">
          <stop stopColor="var(--fold-shadow)" />
          <stop offset="1" stopColor="var(--fold-light)" />
        </linearGradient>
      </defs>
      <path fill="url(#av-fold)" d="M19 4H29L47 40 34 34 24 14Z" />
      <path d="M1 40 19 4H29L14 34Z" />
      <g className="mark-book">
        <path d="M15 38 18 32 24 35V43Z" />
        <path fill="var(--fold-light)" d="M24 35 30 32 33 38 24 43Z" />
      </g>
    </svg>
  );
}
export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <MotionProvider>
      <Content>{children}</Content>
    </MotionProvider>
  );
}
type TrailChoice = TrailStyle | "off";
const styles = {
  fine: "Fine",
  dots: "Dots",
  twin: "Twin",
  off: "Off",
} as const;
function TrailMenu({
  value,
  onChange,
}: {
  value: TrailChoice;
  onChange: (v: TrailChoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  return (
    <div
      className="trail-wrap"
      ref={root}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <button
        ref={trigger}
        className="trail-toggle"
        aria-label="Cursor trail"
        aria-expanded={open}
        data-enabled={value !== "off"}
        title={"Cursor trail · " + styles[value]}
        onClick={() => setOpen(!open)}
      >
        <MousePointer2 size={14} />
        <span>Trail</span>
        <ChevronDown size={12} />
      </button>
      {open && (
        <div className="trail-options" role="group" aria-label="Trail style">
          {(Object.keys(styles) as TrailChoice[]).map((key) => (
            <button
              key={key}
              aria-pressed={key === value}
              onClick={() => {
                onChange(key);
                close();
              }}
            >
              <svg
                width="34"
                height="18"
                viewBox="0 0 34 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                aria-hidden
              >
                {key === "off" ? (
                  <path d="M12 4l10 10m0-10L12 14" />
                ) : (
                  <>
                    <path
                      d="M2 13 Q10 -1 18 8 T32 4"
                      strokeDasharray={key === "dots" ? "0.6 4" : undefined}
                    />
                    {key === "twin" && <path d="M2 13 Q10 5 18 12 T32 4" />}
                  </>
                )}
              </svg>
              {styles[key]}
              {key === value && <Check size={14} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function Content({ children }: { children: React.ReactNode }) {
  const { playing, gentle } = useMotion();
  const [trail, setTrail] = useState<TrailChoice>("fine");
  const [trailOnly, setTrailOnly] = useState(false);
  const active = playing || trailOnly ? trail : "off";
  useEffect(() => {
    setTrailOnly(false);
  }, [playing]);
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      // Clear the reload guard only after a successful page has hydrated.
      if (window.history.state?.avReconnecting) {
        const state = { ...window.history.state };
        delete state.avReconnecting;
        window.history.replaceState(state, "");
      }
      void navigator.serviceWorker
        .register("/reconnect.js", { updateViaCache: "none" })
        .catch(() => {});
    }
    try {
      const saved = localStorage.getItem("anvyrith-trail");
      if (saved === "off" || saved === "twin" || saved === "dots")
        setTrail(saved);
    } catch {}
  }, []);
  function changeTrail(next: TrailChoice) {
    if (!playing) setTrailOnly(next !== "off");
    setTrail(next);
    try {
      localStorage.setItem("anvyrith-trail", next);
    } catch {}
  }
  const path = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const { profile, ai, settings, busy, error, refresh } = useWorkspace();
  const links = [
    ["/chat", "Studio"],
    ["/docs", "Library"],
    ["/discover", "Discover"],
    ["/history", "History"],
  ] as const;
  return (
    <div
      className={path === "/" ? "scene showcase" : "scene workspace"}
      data-motion={playing && !gentle ? "on" : "off"}
    >
      <div className="landscape" aria-hidden />
      <div className="stars" aria-hidden />
      {active !== "off" && (
        <PointerLight style={active} key={"trail:" + path} />
      )}
      <header className="mast">
        <Link href="/" className="logo" aria-label="ANVYRITH home">
          <Mark />
          <span>ANVYRITH</span>
        </Link>
        {path === "/" ? (
          <nav aria-label="Research">
            <a href="#preview">Try it</a>
            <a href="#tools">Features</a>
            <Link href="/discover">Discover</Link>
            <Link href="/docs">Library</Link>
            <Link href="/chat">Studio</Link>
          </nav>
        ) : (
          <nav className="workspace-nav" aria-label="Workspace">
            {links.map(([url, label]) => (
              <Link
                key={url}
                href={url}
                aria-current={
                  path === url ||
                  (url === "/chat" && ["/chat", "/upload"].includes(path))
                    ? "page"
                    : undefined
                }
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
        <div className="flex items-center gap-2 justify-end">
          <TrailMenu key={path} value={active} onChange={changeTrail} />
          <button className="chip glass" onClick={settings} disabled={busy}>
            {ai || profile.id ? <Cloud size={16} /> : <HardDrive size={16} />}
            {profile.connected
              ? "AI Connected"
              : profile.id
                ? "Connect AI"
                : profile.enabled
                  ? "Sign in"
                  : ai
                    ? "Shared index"
                    : "Personal"}
            <ChevronDown size={14} />
          </button>
          {path === "/" ? (
            <>
              <button
                className="menu-trigger"
                onClick={() => menu.current?.showModal()}
                aria-haspopup="dialog"
              >
                <Menu size={15} />
                Menu
              </button>
              <dialog
                ref={menu}
                className="menu-av"
                aria-label="Main menu"
                onClick={(e) => {
                  if (e.target === menu.current) menu.current.close();
                }}
              >
                <div>
                  <div className="menu-top">
                    <span className="flex items-center gap-2">
                      <ThemeToggle />
                      Site theme
                    </span>
                    <button
                      onClick={() => menu.current?.close()}
                      aria-label="Close menu"
                    >
                      <X size={24} />
                    </button>
                  </div>
                  <nav
                    aria-label="All pages"
                    onClick={(e) => {
                      if ((e.target as Element).closest("a"))
                        menu.current?.close();
                    }}
                  >
                    {links.map(([url, label]) => (
                      <Link key={url} href={url}>
                        {label}
                        <ArrowUpRight />
                      </Link>
                    ))}
                    <a href="#preview">
                      Explore Demo
                      <ArrowUpRight />
                    </a>
                    <a href="#tools">
                      Features
                      <ArrowUpRight />
                    </a>
                  </nav>
                </div>
              </dialog>
            </>
          ) : (
            <>
              <MotionButton />
              <ThemeToggle />
            </>
          )}
        </div>
      </header>
      {error && (
        <div
          className="warning glass mx-auto my-2 p-3 text-center"
          role="alert"
        >
          {error} <button onClick={settings}>Settings</button> ·{" "}
          <button onClick={() => void refresh()}>Retry</button>
        </div>
      )}
      <main key={path}>{children}</main>
      <footer id="creator" tabIndex={-1}>
        <div className="byline">
          <p>
            Built by <strong>Harsh</strong>
          </p>
          <a
            href="https://www.instagram.com/codenameharsh/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Harsh on Instagram, @codenameharsh"
          >
            <Instagram size={17} aria-hidden /> @codenameharsh
          </a>
          <a
            href="https://www.linkedin.com/in/codenameharsh07/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Harsh on LinkedIn, codenameharsh07"
          >
            <Linkedin size={17} aria-hidden /> codenameharsh07
          </a>
        </div>
        <Link href="/privacy">Privacy policy</Link>
        {ai && (
          <Link href="/eval">
            <ChartNoAxesCombined size={14} /> Evaluation
          </Link>
        )}
      </footer>
      <Toaster theme="dark" position="bottom-center" richColors />
    </div>
  );
}
