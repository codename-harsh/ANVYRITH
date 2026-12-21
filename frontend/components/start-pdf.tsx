"use client";
import { useRef, useState, useEffect } from "react";
import { useWorkspace } from "./auth-gate";
import { workspaceSignal } from "@/lib/store";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Upload } from "lucide-react";
export function useStartPDF() {
  const { ai, profile, busy, setBusy, loading, refresh } = useWorkspace();
  const router = useRouter();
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
      error("Workspace is loading. Try choosing your PDF again in a moment.");
      return;
    }
    const signal = workspaceSignal();
    running.current = true;
    setBusy(true);
    error("");
    status("Checking PDF…");
    try {
      const { ingest } = await import("@/lib/ingest");
      signal.throwIfAborted();
      const id = await ingest(file, ai, status, true);
      signal.throwIfAborted();
      await refresh();
      signal.throwIfAborted();
      if (mounted.current)
        router.push("/chat?doc=" + encodeURIComponent(id) + "&start=1");
    } catch (e) {
      error(
        e instanceof Error
          ? e.message
          : "Could not read that PDF. Try another file.",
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
        if (e.dataTransfer.files.length > 1) error("Choose one PDF at a time.");
        else void open(e.dataTransfer.files[0]);
      },
    },
    ui: (
      <>
        <input
          type="file"
          hidden
          aria-label="Choose PDF"
          accept=".pdf,application/pdf"
          ref={input}
          onChange={(e) => {
            void open(e.currentTarget.files?.[0]);
            e.currentTarget.value = "";
          }}
        />
        {over && (
          <div className="drop-surface">
            <Upload />
            Drop one PDF · {storage}
          </div>
        )}
        {(progress || problem) && (
          <div className="load-notice" role={problem ? "alert" : "status"}>
            {problem || progress}
            {problem && (
              <>
                <button onClick={choose}>Choose another PDF</button>
                <button onClick={() => error("")}>Dismiss</button>
              </>
            )}
          </div>
        )}
      </>
    ),
  };
}
