"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  localLogs,
  logEntry,
  type Entry,
  type LocalPaper,
} from "@/lib/library";
import { askAI, askDevice, type Request } from "@/lib/ask";
import { refersBack } from "@/lib/research";

const modeKey = "anvyrith-mode"; // Shared with the Studio.

// One question at a time about one document, answered by AI or on the device.
export function useAsk(paper: LocalPaper, owner: string, cloud: boolean) {
  const all = useMemo(
    () =>
      paper.passages.map((p) => ({
        ...p,
        doc_id: paper.id,
        filename: paper.filename,
      })),
    [paper],
  );
  const [ai, setAI] = useState(false);
  const [turns, setTurns] = useState<Entry[]>([]);
  const [asking, setAsking] = useState<Request>();
  const [unsent, setUnsent] = useState<Request>(); // Waiting for consent.
  const [failed, setFailed] = useState<{ request: Request; why: string }>();
  const [preview, setPreview] = useState("");
  const conversation = useRef("");
  const stop = useRef<AbortController>(null);
  const consent = "av-consent:" + owner;

  useEffect(() => {
    conversation.current = crypto.randomUUID();
    setAI(cloud && localStorage.getItem(modeKey) !== "local");
    let live = true;
    localLogs()
      .then((rows) => {
        if (live)
          setTurns((now) => [
            ...rows
              .filter((e) => e.doc_id === paper.id && !e.webQuery)
              .slice(0, 6)
              .reverse(),
            ...now,
          ]);
      })
      .catch(() => {});
    return () => {
      live = false;
      stop.current?.abort();
    };
  }, [paper.id, cloud]);

  function switchAI(on: boolean) {
    setAI(on);
    setFailed(undefined);
    localStorage.setItem(modeKey, on ? "ai" : "local");
  }

  async function run(request: Request, withAI = ai) {
    if (asking || !request.question.trim()) return;
    setFailed(undefined);
    if (withAI && !sessionStorage.getItem(consent)) {
      setUnsent(request);
      return;
    }
    setUnsent(undefined);
    setAsking(request);
    setPreview("");
    const control = (stop.current = new AbortController());
    try {
      const last = turns.at(-1);
      const reply = withAI
        ? await askAI(all, request, {
            owner,
            model:
              owner === "guest" ? "" : sessionStorage.getItem("av-model") || "",
            previous:
              last?.conversation === conversation.current &&
              !request.pins.length &&
              refersBack(request.question)
                ? last
                : undefined,
            preview: setPreview,
            signal: control.signal,
          })
        : askDevice(all, request);
      const picked = request.pins[0]?.text_snippet;
      const entry: Entry = {
        ...reply,
        id: crypto.randomUUID(),
        doc_id: paper.id,
        conversation: conversation.current,
        question:
          request.question +
          (picked
            ? " · “" +
              picked.slice(0, 100) +
              (picked.length > 100 ? "…" : "") +
              "”"
            : ""),
        created_at: new Date().toISOString(),
      };
      setTurns((old) => [...old, entry]);
      logEntry(entry).catch(() => toast.error("Could not save this answer."));
    } catch (e) {
      if (control.signal.aborted) return;
      setFailed({
        request,
        why:
          (e as Error).name === "TimeoutError"
            ? "That took too long."
            : (e as Error).message,
      });
    } finally {
      setAsking(undefined);
      setPreview("");
    }
  }

  return {
    all,
    ai,
    switchAI,
    turns,
    asking,
    preview,
    failed,
    unsent,
    run: (request: Request) => void run(request),
    cancel: () => stop.current?.abort(),
    allow() {
      sessionStorage.setItem(consent, "yes");
      if (unsent) void run(unsent);
    },
    // Answers the held or failed question here, and stays on the device.
    stay() {
      const request = unsent || failed?.request;
      switchAI(false);
      setUnsent(undefined);
      if (request) void run(request, false);
    },
  };
}
export type Asking = ReturnType<typeof useAsk>;
