"use client";
import { useState } from "react";
import { Dialog } from "./ui/dialog";
import { toast } from "sonner";
import { save } from "@/lib/outputs";
import { fields, boardText, csv, type Pin, type Matrix } from "@/lib/evidence";
import type { Paper } from "@/lib/library";

type Props = {
  papers: Paper[];
  pins: Pin[];
  jump: (p: Pin) => void;
  edit: (p: Pin, remove?: boolean) => void;
};
export function Board({ papers, pins, jump, edit }: Props) {
  const [tag, filter] = useState(""),
    [paper, choose] = useState(""),
    [ids, check] = useState<string[]>([]);
  const visible = pins.filter(
    (p) =>
      (!paper || p.doc === paper) &&
      p.tag.toLowerCase().includes(tag.trim().toLowerCase()),
  );
  const name = (id: string) =>
    papers.find((d) => d.id === id)?.filename || "Unavailable";
  const picked = visible.filter((p) => ids.includes(p.id));
  return (
    <section className="pin-board">
      <h3>Evidence board · {pins.length}</h3>
      {!pins.length ? (
        <p>
          Use Save evidence on a citation or selected text. Add papers in
          Project &amp; sources to see their evidence here.
        </p>
      ) : (
        <>
          <div className="pin-controls">
            <select
              aria-label="Filter paper"
              value={paper}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">All linked papers</option>
              {papers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.filename}
                </option>
              ))}
            </select>
            <input
              type="search"
              placeholder="Filter by tag"
              aria-label="Filter by tag"
              value={tag}
              onChange={(e) => filter(e.target.value)}
            />
            <button onClick={() => check(visible.map((p) => p.id))}>
              Select visible
            </button>
            <button
              disabled={!picked.length}
              onClick={() =>
                save(
                  new Blob(
                    [
                      boardText(
                        picked.map((pin) => ({ pin, name: name(pin.doc) })),
                      ),
                    ],
                    { type: "text/markdown" },
                  ),
                  "Anvyrith-evidence.md",
                )
              }
            >
              Export Markdown · {picked.length}
            </button>
          </div>
          {visible.map((p) => (
            <article className="pin" key={p.id}>
              <label>
                <input
                  type="checkbox"
                  checked={ids.includes(p.id)}
                  onChange={(e) =>
                    check(
                      e.target.checked
                        ? [...ids, p.id]
                        : ids.filter((id) => id !== p.id),
                    )
                  }
                />
                {name(p.doc)} · p. {p.page}
              </label>
              {p.question && <small>{p.question}</small>}
              <blockquote dir="auto">{p.quote}</blockquote>
              <input
                aria-label="Tag"
                value={p.tag}
                placeholder="Tag"
                maxLength={48}
                onChange={(e) => edit({ ...p, tag: e.target.value })}
              />
              <textarea
                aria-label="My note"
                value={p.note}
                placeholder="My note"
                maxLength={1500}
                onChange={(e) => edit({ ...p, note: e.target.value })}
              />
              <button onClick={() => jump(p)}>
                View evidence · p. {p.page}
              </button>
              <button
                onClick={() => {
                  if (confirm("Remove this saved excerpt and its note?"))
                    edit(p, true);
                }}
              >
                Remove
              </button>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
const missing = "Not found in selected text";
export function Comparison({
  papers,
  pins,
  matrix,
  change,
  jump,
  choose,
  assist,
}: Omit<Props, "edit"> & {
  matrix: Matrix;
  change: (m: Matrix) => void;
  choose: () => void;
  assist?: (q: string) => void;
}) {
  const [table, expand] = useState(false);
  const [field, setField] = useState<string>(fields[0]);

  function cell(id: string, f: string) {
    const key = id + "/" + f,
      entry = matrix[key] || {};
    const pin = pins.find((p) => p.doc === id && p.id === entry.pin);
    return { key, entry, pin };
  }
  function exportFile() {
    const rows = [
      ["Paper", "Field", "Source excerpt", "Page", "My note"],
      ...papers.flatMap((d) =>
        fields.map((f) => {
          const { entry, pin } = cell(d.id, f);
          return [
            d.filename,
            f,
            pin?.quote || missing,
            pin ? String(pin.page) : "",
            entry.note || "",
          ];
        }),
      ),
    ];
    save(
      new Blob([csv(rows)], { type: "text/csv;charset=utf-8" }),
      "Anvyrith-comparison.csv",
    );
    toast.success("Comparison exported");
  }
  return (
    <section className="pin-board matrix">
      <h3>Compare papers · {papers.length}/4</h3>
      <button onClick={choose}>
        {papers.length < 2 ? "Choose a second paper" : "Change papers"}
      </button>
      {papers.length > 1 && (
        <>
          <button onClick={() => expand(true)}>Open comparison table</button>
          <Dialog
            title="Comparison table"
            open={table}
            onClose={() => expand(false)}
          >
            {table && (
              <>
                <div className="matrix-grid">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Field</th>
                        {papers.map((d) => (
                          <th scope="col" key={d.id}>
                            {d.filename}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {fields.map((f) => (
                        <tr key={f}>
                          <th scope="row">{f}</th>
                          {papers.map((d) => {
                            const { key, entry, pin } = cell(d.id, f);
                            return (
                              <td key={key} data-doc={d.filename}>
                                <select
                                  aria-label={d.filename + " " + f + " source"}
                                  value={pin?.id || ""}
                                  onChange={(e) =>
                                    change({
                                      ...matrix,
                                      [key]: { ...entry, pin: e.target.value },
                                    })
                                  }
                                >
                                  <option value="">Choose evidence</option>
                                  {pins
                                    .filter((p) => p.doc === d.id)
                                    .map((p) => (
                                      <option value={p.id} key={p.id}>
                                        p. {p.page} · {p.quote.slice(0, 45)}
                                      </option>
                                    ))}
                                </select>
                                {pin ? (
                                  <button
                                    onClick={() => {
                                      expand(false);
                                      jump(pin);
                                    }}
                                  >
                                    {pin.quote} <strong>p. {pin.page} ↗</strong>
                                  </button>
                                ) : (
                                  <small>
                                    {entry.pin
                                      ? "Evidence unavailable"
                                      : missing}
                                  </small>
                                )}
                                <textarea
                                  placeholder="My note"
                                  aria-label={d.filename + " " + f + " note"}
                                  maxLength={800}
                                  value={entry.note || ""}
                                  onChange={(e) =>
                                    change({
                                      ...matrix,
                                      [key]: { ...entry, note: e.target.value },
                                    })
                                  }
                                />
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button onClick={exportFile}>Export comparison · CSV</button>
              </>
            )}
          </Dialog>
          <p>
            Select a field, then attach a saved excerpt from each paper. Only
            your notes are editable.
          </p>
          <div className="pin-controls">
            {fields.map((f) => (
              <button
                aria-pressed={field === f}
                key={f}
                onClick={() => setField(f)}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="paper-columns">
            {papers.map((d) => {
              const { key, entry, pin } = cell(d.id, field);
              const available = pins.filter((p) => p.doc === d.id);
              return (
                <article key={key} className="pin">
                  <b>{d.filename}</b>
                  <select
                    aria-label={"Evidence for " + d.filename}
                    value={pin?.id || ""}
                    onChange={(e) =>
                      change({
                        ...matrix,
                        [key]: { ...entry, pin: e.target.value },
                      })
                    }
                  >
                    <option value="">Choose evidence</option>
                    {available.map((p) => (
                      <option key={p.id} value={p.id}>
                        p. {p.page} · {p.quote.slice(0, 70)}
                      </option>
                    ))}
                  </select>
                  {pin ? (
                    <>
                      <blockquote>{pin.quote}</blockquote>
                      <button onClick={() => jump(pin)}>
                        View source · p. {pin.page}
                      </button>
                    </>
                  ) : (
                    <small>
                      {entry.pin ? "Evidence unavailable" : missing}
                    </small>
                  )}
                  <textarea
                    aria-label={"Note for " + d.filename}
                    placeholder="My note"
                    maxLength={800}
                    value={entry.note || ""}
                    onChange={(e) =>
                      change({
                        ...matrix,
                        [key]: { ...entry, note: e.target.value },
                      })
                    }
                  />
                </article>
              );
            })}
          </div>
          <button onClick={exportFile}>Export all fields · CSV</button>
          {assist && (
            <button
              onClick={() =>
                assist(
                  "Compare these papers on " +
                    field.toLowerCase() +
                    ". Quote the exact supporting sentence for each paper and cite it. Report unavailable data explicitly.",
                )
              }
            >
              Find evidence with AI
            </button>
          )}
        </>
      )}
    </section>
  );
}
