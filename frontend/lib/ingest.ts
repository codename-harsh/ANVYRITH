import { api } from "./api";
import { indexPDF } from "./library";
export async function ingest(
  file: File,
  ai: boolean,
  setProgress: (s: string) => void,
  pdfOnly = false,
) {
  if (!file.size) throw Error("Choose a non-empty document.");
  if (pdfOnly && !/\.pdf$/i.test(file.name))
    throw Error("Choose a PDF or open Studio for other formats.");
  if (file.size > 25 * 1024 * 1024)
    throw new Error("Choose a file up to 25 MB.");
  if ((pdfOnly || ai) && (await file.slice(0, 5).text()) !== "%PDF-")
    throw new Error("Please choose a valid PDF.");
  setProgress("Opening " + file.name + "…");
  let id = "";
  if (ai) {
    const form = new FormData();
    form.append("file", file);
    const job = await api<{ job_id: string; doc_id: string }>("/ingest", {
      method: "POST",
      body: form,
    });
    id = job.doc_id;
    const until = Date.now() + 300000;
    while (true) {
      const result = await api<{ status: string; error?: string }>(
        "/ingest/" + job.job_id,
      );
      if (result.status === "complete") break;
      if (result.status === "failed")
        throw new Error(
          result.error || "Indexing failed. Check your PDF and try again.",
        );
      if (Date.now() > until)
        throw new Error(
          "Indexing is taking longer than expected. Check Library for progress.",
        );
      setProgress(
        result.status === "queued"
          ? "Waiting for indexing…"
          : "Indexing pages…",
      );
      await new Promise((resolve) => setTimeout(resolve, 1400));
    }
  } else id = await indexPDF(file, setProgress);
  return id;
}
