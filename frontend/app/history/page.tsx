"use client";
import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import Link from "next/link";
import { FindInWorkspace, WorkspaceTitle } from "@/components/workspace-title";
import {
  ArrowUpRight,
  History as Clock,
  Plus,
  Quote,
  Eye,
  ArrowUpDown,
} from "lucide-react";
import { useWorkspace } from "@/components/auth-gate";
import { filterHistory } from "@/lib/history-filter";
import { api } from "@/lib/api";
import { localLogs, type Entry } from "@/lib/library";

export default function History() {
  const { ai, docs, loading, profile } = useWorkspace();
  const [filter, setFilter] = useState("");
  const [kind, choose] = useState("All");
  const [rows, setRows] = useState<Entry[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [fetching, setFetching] = useState(true);
  const [oldest, reverse] = useState(false);
  const [preview, show] = useState<Entry | null>(null);
  const [retry, reload] = useState(0);
  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    setRows([]);
    show(null);
    setFetching(true);
    setStatus(null);
    (ai ? api<Entry[]>("/query_logs?limit=100") : localLogs())
      .then((entries) => {
        if (cancelled) return;
        setRows(entries);
        setStatus(null);
      })
      .catch((e) => {
        if (!cancelled) setStatus(e.message || "Could not open history.");
      })
      .finally(() => {
        if (!cancelled) setFetching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ai, loading, profile.id, retry]);
  const recent = filterHistory(
    rows.filter(
      (r) =>
        kind === "All" ||
        (kind === "Cited"
          ? r.citations?.length
          : kind === "Study"
            ? r.study || r.artifact
            : r.webQuery),
    ),
    docs,
    filter,
  );
  if (oldest) recent.reverse();
  const date = (r: Entry) =>
    new Date(r.created_at).toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  return (
    <section className="workspace-index history-index">
      <WorkspaceTitle section="History">
        {ai
          ? "Recent answers from the shared workspace"
          : profile.id
            ? "Conversations in your cloud workspace"
            : "Conversations saved in this browser"}
      </WorkspaceTitle>
      <div className="index-controls">
        <FindInWorkspace
          value={filter}
          change={setFilter}
          placeholder="Search questions, answers or documents"
        />
        <Link className="primary" href="/chat">
          <Plus size={16} />
          New search
        </Link>
      </div>
      {!!rows.length && (
        <div
          className="reading-switch"
          role="group"
          aria-label="Filter history"
        >
          {["All", "Cited", "Study", "Web"].map((label) => (
            <button
              key={label}
              onClick={() => choose(label)}
              aria-pressed={kind === label}
            >
              {label}
            </button>
          ))}
          <button
            className="time-order"
            aria-label="Oldest first"
            aria-pressed={oldest}
            onClick={() => reverse((v) => !v)}
          >
            <ArrowUpDown size={15} />
            {oldest ? "Oldest" : "Newest"}
          </button>
        </div>
      )}
      {recent.map((r, i) => (
        <div
          key={r.id}
          className="time-entry"
          style={{ "--order": Math.min(i, 8) } as React.CSSProperties}
        >
          {(!i || date(r) !== date(recent[i - 1])) && <h2>{date(r)}</h2>}
          <div className="timeline-item">
            <Link className="row" href={"/chat?entry=" + r.id}>
              <span className="index-symbol">
                <Clock size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <b className="block truncate">{r.question}</b>
                <p className="line-clamp-2 my-2 muted">{r.answer}</p>
                <small>
                  {docs.find((d) => d.id === r.doc_id)?.filename ||
                    "Saved answer"}{" "}
                  ·{" "}
                  {new Date(r.created_at).toLocaleTimeString(undefined, {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {!!r.citations?.length && (
                    <span className="trace-count">
                      <Quote size={12} />
                      {r.citations.length}{" "}
                      {r.citations.length === 1 ? "source" : "sources"}
                    </span>
                  )}
                </small>
              </div>
              <ArrowUpRight size={16} />
            </Link>
            <button
              className="icon peek"
              aria-label={"Preview answer to " + r.question}
              title="Preview answer"
              onClick={() => show(r)}
            >
              <Eye size={18} />
            </button>
          </div>
        </div>
      ))}
      {!recent.length && (
        <div className="index-empty" role="status">
          <span aria-hidden className="thread-art">
            <i />
            <i />
          </span>
          <div>
            {fetching ? (
              "Opening history…"
            ) : rows.length ? (
              "No conversations match this search."
            ) : status === null ? (
              <>
                <strong>
                  Return to a <em>conversation.</em>
                </strong>
                Ask a question in Studio to save your first answer here.
              </>
            ) : (
              <>
                {status}{" "}
                {status && (
                  <button onClick={() => reload((n) => n + 1)}>
                    Try again
                  </button>
                )}
              </>
            )}
          </div>
          {rows.length ? (
            <button
              onClick={() => {
                choose("All");
                setFilter("");
              }}
            >
              Clear filters
            </button>
          ) : (
            <Link href="/chat">
              Open Studio <ArrowUpRight size={16} />
            </Link>
          )}
        </div>
      )}
      <Dialog open={!!preview} title="Saved answer" onClose={() => show(null)}>
        {preview && (
          <article className="answer-preview">
            <h3>{preview.question}</h3>
            <p>{preview.answer}</p>
            {preview.citations?.map((c, i) => (
              <details key={i}>
                <summary>
                  Source {i + 1}
                  {c.filename ? " · " + c.filename : ""}
                  {c.page > 0 && !c.web ? " · Page " + c.page : ""}
                </summary>
                <div className="source-excerpt">{c.text_snippet}</div>
              </details>
            ))}
            <Link className="primary" href={"/chat?entry=" + preview.id}>
              Open conversation <ArrowUpRight size={16} />
            </Link>
          </article>
        )}
      </Dialog>
    </section>
  );
}
