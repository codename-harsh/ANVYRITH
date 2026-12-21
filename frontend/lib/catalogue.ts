export function openAlexRows(data: {
  results: {
    title: string;
    doi: string;
    id: string;
    publication_year: number;
    authorships: { author: { display_name: string } }[];
    is_retracted: boolean;
    open_access: { oa_url?: string };
  }[];
}) {
  return data.results.map((x) => ({
    title: x.title,
    url: x.doi || x.id,
    year: x.publication_year,
    authors: x.authorships?.slice(0, 4).map((a) => a.author.display_name),
    open: x.open_access?.oa_url,
    retracted: x.is_retracted,
  }));
}

export function newResults<T extends { url: string }>(
  hits: T[],
  seen: string[],
) {
  const known = new Set(seen);
  return hits.filter(({ url }) => {
    if (!url.startsWith("https://") || known.has(url)) return false;
    known.add(url);
    return true;
  });
}

export function dois(text: string) {
  return [
    ...new Set(
      (text.match(/\b10\.\d{4,9}\/[-._;()/:a-z0-9]+/gi) || []).map((s) => {
        const id = s.replace(/[.;]+$/, "");
        return id.endsWith(")") && !id.includes("(") ? id.slice(0, -1) : id;
      }),
    ),
  ];
}
export function readingListRIS(
  works: {
    title: string;
    url: string;
    year: number;
    authors?: string[];
    retracted?: boolean;
  }[],
) {
  const clean = (s: string) =>
    s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").trim();
  return works
    .map((work) => {
      const url = clean(work.url);
      const doi = url.match(
        /^https:\/\/(?:dx\.)?doi\.org\/(10\.\d{4,9}\/\S+)$/i,
      )?.[1];
      return [
        "TY  - GEN",
        "TI  - " + clean(work.title),
        ...(work.authors || [])
          .map(clean)
          .filter(Boolean)
          .map((author) => "AU  - " + author),
        ...(Number.isInteger(work.year) && work.year > 0
          ? ["PY  - " + work.year]
          : []),
        ...(doi ? ["DO  - " + doi] : []),
        ...(/^https:\/\//i.test(url) ? ["UR  - " + url] : []),
        ...(work.retracted
          ? ["N1  - Retracted. Verify the publisher's notice."]
          : []),
        "ER  - ",
        "",
      ].join("\r\n");
    })
    .join("\r\n");
}
