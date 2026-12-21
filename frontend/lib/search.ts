import type { Passage } from "./library";

const common = new Set(
  "is was are to a an of and this that for how what where which who why in it do does did some on by from show me tell about the with as at can you were page cite ke mein dono kya the compare".split(
    " ",
  ),
);
function words(s: string) {
  return (
    s
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{N}\p{M}]+/gu) || []
  )
    .filter((word) => !common.has(word))
    .map((word) =>
      word.replace(/^scores?$|^scored$/, "score").replace(/^groups$/, "group"),
    );
}

// Extractive answers remain verbatim, including for the bundled sample.
export function search(passages: Passage[], question: string) {
  const terms = [...new Set(words(question))];
  const overview =
    /^(summari[sz]e|summary|give (me )?an overview|key findings|main points)\b/i.test(
      question,
    );
  const candidates = passages.flatMap((p, order) => {
    const text = p.text_snippet;
    const rows = Array.from(
      text.matchAll(/[\s\S]+?(?:(?<=[.!?。।])(?=\s)|$)/gu),
      (m) => {
        const sentence = m[0].trim();
        const tokens = new Set(words(sentence));
        return {
          sentence,
          start: m.index + m[0].length - m[0].trimStart().length,
          end: m.index + m[0].trimEnd().length,
          hits: terms.filter((t) => tokens.has(t)),
        };
      },
    ).filter((r) => r.sentence);
    if (!rows.length) return [];
    if (overview)
      return [
        {
          p,
          order,
          sentence: rows[0].sentence,
          hits: [] as string[],
          score: 1,
        },
      ];
    const windows = [];
    for (let i = 0; i < rows.length; i++) {
      const head = rows[i];
      if (!head.hits.length) continue;
      const contextual =
        i > 0 && /^(these|this|they|it|those)\b/i.test(head.sentence);
      const start =
        contextual && head.end - rows[i - 1].start <= 600
          ? rows[i - 1].start
          : head.start;
      const covered = new Set<string>();
      for (let j = i; j < Math.min(rows.length, i + 3); j++) {
        const row = rows[j];
        if (
          j > i &&
          (row.end - start > 600 ||
            (!row.hits.some((t) => !covered.has(t)) &&
              !(
                terms.includes("score") &&
                row.hits.includes("score") &&
                /\d/.test(row.sentence)
              )))
        )
          break;
        row.hits.forEach((t) => covered.add(t));
        const sentence = text.slice(start, Math.min(start + 600, row.end));
        const hits =
          row.end - start > 600
            ? terms.filter((t) => words(sentence).includes(t))
            : [...covered];
        if (hits.length)
          windows.push({
            p,
            order,
            sentence,
            hits,
            score:
              hits.length +
              (terms.includes("score") && hits.includes("score")
                ? 0.25 * (j - i)
                : 0),
          });
      }
    }
    return windows
      .sort(
        (a, b) => b.score - a.score || a.sentence.length - b.sentence.length,
      )
      .slice(0, 1);
  });
  // Prefer new evidence over redundant copies. Keep original page order for display.
  const matches: typeof candidates = [];
  const covered = new Set<string>();
  const seen = new Set<string>();
  while (matches.length < 4) {
    let best: (typeof candidates)[number] | undefined;
    let rank = 0;
    for (const row of candidates) {
      if (seen.has(row.sentence)) continue;
      const fresh = row.hits.filter((t) => !covered.has(t)).length;
      if (!overview && !fresh && row.score < (matches[0]?.score ?? 0)) continue;
      const score = fresh * 2 + row.score;
      if (score > rank) {
        rank = score;
        best = row;
      }
    }
    if (!best) break;
    seen.add(best.sentence);
    best.hits.forEach((t) => covered.add(t));
    matches.push(best);
    if (!overview && covered.size === terms.length && !terms.includes("score"))
      break;
  }
  matches.sort((a, b) => a.order - b.order);
  const answer = matches
    .map(
      ({ p, sentence }) =>
        sentence + " [page " + p.page + ", chunk " + p.chunk_id + "]",
    )
    .join("\n\n");
  return {
    answer:
      (answer &&
        (!overview && covered.size < terms.length
          ? answer + "\n\nPartial match · Some search terms were not found."
          : answer)) ||
      "No matching passage found. Try words from the PDF or connect to AI for multilingual questions.",
    partial: !overview && covered.size < terms.length,
    citations: matches.map((m) => m.p),
    model: "Browser · exact excerpts",
  };
}
