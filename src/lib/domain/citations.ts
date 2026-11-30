import type { CitationStyle, Reference, ReferenceAuthor } from "./types";

/**
 * Reference formatting for the common academic styles. Output is plain text
 * with *asterisks* marking italics (the UI renders them, Markdown export
 * keeps them). Rules follow APA 7, MLA 9, Chicago 17 author-date, Harvard
 * (Cite Them Right) and IEEE for the reference types Academia stores; edge
 * cases (corporate authors, translators, reprints) are out of scope.
 */

export const STYLE_LABEL: Record<CitationStyle, string> = {
  apa: "APA 7",
  mla: "MLA 9",
  chicago: "Chicago (author-date)",
  harvard: "Harvard",
  ieee: "IEEE",
};

type Ref = Pick<Reference, "type" | "title" | "authors" | "year" | "container_title" | "publisher" | "edition" | "volume" | "issue" | "pages" | "doi" | "url" | "accessed" | "citation_key">;

const initials = (given: string | null) =>
  (given ?? "")
    .split(/[\s]+/)
    .filter(Boolean)
    .map((g) => g.split("-").map((p) => `${p[0]!.toUpperCase()}.`).join("-"))
    .join(" ");

const end = (s: string) => (/[.?!]$/.test(s) ? s : `${s}.`);
const doiUrl = (doi: string) => `https://doi.org/${doi}`;
const pagesRange = (p: string | null) => (p ? p.replace(/\s*[-–]\s*/, "–") : null);

function sentenceCase(title: string) {
  // Keep acronyms and words with inner capitals; lower-case the rest after the first word and after colons.
  return title
    .split(/(\s+)/)
    .map((w, i, all) => {
      const prev = all.slice(0, i).join("").trimEnd();
      const first = i === 0 || prev.endsWith(":");
      if (/^[A-Z0-9]{2,}$/.test(w) || /[a-z][A-Z]/.test(w)) return w;
      return first ? w.charAt(0).toUpperCase() + w.slice(1) : w.toLowerCase();
    })
    .join("");
}

/* --- author lists --------------------------------------------------- */

function apaAuthors(a: ReferenceAuthor[]) {
  const names = a.map((x) => (x.given ? `${x.family}, ${initials(x.given)}` : x.family));
  if (names.length === 0) return "";
  if (names.length === 1) return names[0]!;
  if (names.length <= 20) return `${names.slice(0, -1).join(", ")}, & ${names[names.length - 1]}`;
  return `${names.slice(0, 19).join(", ")}, … ${names[names.length - 1]}`;
}

function mlaAuthors(a: ReferenceAuthor[]) {
  if (!a.length) return "";
  const first = a[0]!.given ? `${a[0]!.family}, ${a[0]!.given}` : a[0]!.family;
  if (a.length === 1) return first;
  if (a.length === 2) return `${first}, and ${a[1]!.given ? `${a[1]!.given} ` : ""}${a[1]!.family}`;
  return `${first}, et al`;
}

function chicagoAuthors(a: ReferenceAuthor[]) {
  if (!a.length) return "";
  const full = (x: ReferenceAuthor, inverted: boolean) => (x.given ? (inverted ? `${x.family}, ${x.given}` : `${x.given} ${x.family}`) : x.family);
  if (a.length === 1) return full(a[0]!, true);
  if (a.length <= 10) return `${a.slice(0, -1).map((x, i) => full(x, i === 0)).join(", ")}, and ${full(a[a.length - 1]!, false)}`;
  return `${a.slice(0, 7).map((x, i) => full(x, i === 0)).join(", ")}, et al`;
}

function harvardAuthors(a: ReferenceAuthor[]) {
  const names = a.map((x) => (x.given ? `${x.family}, ${initials(x.given)}` : x.family));
  if (!names.length) return "";
  if (names.length === 1) return names[0]!;
  if (names.length <= 3) return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `${names[0]} et al.`;
}

