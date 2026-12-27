"use client";
import { useEffect, useRef, useState } from "react";
import { Menu, X, ArrowUpRight, Instagram, Linkedin } from "lucide-react";
import { PointerLight, trailNames, type TrailStyle } from "./pointer-light";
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

import { ShatterProvider } from "./shatter";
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
      <ShatterProvider>
        <Content>{children}</Content>
      </ShatterProvider>
    </MotionProvider>
  );
}
type TrailChoice = TrailStyle | "off";
const styles = { ...trailNames, off: "Off" } as const;
const trailKey = "anvyrith-trail-v3";
const defaultStyle: TrailStyle = "comet";

function TrailSwatch({ style }: { style: TrailChoice }) {
  if (style === "off") return <path d="M12 4l10 10m0-10L12 14" />;
  if (style === "prism")
    return (
      <g strokeWidth="2">
        <path stroke="#b797ff" d="M2 13 Q7 5 12 5" />
        <path stroke="#84cffa" d="M12 5 Q15 5 19 9" />
        <path stroke="#73ffdc" d="M19 9 Q26 16 32 4" />
      </g>
    );
  if (style === "stardust")
    return (
      <g fill="#ffe1a8" stroke="none">
        <path d="M8 4l1 4 4 1-4 1-1 4-1-4-4-1 4-1zm16-3 1.5 5.5L31 8l-5.5 1.5L24 15l-1.5-5.5L17 8l5.5-1.5z" />
        <circle cx="15" cy="14" r="1.2" />
      </g>
    );
  if (style === "echo")
    return (
      <g stroke="#94e7ff">
        <circle cx="8" cy="10" r="5" opacity=".52" />
        <circle cx="19" cy="8" r="3.5" />
        <circle cx="28" cy="6" r="2" />
      </g>
    );
  if (style === "comet")
    return (
      <g fill="#81fbe0" stroke="none">
        <path d="M1 14Q16 12 29 3L30 6Q18 12 1 14" />
        <circle cx="29" cy="5" r="2.6" />
      </g>
    );
  return (
    <>
      <path
        d="M2 13 Q10 -1 18 8 T32 4"
        strokeDasharray={style === "dots" ? "0.6 4" : undefined}
      />
      {style === "twin" && <path d="M2 13 Q10 5 18 12 T32 4" />}
    </>
  );
}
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
        if (!open || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key))
          return;
        e.preventDefault();
        const buttons = Array.from(
          e.currentTarget.querySelectorAll<HTMLButtonElement>(
            ".trail-options button",
          ),
        );
        const index = buttons.indexOf(
          document.activeElement as HTMLButtonElement,
        );
        const last = buttons.length - 1;
        const next =
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : e.key === "ArrowDown"
                ? (index + 1) % buttons.length
                : index <= 0
                  ? last
                  : index - 1;
        buttons[next]?.focus();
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
                <TrailSwatch style={key} />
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
  const [trail, setTrail] = useState<TrailChoice>(defaultStyle);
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
      const saved = localStorage.getItem(trailKey);
      if (saved && Object.hasOwn(styles, saved)) {
        setTrail(saved as TrailChoice);
      } else {
        // Preserve a chosen style, but retire the old system-dependent Off state.
        const prior =
          localStorage.getItem("anvyrith-trail-v2") ??
          localStorage.getItem("anvyrith-trail");
        if (prior && Object.hasOwn(trailNames, prior))
          setTrail(prior as TrailStyle);
      }
    } catch {}
  }, []);
  function changeTrail(next: TrailChoice) {
    setTrail(next);
    try {
      localStorage.setItem(trailKey, next);
    } catch {}
  }
  const path = usePathname();
  useEffect(() => {
    function focusSearch(e: KeyboardEvent) {
      if (
        e.key !== "/" ||
        e.defaultPrevented ||
        e.isComposing ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        document.querySelector("dialog[open]")
      )
        return;
      if (
        e.target instanceof Element &&
        e.target.closest("textarea,input,select,[contenteditable]")
      )
        return;
      const field = document.querySelector<
        HTMLInputElement | HTMLTextAreaElement
      >(".workspace-index .index-filter input, .desk .composer textarea");
      if (field && !field.disabled) {
        e.preventDefault();
        field.focus();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const menu = useRef<HTMLDialogElement>(null);
  const { profile, ai, settings, busy, error, refresh } = useWorkspace();
  const links = [
    ["/chat", "Studio"],
    ["/docs", "Library"],
    ["/discover", "Discover"],
    ["/history", "History"],
  ] as const;
  // Reading gets the whole screen: no header, footer, trail or motion.
  if (path === "/read")
    return (
      <div className="scene" data-motion="off">
        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
        <Toaster position="bottom-center" richColors />
      </div>
    );
  return (
    <div
      className={path === "/" ? "scene showcase" : "scene workspace"}
      data-motion={playing && !gentle ? "on" : "off"}
    >
      <div className="landscape" aria-hidden />
      <div className="stars" aria-hidden />
      {path !== "/" && trail !== "off" && (
        <PointerLight style={trail} key={"trail:" + path} />
      )}
      <a className="skip-work" href="#main-content">
        Skip to content
      </a>
      <header className="mast">
        <Link href="/" className="logo" aria-label="ANVYRITH home">
          <Mark />
          <span>ANVYRITH</span>
        </Link>
        {path === "/" ? (
          <nav aria-label="Research">
            <a href="#preview">Try it</a>
            <a href="#tools">Features</a>
            <Link href="/docs">Library</Link>
            <Link href="/chat">
              Studio <ArrowUpRight size={14} />
            </Link>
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
          {path !== "/" && (
            <TrailMenu key={path} value={trail} onChange={changeTrail} />
          )}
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
                    <span>ANVYRITH</span>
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
      <main id="main-content" tabIndex={-1} key={path}>
        {children}
      </main>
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
