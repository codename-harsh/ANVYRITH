export type Grades = "again" | "good" | "easy";
export type Schedule = Record<string, { due: number; interval: number }>;
const day = 86_400_000;
export function grade(
  schedule: Schedule,
  chunk: string,
  score: Grades,
  now: number,
): Schedule {
  const previous = schedule[chunk]?.interval || 0;
  const interval =
    score === "again"
      ? 0
      : Math.min(
          90,
          score === "easy"
            ? Math.max(4, previous * 3)
            : Math.max(1, previous * 2),
        );
  return {
    ...schedule,
    [chunk]: { interval, due: now + (interval ? interval * day : 600000) },
  };
}
export function dueCards(ids: string[], schedule: Schedule, now: number) {
  // Overdue material precedes unseen cards. Never pull cards from another chapter.
  return ids
    .filter((id) => !schedule[id] || schedule[id].due <= now)
    .sort(
      (a, b) => (schedule[a]?.due ?? Infinity) - (schedule[b]?.due ?? Infinity),
    );
}

export function deckText(
  cards: { quiz: string; idea: string; p: { page: number } }[],
  unit: string,
  filename: string,
) {
  // Anki imports as plain text. Keep each field on one line and neutralize
  // spreadsheet formula prefixes for users who open the deck in a spreadsheet.
  const field = (s: string) =>
    s
      .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ")
      .trim()
      .replace(/^([=+@#-])/, "'$1")
      .replace(/^"/, "'\"");
  return (
    [
      "#separator:tab",
      "#html:false",
      ...cards.map(
        ({ quiz, idea, p }) =>
          field(quiz) +
          "\t" +
          field(idea + " — " + filename + " · " + unit + " " + p.page),
      ),
    ].join("\n") + "\n"
  );
}