function ieeeAuthors(a: ReferenceAuthor[]) {
  const names = a.map((x) => `${x.given ? `${initials(x.given)} ` : ""}${x.family}`);
  if (!names.length) return "";
  if (names.length > 6) return `${names[0]} et al.`;
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

/* --- full references ------------------------------------------------ */

export function formatReference(r: Ref, style: CitationStyle, n?: number): string {
  const year = r.year != null ? String(r.year) : "n.d.";
  const link = r.doi ? doiUrl(r.doi) : r.url;
  const pages = pagesRange(r.pages);
  const isPart = r.type === "article" || r.type === "chapter" || r.type === "conference" || (r.type === "website" && r.container_title);
  switch (style) {
    case "apa": {
      const authors = apaAuthors(r.authors);
      const title = r.type === "book" || r.type === "report" || r.type === "thesis" ? `*${sentenceCase(r.title)}*` : sentenceCase(r.title);
      const head = authors ? `${end(authors)} (${year}). ${end(title)}` : `${end(title)} (${year}).`;
      let tail = "";
      if (r.type === "article" && r.container_title) tail = ` *${r.container_title}*${r.volume ? `, *${r.volume}*` : ""}${r.issue ? `(${r.issue})` : ""}${pages ? `, ${pages}` : ""}.`;
      else if (r.type === "chapter" && r.container_title) tail = ` In *${r.container_title}*${pages ? ` (pp. ${pages})` : ""}.${r.publisher ? ` ${end(r.publisher)}` : ""}`;
      else if (r.type === "website") tail = r.container_title ? ` ${end(r.container_title)}` : "";
      else if (r.publisher) tail = ` ${end(r.publisher)}`;
      return `${head}${tail}${link ? ` ${link}` : ""}`.trim();
    }
    case "mla": {
      const authors = mlaAuthors(r.authors);
      const title = isPart ? `“${end(r.title)}”` : `*${r.title}*.`;
      const container = isPart && r.container_title ? ` *${r.container_title}*,` : "";
      const vol = r.volume ? ` vol. ${r.volume},` : "";
      const no = r.issue ? ` no. ${r.issue},` : "";
      const pub = !isPart && r.publisher ? ` ${r.publisher},` : "";
      const pp = pages ? ` ${pages.includes("–") ? "pp." : "p."} ${pages}` : "";
      const body = `${container}${vol}${no}${pub} ${year}${pp ? `,${pp}` : ""}`;
      const where = r.doi ? `, ${doiUrl(r.doi)}` : r.url ? `, ${r.url.replace(/^https?:\/\//, "")}` : "";
      return `${authors ? `${end(authors)} ` : ""}${title}${body}${where}.`.replace(/\s+/g, " ").replace(/,\./g, ".").trim();
    }
    case "chicago": {
      const authors = chicagoAuthors(r.authors);
      const title = isPart ? `“${end(r.title)}”` : `*${end(r.title)}*`;
      let tail = "";
      if (r.type === "article" && r.container_title) tail = ` *${r.container_title}*${r.volume ? ` ${r.volume}` : ""}${r.issue ? ` (${r.issue})` : ""}${pages ? `: ${pages}` : ""}.`;
      else if (r.type === "chapter" && r.container_title) tail = ` In *${r.container_title}*${pages ? `, ${pages}` : ""}.${r.publisher ? ` ${end(r.publisher)}` : ""}`;
      else if (r.publisher) tail = ` ${end(r.publisher)}`;
      return `${authors ? `${end(authors)} ` : ""}${year}. ${title}${tail}${link ? ` ${link}.` : ""}`.trim();
    }
    case "harvard": {
      const authors = harvardAuthors(r.authors);
      const title = isPart ? `‘${r.title}’` : `*${r.title}*`;
      let tail = "";
      if (r.type === "article" && r.container_title) tail = `, *${r.container_title}*${r.volume ? `, ${r.volume}` : ""}${r.issue ? `(${r.issue})` : ""}${pages ? `, pp. ${pages}` : ""}`;
      else if (r.type === "chapter" && r.container_title) tail = `, in *${r.container_title}*${r.publisher ? `. ${r.publisher}` : ""}${pages ? `, pp. ${pages}` : ""}`;
      else if (r.edition) tail = `. ${r.edition} edn${r.publisher ? `. ${r.publisher}` : ""}`;
      else if (r.publisher) tail = `. ${r.publisher}`;
      const avail = r.doi ? `. doi:${r.doi}` : r.url ? `. Available at: ${r.url}${r.accessed ? ` (Accessed: ${r.accessed})` : ""}` : "";
      return `${authors ? `${authors} ` : ""}(${year}) ${title}${tail}${avail}.`.replace(/\.\./g, ".");
    }
    case "ieee": {
      const authors = ieeeAuthors(r.authors);
      const num = n != null ? `[${n}] ` : "";
      let body: string;
      if (r.type === "article") body = `“${r.title},” *${r.container_title ?? ""}*${r.volume ? `, vol. ${r.volume}` : ""}${r.issue ? `, no. ${r.issue}` : ""}${pages ? `, pp. ${pages}` : ""}, ${year}`;
      else if (r.type === "conference") body = `“${r.title},” in *${r.container_title ?? "Proc."}*, ${year}${pages ? `, pp. ${pages}` : ""}`;
      else if (r.type === "chapter") body = `“${r.title},” in *${r.container_title ?? ""}*${r.publisher ? `, ${r.publisher}` : ""}, ${year}${pages ? `, pp. ${pages}` : ""}`;
      else if (r.type === "website") body = `“${r.title}.” ${r.container_title ? `${r.container_title}. ` : ""}${r.url ? `[Online]. Available: ${r.url}` : ""}`;
      else body = `*${r.title}*${r.edition ? `, ${r.edition} ed` : ""}${r.publisher ? `. ${r.publisher}` : ""}, ${year}`;
      const doi = r.doi && r.type !== "website" ? `, doi: ${r.doi}` : "";
      return `${num}${authors ? `${authors}, ` : ""}${body}${doi}.`.replace(/\.\./g, ".");
    }
  }
}

/** In-text citation, e.g. (Curie, 1904), (Curie 12), [3]. */
export function inTextCitation(r: Ref, style: CitationStyle, n?: number): string {
  const a = r.authors;
  const fam = (i: number) => a[i]!.family;
  const year = r.year != null ? String(r.year) : "n.d.";
  const short = r.title.split(/[:.]/)[0]!.split(/\s+/).slice(0, 4).join(" ");
  switch (style) {
    case "ieee":
      return `[${n ?? "?"}]`;
    case "mla":
      return `(${a.length === 0 ? `“${short}”` : a.length === 1 ? fam(0) : a.length === 2 ? `${fam(0)} and ${fam(1)}` : `${fam(0)} et al.`})`;
    default: {
      const and = style === "apa" ? "&" : "and";
      const who = a.length === 0 ? short : a.length === 1 ? fam(0) : a.length === 2 ? `${fam(0)} ${and} ${fam(1)}` : `${fam(0)} et al.`;
      return style === "chicago" ? `(${who} ${year})` : `(${who}, ${year})`;
    }
  }
}

/** Bibliography in the style's order: alphabetical (author-date styles) or order of citation (IEEE). */
export function bibliography(refs: Ref[], style: CitationStyle, citedOrder: string[] = []): string[] {
  if (style === "ieee") {
    const order = [...citedOrder.filter((k) => refs.some((r) => r.citation_key === k)), ...refs.map((r) => r.citation_key).filter((k) => !citedOrder.includes(k))];
    return order.map((k, i) => formatReference(refs.find((r) => r.citation_key === k)!, "ieee", i + 1));
  }
  const sortKey = (r: Ref) => `${(r.authors[0]?.family ?? r.title).toLowerCase()} ${r.year ?? 9999}`;
  return [...refs].sort((a, b) => sortKey(a).localeCompare(sortKey(b))).map((r) => formatReference(r, style));
}

/* --- citations in a draft -------------------------------------------- */

/** Keys cited as [@key], [@a; @b] or [@key, p. 12], in order of first use. */
export function citedKeys(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\[(@[^\]]+)\]/g)) for (const k of m[1]!.matchAll(/@([A-Za-z0-9_:-]+)/g)) if (!out.includes(k[1]!)) out.push(k[1]!);
  return out;
}

