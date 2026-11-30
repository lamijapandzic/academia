"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BookMarked, Copy, Download, MoreHorizontal, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useRepository } from "@/lib/data/provider";
import { entityKey, errorMessage, useEntities, useEntityMutations } from "@/lib/data/hooks";
import { formatReference, inTextCitation, parseBibtex, STYLE_LABEL, suggestCitationKey, toBibtex } from "@/lib/domain/citations";
import { foldText } from "@/lib/domain/notes";
import type { CitationStyle, Reference, ReferenceAuthor, ReferenceType } from "@/lib/domain/types";

const TYPE_LABEL: Record<ReferenceType, string> = { article: "Journal article", book: "Book", chapter: "Book chapter", website: "Web page", report: "Report", thesis: "Thesis", conference: "Conference paper", other: "Other" };

/** Renders *italic* segments from formatted references. */
export function Formatted({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*[^*]+\*)/g).map((part, i) =>
        part.startsWith("*") && part.endsWith("*") && part.length > 2 ? <em key={i}>{part.slice(1, -1)}</em> : <React.Fragment key={i}>{part}</React.Fragment>,
      )}
    </>
  );
}

const plain = (s: string) => s.replace(/\*([^*]+)\*/g, "$1");

export function ReferencesPanel() {
  const repo = useRepository();
  const qc = useQueryClient();
  const refs = useEntities("references");
  const m = useEntityMutations("references", { removed: "Reference deleted" });
  const [style, setStyle] = React.useState<CitationStyle>("apa");
  const [query, setQuery] = React.useState("");
  const [editing, setEditing] = React.useState<Reference | "new" | null>(null);
  const [importing, setImporting] = React.useState(false);
  const list = (refs.data ?? [])
    .filter((r) => !query.trim() || foldText(`${r.title} ${r.authors.map((a) => a.family).join(" ")} ${r.citation_key} ${r.container_title ?? ""}`).includes(foldText(query.trim())))
    .sort((a, b) => (a.authors[0]?.family ?? a.title).localeCompare(b.authors[0]?.family ?? b.title) || (a.year ?? 0) - (b.year ?? 0));

  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => toast.success("Copied"), () => toast.error("Copy isn't allowed in this browser"));
  const exportBib = () => {
    const url = URL.createObjectURL(new Blob([toBibtex(refs.data ?? [])], { type: "application/x-bibtex" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "references.bib";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle-foreground" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search references" aria-label="Search references" className="pl-9" />
        </div>
        <Select value={style} onValueChange={(v) => setStyle(v as CitationStyle)}>
          <SelectTrigger className="sm:w-48" aria-label="Citation style">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(STYLE_LABEL) as CitationStyle[]).map((s) => (
              <SelectItem key={s} value={s}>
                {STYLE_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="secondary" onClick={() => setImporting(true)}>
          <Upload /> Import BibTeX
        </Button>
        <Button variant="secondary" onClick={exportBib} disabled={!refs.data?.length}>
          <Download /> Export
        </Button>
        <Button onClick={() => setEditing("new")}>
          <Plus /> Add reference
        </Button>
      </div>
      {refs.isPending ? (
        <Skeleton className="h-40" />
      ) : !list.length ? (
        <EmptyState icon={BookMarked} title={query ? "No references match" : "No references yet"} description={query ? undefined : "Add sources by hand or import a .bib file from Zotero, Mendeley or Google Scholar. Cite them in notes with [@key]."} />
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface" aria-label="References">
          {list.map((r, i) => {
            const full = formatReference(r, style, i + 1);
            return (
              <li key={r.id} className="flex items-start gap-3 px-4 py-3">
                <div className="grid min-w-0 flex-1 gap-1">
                  <p className="text-[13.5px] leading-relaxed">
                    <Formatted text={full} />
                  </p>
                  <p className="flex flex-wrap gap-3 text-[11.5px] text-muted-foreground">
                    <span className="font-mono">[@{r.citation_key}]</span>
                    <span>{TYPE_LABEL[r.type]}</span>
                    <span>In text: {inTextCitation(r, style, i + 1)}</span>
                  </p>
                </div>
                <Button variant="ghost" size="icon-xs" aria-label={`Copy reference ${r.citation_key}`} onClick={() => copy(plain(full))}>
                  <Copy />
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${r.citation_key}`}>
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => copy(`[@${r.citation_key}]`)}>
                      <Copy /> Copy citation key
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setEditing(r)}>
                      <Pencil /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-danger" onSelect={() => m.remove.mutate(r.id)}>
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-[11.5px] text-subtle-foreground">Formatting covers common reference types; check unusual sources (translations, corporate authors, reprints) against your style guide.</p>
      <ReferenceDialog reference={editing === "new" ? null : editing} open={editing != null} onClose={() => setEditing(null)} taken={new Set((refs.data ?? []).map((r) => r.citation_key))} />
      <Dialog open={importing} onOpenChange={setImporting}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Import BibTeX</DialogTitle>
            <DialogDescription>Choose a .bib file or paste entries. Keys that already exist get a letter added.</DialogDescription>
          </DialogHeader>
          {importing ? (
            <BibImport
              onImport={async (text) => {
                const { entries, skipped } = parseBibtex(text);
                if (!entries.length) {
                  toast.error("No entries with a title were found.");
                  return;
                }
                const taken = new Set((refs.data ?? []).map((r) => r.citation_key));
                const rows = entries.map((e) => {
                  const key = taken.has(e.citation_key) ? suggestCitationKey(e, taken) : e.citation_key;
                  taken.add(key);
                  return { ...e, citation_key: key };
                });
                try {
                  await repo.createMany("references", rows);
                  await qc.invalidateQueries({ queryKey: entityKey("references") });
                  toast.success(`Imported ${rows.length} reference${rows.length === 1 ? "" : "s"}${skipped ? ` · ${skipped} skipped` : ""}`);
                  setImporting(false);
                } catch (e) {
                  toast.error(errorMessage(e));
                }
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BibImport({ onImport }: { onImport: (text: string) => Promise<void> }) {
  const [text, setText] = React.useState("");
  return (
    <div className="grid gap-3">
      <Input type="file" accept=".bib,.bibtex,text/plain" aria-label="BibTeX file" onChange={async (e) => setText((await e.target.files?.[0]?.text()) ?? "")} />
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} className="font-mono text-[12px]" aria-label="BibTeX entries" placeholder="@article{key, author = {…}, title = {…}, year = {…}}" />
      <DialogFooter>
        <Button disabled={!text.trim()} onClick={() => void onImport(text)}>
          Import
        </Button>
      </DialogFooter>
    </div>
  );
}

function ReferenceDialog({ reference, open, onClose, taken }: { reference: Reference | null; open: boolean; onClose: () => void; taken: Set<string> }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{reference ? "Edit reference" : "Add reference"}</DialogTitle>
          <DialogDescription>Authors one per line as “Family, Given”.</DialogDescription>
        </DialogHeader>
        {open ? <ReferenceForm key={reference?.id ?? "new"} reference={reference} onClose={onClose} taken={taken} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function parseAuthors(text: string): ReferenceAuthor[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [family, given] = l.includes(",") ? l.split(",", 2) : [l.split(/\s+/).pop()!, l.split(/\s+/).slice(0, -1).join(" ")];
      return { family: family!.trim(), given: given?.trim() || null };
    });
}

function ReferenceForm({ reference, onClose, taken }: { reference: Reference | null; onClose: () => void; taken: Set<string> }) {
  const m = useEntityMutations("references", { created: "Reference added", updated: "Reference saved" });
  const r = reference;
  const [v, setV] = React.useState({
    type: r?.type ?? ("article" as ReferenceType),
    title: r?.title ?? "",
    authors: (r?.authors ?? []).map((a) => (a.given ? `${a.family}, ${a.given}` : a.family)).join("\n"),
    year: r?.year != null ? String(r.year) : "",
    container_title: r?.container_title ?? "",
    publisher: r?.publisher ?? "",
    volume: r?.volume ?? "",
    issue: r?.issue ?? "",
    pages: r?.pages ?? "",
    doi: r?.doi ?? "",
    url: r?.url ?? "",
    accessed: r?.accessed ?? "",
    edition: r?.edition ?? "",
    citation_key: r?.citation_key ?? "",
  });
  const set = (patch: Partial<typeof v>) => setV((x) => ({ ...x, ...patch }));
  const authors = parseAuthors(v.authors);
  const others = new Set([...taken].filter((k) => k !== r?.citation_key));
  const key = v.citation_key.trim() || suggestCitationKey({ authors, year: v.year ? Number(v.year) : null, title: v.title }, others);
  const container = v.type === "article" ? "Journal" : v.type === "chapter" ? "Book title" : v.type === "conference" ? "Conference / proceedings" : v.type === "website" ? "Website name" : null;
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (others.has(key)) {
          toast.error(`The key “${key}” is already used.`);
          return;
        }
        const patch = {
          type: v.type,
          title: v.title,
          authors,
          year: v.year ? Number(v.year) : null,
          container_title: v.container_title || null,
          publisher: v.publisher || null,
          volume: v.volume || null,
          issue: v.issue || null,
          pages: v.pages || null,
          doi: v.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "") || null,
          url: v.url || null,
          accessed: v.accessed || null,
          edition: v.edition || null,
          citation_key: key,
        };
        if (r) await m.update.mutateAsync({ id: r.id, patch });
        else await m.create.mutateAsync(patch);
        onClose();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
        <Field id="ref-type" label="Type">
          <Select value={v.type} onValueChange={(x) => set({ type: x as ReferenceType })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(TYPE_LABEL) as ReferenceType[]).map((t) => (
                <SelectItem key={t} value={t}>
                  {TYPE_LABEL[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="ref-year" label="Year" optional>
          <Input value={v.year} onChange={(e) => set({ year: e.target.value.replace(/\D/g, "").slice(0, 4) })} inputMode="numeric" className="tabular" />
        </Field>
      </div>
      <Field id="ref-title" label="Title">
        <Input value={v.title} onChange={(e) => set({ title: e.target.value })} required maxLength={500} />
      </Field>
      <Field id="ref-authors" label="Authors" optional hint="One per line: Family, Given">
        <Textarea value={v.authors} onChange={(e) => set({ authors: e.target.value })} rows={3} />
      </Field>
      {container ? (
        <Field id="ref-container" label={container}>
          <Input value={v.container_title} onChange={(e) => set({ container_title: e.target.value })} maxLength={500} />
        </Field>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-4">
        {v.type === "article" ? (
          <>
            <Field id="ref-vol" label="Volume" optional>
              <Input value={v.volume} onChange={(e) => set({ volume: e.target.value })} maxLength={40} />
            </Field>
            <Field id="ref-issue" label="Issue" optional>
              <Input value={v.issue} onChange={(e) => set({ issue: e.target.value })} maxLength={40} />
            </Field>
          </>
        ) : (
          <>
            <Field id="ref-pub" label="Publisher" optional className="sm:col-span-2">
              <Input value={v.publisher} onChange={(e) => set({ publisher: e.target.value })} maxLength={300} />
            </Field>
          </>
        )}
        <Field id="ref-pages" label="Pages" optional>
          <Input value={v.pages} onChange={(e) => set({ pages: e.target.value })} maxLength={40} placeholder="45-67" />
        </Field>
        <Field id="ref-edition" label="Edition" optional>
          <Input value={v.edition} onChange={(e) => set({ edition: e.target.value })} maxLength={40} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="ref-doi" label="DOI" optional>
          <Input value={v.doi} onChange={(e) => set({ doi: e.target.value })} placeholder="10.1234/abcd" className="font-mono" />
        </Field>
        <Field id="ref-url" label="URL" optional>
          <Input value={v.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://…" />
        </Field>
        {v.type === "website" ? (
          <Field id="ref-accessed" label="Accessed" optional>
            <Input type="date" value={v.accessed} onChange={(e) => set({ accessed: e.target.value })} />
          </Field>
        ) : null}
        <Field id="ref-key" label="Citation key" optional hint={`Cite as [@${key}]`}>
          <Input value={v.citation_key} onChange={(e) => set({ citation_key: e.target.value.replace(/[^A-Za-z0-9_:-]/g, "") })} placeholder={key} className="font-mono" maxLength={60} />
        </Field>
      </div>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{r ? "Save" : "Add reference"}</Button>
      </DialogFooter>
    </form>
  );
}
