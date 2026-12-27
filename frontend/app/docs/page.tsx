"use client";
import { useStartPDF } from "@/components/start-pdf";
import { Resume } from "@/components/resume";
import { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  FileText,
  Plus,
  Trash2,
  RefreshCw,
  LayoutGrid,
  List,
} from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "@/components/auth-gate";
import { Dialog } from "@/components/ui/dialog";
import { removePaper, type Paper } from "@/lib/library";
import { FindInWorkspace, WorkspaceTitle } from "@/components/workspace-title";
import { api } from "@/lib/api";

function fileType(doc: Paper) {
  return (
    /\.(pdf|docx|pptx|csv|txt)$/i.exec(doc.filename)?.[1].toUpperCase() ||
    "Other"
  );
}
export default function Docs() {
  const { docs, ai, refresh, loading, busy, profile } = useWorkspace();
  const start = useStartPDF(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState("");
  const [shelf, setShelf] = useState(true);
  const [type, setType] = useState("");
  const [order, sort] = useState("newest");
  const [target, setTarget] = useState<Paper | null>(null);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => {
    if (
      !ai ||
      !docs.some(
        (d) =>
          ["queued", "processing"].includes(d.status) &&
          Date.now() - Date.parse(d.uploaded_at) < 300000,
      )
    )
      return;
    const timer = setTimeout(refresh, 3000);
    return () => clearTimeout(timer);
  }, [ai, docs, refresh]);
  async function remove() {
    if (!target) return;
    setDeleting(true);
    try {
      if (ai) await api("/documents/" + target.id, { method: "DELETE" });
      else await removePaper(target.id);
      setTarget(null);
      await refresh();
      toast.success("Document removed");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDeleting(false);
    }
  }
  const formats = Array.from(new Set(docs.map(fileType))).sort();
  const selectedType = formats.includes(type) && formats.length > 1 ? type : "";
  const filtered = docs
    .filter((d) => !selectedType || fileType(d) === selectedType)
    .filter((d) =>
      ((d.project || "") + " " + d.filename)
        .toLowerCase()
        .includes(filter.toLowerCase()),
    )
    .sort((a, b) =>
      order === "name"
        ? a.filename.localeCompare(b.filename, undefined, { numeric: true })
        : order === "size"
          ? b.n_chunks - a.n_chunks
          : b.uploaded_at.localeCompare(a.uploaded_at),
    );
  return (
    <section className="workspace-index library-index" {...start.drop}>
      {start.ui}
      <WorkspaceTitle section="Library">
        {ai
          ? "Shared AI workspace"
          : profile.id
            ? "Cloud workspace"
            : "Stored in this browser"}{" "}
        · {docs.length} {docs.length === 1 ? "document" : "documents"}
      </WorkspaceTitle>
      <div className="index-controls">
        <FindInWorkspace
          value={filter}
          change={setFilter}
          placeholder="Find a document or project"
        />
        <button
          className="icon refresh-index"
          aria-label="Refresh"
          title="Refresh"
          disabled={refreshing || loading}
          onClick={async () => {
            setRefreshing(true);
            try {
              await refresh();
            } finally {
              setRefreshing(false);
            }
          }}
        >
          <RefreshCw className={refreshing ? "animate-spin" : ""} size={17} />
        </button>
        <button
          className="primary"
          disabled={busy || loading}
          onClick={start.choose}
        >
          <Plus size={17} /> Add file
        </button>
      </div>
      {!ai && !filter && !selectedType && <Resume />}
      {!!docs.length && (
        <div className="collection-bar">
          <strong>
            {filtered.length} {filtered.length === 1 ? "file" : "files"}
          </strong>
          {formats.length > 1 && (
            <select
              aria-label="File type"
              value={selectedType}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="">All types</option>
              {formats.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          )}
          <select
            aria-label="Sort documents"
            value={order}
            onChange={(e) => sort(e.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="name">Name A–Z</option>
            <option value="size">Most passages</option>
          </select>
          <button
            aria-label="Grid view"
            aria-pressed={shelf}
            onClick={() => setShelf(true)}
          >
            <LayoutGrid size={17} />
          </button>
          <button
            aria-label="List view"
            aria-pressed={!shelf}
            onClick={() => setShelf(false)}
          >
            <List size={18} />
          </button>
        </div>
      )}
      <div className={shelf ? "book-shelf" : "book-list"}>
        {filtered.map((d, i) => {
          const ready = d.status === "complete" && d.n_chunks > 0;
          const status =
            ["queued", "processing"].includes(d.status) &&
            Date.now() - Date.parse(d.uploaded_at) > 300000
              ? "Delayed · refresh to check"
              : d.status;
          const info = (
            <>
              <span className="index-symbol">
                <FileText size={19} />
                {shelf && fileType(d) !== "Other" && (
                  <span className="book-format">{fileType(d)}</span>
                )}
              </span>
              <span className="min-w-0">
                <b className="block truncate">{d.filename}</b>
                <small>
                  {d.project && d.project + " · "}
                  {ready
                    ? d.n_chunks + (d.n_chunks === 1 ? " passage" : " passages")
                    : status}{" "}
                  · {new Date(d.uploaded_at).toLocaleDateString()}
                </small>
              </span>
            </>
          );
          return (
            <div
              key={d.id}
              className="row"
              style={{ "--order": Math.min(i, 8) } as React.CSSProperties}
            >
              {ready ? (
                <Link className="doc" href={"/chat?doc=" + d.id}>
                  {info}
                  <ArrowUpRight className="ml-auto" size={17} />
                </Link>
              ) : (
                <div className="doc">{info}</div>
              )}
              {ready && !ai && (
                <Link
                  className="read-doc"
                  href={"/read?doc=" + d.id}
                  aria-label={"Read " + d.filename}
                >
                  <BookOpen size={16} /> Read
                </Link>
              )}
              <button
                className="icon remove-file"
                disabled={busy || d.status === "processing"}
                aria-label={"Remove " + d.filename}
                onClick={() => setTarget(d)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          );
        })}
      </div>
      {!filtered.length && (
        <div className="index-empty" role="status">
          <span aria-hidden className="file-fan">
            <i />
            <i />
            <i />
          </span>
          <div>
            {loading ? (
              "Opening library…"
            ) : filter ? (
              <>
                No matching files.{" "}
                <button
                  onClick={() => {
                    setFilter("");
                    setType("");
                  }}
                >
                  Clear search
                </button>
              </>
            ) : (
              <>
                <strong>
                  Start your <em>collection.</em>
                </strong>
                <span>
                  Drag in a file or{" "}
                  <button disabled={busy || loading} onClick={start.choose}>
                    browse your device
                  </button>
                  .
                  <small>
                    {ai ? "PDF" : "PDF, DOCX, PPTX, TXT, CSV"} · Up to 25 MB
                  </small>
                </span>
              </>
            )}
          </div>
          {!loading && !filter && (
            <Link href="/#preview">
              Try sample PDF <ArrowUpRight size={16} />
            </Link>
          )}
        </div>
      )}
      <Dialog
        open={!!target}
        onClose={() => setTarget(null)}
        title="Remove document?"
      >
        <p className="muted break-words">
          {target?.filename}{" "}
          {ai
            ? "will be removed from the shared index. Saved answers remain."
            : "and its saved notes and answers will be permanently deleted from " +
              (profile.id
                ? "your cloud library, on every device."
                : "this browser.")}
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button className="chip" onClick={() => setTarget(null)}>
            Cancel
          </button>
          <button
            className="primary"
            disabled={deleting}
            onClick={() => void remove()}
          >
            Remove
          </button>
        </div>
      </Dialog>
    </section>
  );
}