export function checkCitations(text: string, refs: Pick<Reference, "citation_key">[]) {
  const cited = citedKeys(text);
  const keys = new Set(refs.map((r) => r.citation_key));
  return { cited, missing: cited.filter((k) => !keys.has(k)), uncited: refs.map((r) => r.citation_key).filter((k) => !cited.includes(k)) };
}

export function suggestCitationKey(r: Pick<Reference, "authors" | "year" | "title">, taken: Set<string>): string {
  const base = `${(r.authors[0]?.family ?? r.title.split(/\s+/)[0] ?? "ref").normalize("NFKD").replace(/[^A-Za-z0-9]/g, "").toLowerCase() || "ref"}${r.year ?? ""}`;
  if (!taken.has(base)) return base;
  for (let i = 0; i < 26; i++) {
    const k = `${base}${String.fromCharCode(97 + i)}`;
    if (!taken.has(k)) return k;
  }
  return `${base}-${taken.size}`;
}

/* --- BibTeX ---------------------------------------------------------- */

const BIB_TYPES: Record<string, Reference["type"]> = { article: "article", book: "book", incollection: "chapter", inbook: "chapter", inproceedings: "conference", conference: "conference", techreport: "report", phdthesis: "thesis", mastersthesis: "thesis", online: "website", misc: "other", webpage: "website" };

function splitAuthors(s: string): ReferenceAuthor[] {
  return s
    .split(/\s+and\s+/i)
    .map((n) => n.replace(/[{}]/g, "").trim())
    .filter(Boolean)
    .map((n) => {
      if (n.includes(",")) {
        const [family, given] = n.split(",", 2);
        return { family: family!.trim(), given: given?.trim() || null };
      }
      const parts = n.split(/\s+/);
      return parts.length === 1 ? { family: parts[0]!, given: null } : { family: parts[parts.length - 1]!, given: parts.slice(0, -1).join(" ") };
    });
}

