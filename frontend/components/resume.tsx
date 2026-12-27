"use client";
import { useState, useEffect } from "react";
import { useWorkspace } from "./auth-gate";
import { get } from "@/lib/store";
import { localLogs } from "@/lib/library";
import { dueCards, type Schedule } from "@/lib/review";
import { BookOpen, ArrowUpRight } from "lucide-react";

export function Resume() {
  const { docs, profile, ai } = useWorkspace();
  const [last, setLast] = useState<{
    id: string;
    page: number;
    entry?: string;
    question?: string;
    due?: number;
  }>();
  useEffect(() => {
    let live = true;
    setLast(undefined);
    if (ai || !docs.length) return;
    async function load() {
      const owner = profile.id || "guest";
      const logs = await localLogs();
      const recent = localStorage.getItem("av-recent:" + owner);
      const available = docs.filter(
        (d) => d.status === "complete" && d.n_chunks,
      );
      const id =
        available.find((d) => d.id === recent)?.id ||
        logs.find((l) => available.some((d) => d.id === l.doc_id))?.doc_id;
      if (!id) return;
      const entry = logs.find((l) => l.doc_id === id);
      const page =
        Number(localStorage.getItem("av-position:" + owner + ":" + id)) || 1;
      const book = await get<{
        schedule?: Schedule;
        deck?: string[];
        missed?: string[];
      }>("anvyrith:" + id);
      const due = book?.deck
        ? dueCards(
            [...new Set([...book.deck, ...(book.missed || [])])],
            book.schedule || {},
            Date.now(),
          ).length
        : undefined;
      if (live)
        setLast({ id, page, entry: entry?.id, question: entry?.question, due });
    }
    void load().catch(() => {});
    return () => {
      live = false;
    };
  }, [docs, ai, profile.id]);
  const doc = docs.find((d) => d.id === last?.id);
  if (!last || !doc || ai) return null;
  return (
    <section className="return-row" aria-label="Continue reading">
      <BookOpen size={21} />
      <div>
        <small>
          Continue reading · Page {last.page}
          {last.due !== undefined && " · " + last.due + " cards due"}
        </small>
        <strong>{doc.filename}</strong>
        {last.question && <p dir="auto">{last.question}</p>}
      </div>
      <a
        className="return-studio"
        href={
          "/chat?doc=" +
          encodeURIComponent(doc.id) +
          (last.entry ? "&entry=" + encodeURIComponent(last.entry) : "")
        }
      >
        Studio
      </a>
      <a className="chip" href={"/read?doc=" + encodeURIComponent(doc.id)}>
        Read <ArrowUpRight size={15} />
      </a>
    </section>
  );
}
