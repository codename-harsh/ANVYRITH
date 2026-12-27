"use client";
import { useRef, useState, useEffect } from "react";
import { useWorkspace } from "./auth-gate";
import { workspaceSignal } from "@/lib/store";
import { useShatter } from "./shatter";
import { ArrowUpRight, Upload } from "lucide-react";
export function useStartPDF(pdfOnly = true) {
  const { ai, profile, busy, setBusy, loading, refresh } = useWorkspace();
  const format = ai || pdfOnly ? "PDF" : "file";
  const shatter = useShatter();
  const input = useRef<HTMLInputElement>(null),
    running = useRef(false),
    mounted = useRef(true);
  const [progress, status] = useState(""),
    [problem, error] = useState(""),
    [over, drag] = useState(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function open(file?: File) {
    drag(false);
    if (!file || running.current || busy) return;
    if (loading) {
      error("Workspace is loading. Try choosing your file again in a moment.");
      return;
    }
    const signal = workspaceSignal();
    running.current = true;
    setBusy(true);
    error("");
    status("Checking " + format + "…");
    try {
      const { ingest } = await import("@/lib/ingest");
      signal.throwIfAborted();
      const id = await ingest(file, ai, status, pdfOnly || ai);
      signal.throwIfAborted();
      await refresh();
      signal.throwIfAborted();
      if (mounted.current)
        shatter(
          // Tables are for the Studio's statistics, and the shared index keeps
          // no file here to read.
          (ai || /\.csv$/i.test(file.name) ? "/chat" : "/read") +
            "?doc=" +
            encodeURIComponent(id),
        );
    } catch (e) {
      error(
        e instanceof Error
          ? e.message
          : "Could not read that file. Try another file.",
      );
    } finally {
      status("");
      setBusy(false);
      running.current = false;
    }
  }
  const choose = () => input.current?.click();
  const storage = ai
    ? "Shared index · Visible to its operator"
    : profile.id
      ? "Saved in your cloud workspace"
      : "Stored in this browser";
  const button = (
    <button
      type="button"
      className="lens-cta"
      disabled={busy || loading}
      onClick={choose}
    >
      <span>Upload PDF</span>
      <ArrowUpRight size={20} />
    </button>
  );
  return {
    button,
    choose,
    storage,
    drop: {
      onDragOver: (e: React.DragEvent) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          drag(true);
        }
      },
      onDragLeave: (e: React.DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          drag(false);
      },
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        drag(false);
        if (e.dataTransfer.files.length > 1)
          error("Choose one " + format + " at a time.");
        else void open(e.dataTransfer.files[0]);
      },
    },
    ui: (
      <>
        <input
          type="file"
          hidden
          aria-label={"Choose " + format}
          accept={
            ai || pdfOnly
              ? ".pdf,application/pdf"
              : ".pdf,.txt,.csv,.docx,.pptx"
          }
          ref={input}
          onChange={(e) => {
            void open(e.currentTarget.files?.[0]);
            e.currentTarget.value = "";
          }}
        />
        {over && (
          <div className="drop-surface">
            <Upload />
            Drop one {format} · {storage}
          </div>
        )}
        {(progress || problem) && (
          <div className="load-notice" role={problem ? "alert" : "status"}>
            {problem || progress}
            {problem && (
              <>
                <button onClick={choose}>Choose another {format}</button>
                <button onClick={() => error("")}>Dismiss</button>
              </>
            )}
          </div>
        )}
      </>
    ),
  };
}