/** Parses BibTeX/BibLaTeX entries (braced or quoted values, nested braces, string concatenation ignored). */
export function parseBibtex(text: string): { entries: Omit<Reference, "id" | "user_id" | "course_id" | "created_at" | "updated_at" | "notes" | "tags">[]; skipped: number } {
  const entries: ReturnType<typeof parseBibtex>["entries"] = [];
  let skipped = 0;
  const re = /@(\w+)\s*\{\s*([^,\s]+)\s*,/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const type = m[1]!.toLowerCase();
    if (type === "comment" || type === "string" || type === "preamble") continue;
    // Read fields until the matching closing brace of the entry.
    let i = re.lastIndex;
    let depth = 1;
    const start = i;
    while (i < text.length && depth > 0) {
      if (text[i] === "{") depth++;
      else if (text[i] === "}") depth--;
      i++;
    }
    const body = text.slice(start, i - 1);
    re.lastIndex = i;
    const fields: Record<string, string> = {};
    const fre = /(\w+)\s*=\s*/g;
    let f: RegExpExecArray | null;
    while ((f = fre.exec(body))) {
      let j = fre.lastIndex;
      let value = "";
      if (body[j] === "{") {
        let d = 0;
        const s0 = j;
        for (; j < body.length; j++) {
          if (body[j] === "{") d++;
          else if (body[j] === "}") {
            d--;
            if (d === 0) break;
          }
        }
        value = body.slice(s0 + 1, j);
        j++;
      } else if (body[j] === '"') {
        const s0 = ++j;
        while (j < body.length && body[j] !== '"') j++;
        value = body.slice(s0, j);
        j++;
      } else {
        const s0 = j;
        while (j < body.length && body[j] !== "," && body[j] !== "\n") j++;
        value = body.slice(s0, j).trim();
      }
      fields[f[1]!.toLowerCase()] = value.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
      fre.lastIndex = j;
    }
    if (!fields.title) {
      skipped++;
      continue;
    }
    const year = Number((fields.year ?? fields.date ?? "").slice(0, 4));
    const doi = fields.doi?.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "") || null;
    entries.push({
      type: BIB_TYPES[type] ?? "other",
      citation_key: m[2]!.replace(/[^A-Za-z0-9_:-]/g, "").slice(0, 60) || "ref",
      title: fields.title.slice(0, 500),
      authors: splitAuthors(fields.author ?? fields.editor ?? ""),
      year: year >= 1000 && year <= 2100 ? year : null,
      container_title: fields.journal ?? fields.journaltitle ?? fields.booktitle ?? null,
      publisher: fields.publisher ?? fields.institution ?? fields.school ?? null,
      edition: fields.edition ?? null,
      volume: fields.volume ?? null,
      issue: fields.number ?? fields.issue ?? null,
      pages: fields.pages?.replace(/--/g, "–") ?? null,
      doi: doi && /^10\.\d{4,9}\/\S+$/.test(doi) ? doi : null,
      url: fields.url && /^https?:\/\//i.test(fields.url) ? fields.url : null,
      isbn: fields.isbn ?? null,
      accessed: fields.urldate && /^\d{4}-\d{2}-\d{2}$/.test(fields.urldate) ? fields.urldate : null,
    });
  }
  return { entries, skipped };
}

const BIB_OUT: Record<Reference["type"], string> = { article: "article", book: "book", chapter: "incollection", conference: "inproceedings", report: "techreport", thesis: "phdthesis", website: "online", other: "misc" };

export function toBibtex(refs: Ref[]): string {
  return refs
    .map((r) => {
      const f: [string, string | null][] = [
        ["author", r.authors.map((a) => (a.given ? `${a.family}, ${a.given}` : a.family)).join(" and ") || null],
        ["title", r.title],
        [r.type === "article" ? "journal" : "booktitle", r.container_title],
        ["publisher", r.publisher],
        ["year", r.year != null ? String(r.year) : null],
        ["volume", r.volume],
        ["number", r.issue],
        ["pages", r.pages?.replace(/–/g, "--") ?? null],
        ["edition", r.edition],
        ["doi", r.doi],
        ["url", r.url],
        ["urldate", r.accessed],
      ];
      const body = f
        .filter(([, v]) => v)
        .map(([k, v]) => `  ${k} = {${v!.replace(/[{}]/g, "")}}`)
        .join(",\n");
      return `@${BIB_OUT[r.type]}{${r.citation_key},\n${body}\n}`;
    })
    .join("\n\n");
}
