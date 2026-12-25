"use client";
import Link from "next/link";
import {
  ArrowUpRight,
  ArrowDown,
  FileText,
  Globe,
  Languages,
  Layers,
  ScanText,
  NotebookPen,
  Network,
  Quote,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { guide } from "@/lib/field-guide";
import { useState } from "react";
import { MotionButton } from "./motion";
import { Optics } from "./optics";

export function LakeArt() {
  return (
    <svg viewBox="0 0 500 180" aria-hidden="true" className="lake-art">
      <path fill="#a8e3ce" d="M0 0H500V180H0z" />
      <circle cx="339" cy="53" r="31" fill="#fbffe8" />
      <path
        fill="#66b79b"
        d="M0 93L106 38l40 18 65-42 75 54 23-12 62 26 60-45 69 46v56H0Z"
      />
      <path
        fill="#155545"
        d="M0 112L61 70l43 4 90-53 86 76 18-9 56 16 69-40 77 48v17H0Z"
      />
      <path
        fill="#e8fff4"
        d="M130 59l64-38 60 53-48-29 3 11-19-17-34 26 9-16Z"
      />
      <path fill="#42af94" d="M0 116H500V180H0z" />
      <path fill="#318677" d="M32 116l143 60 97-60 94 37 116-37Z" />
      <path
        fill="#07372e"
        d="M0 57L95 99 186 117 0 132ZM500 45L411 95 326 119 500 133Z"
      />
      {Array.from({ length: 46 }, (_, i) => (
        <path
          key={i}
          stroke="#eaffd7"
          opacity=".64"
          d={
            "M" +
            ((i * 67) % 436) +
            " " +
            (118 + ((i * 7) % 60)) +
            "h" +
            ((i * 29) % 68)
          }
        />
      ))}
      {Array.from({ length: 65 }, (_, i) => {
        const n = (i % 33) * 4;
        return (
          <path
            key={i}
            fill="#07372e"
            transform={
              "translate(" +
              (i > 32 ? 500 - n : n) +
              " " +
              (73 + n * 0.31) +
              ")"
            }
            d={"M-6 0L0 -" + (8 + ((i * 13) % 33)) + " 6 0Z"}
          />
        );
      })}
    </svg>
  );
}

const capabilities = [
  ["Ask a PDF", FileText, "#preview"],
  ["Source citations", Quote, "#preview"],
  ["Spaced review", Layers, "/chat?tool=revision"],
  ["Hinglish", Languages, "/chat"],
  ["Concept maps", Network, "/chat?tool=map"],
  ["Research papers", Globe, "/discover"],
  ["Scan to text", ScanText, "/chat"],
  ["Reading notes", NotebookPen, "/chat?tool=notes"],
] as const;

export function Flight({
  button,
  storage,
  page,
  select,
}: {
  button: React.ReactNode;
  storage: string;
  page: number;
  select: (page: number) => void;
}) {
  const [open, setOpen] = useState(true);
  const turn = (delta: number) =>
    select((page + delta + guide.length) % guide.length);
  return (
    <>
      <link
        rel="preload"
        as="image"
        href="/pages-tall-dusk.webp"
        media="(max-width: 680px)"
        fetchPriority="high"
      />
      <link
        rel="preload"
        as="image"
        href="/pages-dusk.webp"
        media="(width > 680px)"
        fetchPriority="high"
      />
      <section className="lens-hero" aria-labelledby="lens-title">
        <div className="liquid-stage" aria-hidden="true">
          <Optics />
        </div>
        <div className="lens-intro">
          <div className="headline">
            <small>Multilingual research studio</small>
            <h1 id="lens-title">
              <span>Read deeper.</span>
              <span>Think clearer.</span>
            </h1>
          </div>
          <div className="intro-actions">
            <p>
              Ask your PDF a question in your language. Follow each citation
              back to the page, then turn it into notes or flashcards.
            </p>
            <div className="pdf-actions">
              {button}
              <a href="#preview">
                Explore demo <ArrowDown size={15} />
              </a>
            </div>
            <small>PDF up to 25 MB · {storage}</small>
          </div>
        </div>
        {open && (
          <aside className="lens-try field-card" aria-label="Sample document">
            <header>
              <span className="field-thumbnail">
                <LakeArt />
              </span>
              <span>
                Alpine Lakes<small>Sample PDF</small>
              </span>
              <button
                aria-label="Dismiss sample"
                onClick={() => setOpen(false)}
              >
                <X size={16} />
              </button>
            </header>
            <a
              className="field-question"
              href="#preview"
              onClick={() => select(page)}
              aria-live="polite"
            >
              <span key={page}>{guide[page].question}</span>
              <ArrowUpRight size={18} />
            </a>
            <div className="field-pages">
              <span>
                Page {page + 1} / {guide.length}
              </span>
              <i aria-hidden>
                <b style={{ translate: page * 100 + "% 0" }} />
              </i>
              <button
                aria-label="Previous featured question"
                onClick={() => turn(-1)}
              >
                <ChevronLeft size={17} />
              </button>
              <button
                aria-label="Next featured question"
                onClick={() => turn(1)}
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </aside>
        )}
        <div className="lens-bottom">
          <Link className="hero-credit" href="/chat">
            Open Studio <ArrowUpRight size={15} />
          </Link>
          <a href="#preview">
            <ArrowDown size={14} /> Scroll to explore
          </a>
          <MotionButton />
        </div>
      </section>
      <div className="lens-ribbon">
        <div>
          {[0, 1].map((k) => (
            <div key={k} aria-hidden={!!k}>
              {capabilities.map(([label, Icon, link]) => (
                <Link key={label} href={link} tabIndex={k ? -1 : 0}>
                  <Icon strokeWidth={1.65} />
                  {label}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
