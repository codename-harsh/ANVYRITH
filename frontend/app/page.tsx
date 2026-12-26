"use client";
import { useEffect } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Film } from "@/components/pile/film";
import { SampleLab } from "@/components/sample-lab";
import { useStartPDF } from "@/components/start-pdf";
import "./sample.css";
import "./marker.css";

const tools = [
  ["Citations", "Jump from an answer to the highlighted passage.", "/chat"],
  [
    "Web research",
    "Search the web when the document leaves a question open.",
    "/chat",
  ],
  ["Languages", "Ask in Hindi about an English paper.", "/chat"],
  [
    "Concept maps",
    "Turn a chapter into a map of related ideas.",
    "/chat?tool=map",
  ],
  [
    "Notes",
    "Save a passage, add your comment, export it as Markdown.",
    "/chat?tool=notes",
  ],
  [
    "Scanned pages",
    "Read printed English and Hindi with OCR on your device.",
    "/upload",
  ],
  [
    "Spaced review",
    "Recall the answer, then get the card back when it is due.",
    "/chat?tool=revision",
  ],
  ["Read aloud", "Listen to a response in your browser’s voices.", "/chat"],
  [
    "PDF editor",
    "Highlight, draw, reorder pages and download a copy.",
    "/docs",
  ],
] as const;

const catalogues = [
  ["Crossref", "crossref", "Journal articles"],
  ["OpenAlex", "openalex", "Open research"],
  ["arXiv", "arxiv", "Preprints"],
] as const;

const opening = { page: 1 };

export default function Home() {
  const start = useStartPDF();
  useEffect(() => {
    // Old shared links opened documents on the home page.
    if (/\b(doc|entry)=/.test(location.search))
      location.replace("/chat" + location.search);
  }, []);
  return (
    <div className="landing" {...start.drop}>
      {start.ui}
      <Film button={start.button} storage={start.storage} />
      <SampleLab selection={opening} />
      <section className="mk-tools" id="tools" aria-labelledby="tools-title">
        <h2 id="tools-title">What you can do with a page.</h2>
        <ul>
          {tools.map(([name, text, href]) => (
            <li key={name}>
              <Link href={href}>
                <b>{name}</b>
                <span>{text}</span>
                <ArrowUpRight size={20} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="mk-find" id="catalogues" aria-labelledby="find-title">
        <div>
          <h2 id="find-title">No PDF yet?</h2>
          <p>
            Search a catalogue, save papers to your reading list and export
            references to Zotero.
          </p>
        </div>
        <ul>
          {catalogues.map(([name, id, kind]) => (
            <li key={id}>
              <Link href={"/discover?via=" + id}>
                <b>{name}</b> <span>{kind}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="mk-end">
        <h2>
          Start with <mark>one question.</mark>
        </h2>
        {start.button}
        <small>PDF up to 25 MB. {start.storage}.</small>
      </section>
    </div>
  );
}
