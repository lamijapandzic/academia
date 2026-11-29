"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Copy, MoreHorizontal, Pencil, Plus, Search, Sigma, Star, Trash2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { CourseDot } from "@/components/academic/course-dot";
import { MathPreview } from "@/components/notes/math-preview";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { completeVariables, latexBraceError, mergeVariables, suggestVariables } from "@/lib/domain/formulas";
import { searchItems } from "@/lib/domain/search";
import type { Formula, FormulaVariable } from "@/lib/domain/types";
import { useWorkspace } from "@/lib/workspace/use-workspace";

export function FormulasView({ courseId, embedded }: { courseId?: string; embedded?: boolean }) {
  const ws = useWorkspace();
  const formulas = useEntities("formulas");
  const m = useEntityMutations("formulas", { removed: "Formula deleted" });
  const [query, setQuery] = React.useState("");
  const [course, setCourse] = React.useState(courseId ?? "all");
  const [favorites, setFavorites] = React.useState(false);
  const params = useSearchParams();
  const [editing, setEditing] = React.useState<Formula | "new" | null>(() => (!embedded && params.get("new") != null ? "new" : null));
  const [deleting, setDeleting] = React.useState<Formula | null>(null);

  const scoped = (formulas.data ?? [])
    .filter((f) => (course === "all" ? true : course === "none" ? f.course_id == null : f.course_id === course))
    .filter((f) => !favorites || f.is_favorite);
  const ordered = query.trim()
    ? searchItems(
        scoped.map((f) => ({
          kind: "formula" as const,
          id: f.id,
          title: f.name,
          body: [f.latex, f.description, f.example, ...f.variables.map((v) => `${v.symbol} ${v.meaning} ${v.unit ?? ""}`), ...f.tags]
            .filter(Boolean)
            .join("\n"),
          href: "/formulas",
        })),
        query,
        500,
      ).map((h) => scoped.find((f) => f.id === h.id)!)
    : [...scoped].sort((a, b) => Number(b.is_favorite) - Number(a.is_favorite) || a.position - b.position || a.name.localeCompare(b.name));

  // Group by course (search results stay in rank order within each group).
  const groups = new Map<string, Formula[]>();
  for (const f of ordered) groups.set(f.course_id ?? "none", [...(groups.get(f.course_id ?? "none") ?? []), f]);

  return (
    <div className="grid gap-6">
      {embedded ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-muted-foreground text-[13px]">Formula sheet for this course.</p>
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus /> New formula
          </Button>
        </div>
      ) : (
        <PageHeader
          title="Formula library"
          description="Your formula sheets with variables, units and worked examples, rendered with KaTeX."
          actions={
            <Button onClick={() => setEditing("new")}>
              <Plus /> New formula
            </Button>
          }
        />
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="text-subtle-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search names, symbols, units, descriptions"
            aria-label="Search formulas"
            className="pl-9"
          />
        </div>
        {!courseId ? (
          <Select value={course} onValueChange={setCourse}>
            <SelectTrigger className="sm:w-52" aria-label="Filter by course">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All courses</SelectItem>
              <SelectItem value="none">No course</SelectItem>
              {ws.courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <div className="flex items-center gap-2">
          <Switch id="formula-favorites" checked={favorites} onCheckedChange={setFavorites} />
          <Label htmlFor="formula-favorites" className="text-[13px] font-normal">
            Favourites
          </Label>
        </div>
      </div>

      {formulas.isPending ? (
        <Skeleton className="h-48" />
      ) : ordered.length === 0 ? (
        <EmptyState
          icon={Sigma}
          title={query ? "No formulas match" : "No formulas yet"}
          description={
            query
              ? "Search covers names, LaTeX, variables, units and descriptions."
              : "Add the formulas you need to remember, with what every symbol means and its unit."
          }
          action={!query ? <Button onClick={() => setEditing("new")}>New formula</Button> : undefined}
        />
      ) : (
        [...groups.entries()].map(([cid, list]) => {
          const c = ws.courses.find((x) => x.id === cid);
          return (
            <section key={cid} className="grid gap-3" aria-label={c ? c.name : "No course"}>
              {!courseId ? (
                <h2 className="text-muted-foreground flex items-center gap-2 text-[13px] font-medium">
                  {c ? <CourseDot color={c.color} /> : null}
                  {c ? c.name : "No course"}
                </h2>
              ) : null}
              <ul className="grid gap-3 md:grid-cols-2">
                {list.map((f) => (
                  <li key={f.id} className="border-border bg-surface grid min-w-0 content-start gap-3 rounded-lg border p-4">
                    <div className="flex items-start gap-2">
                      <h3 className="min-w-0 flex-1 text-[14px] font-medium">{f.name}</h3>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={f.is_favorite ? `Remove ${f.name} from favourites` : `Add ${f.name} to favourites`}
                        aria-pressed={f.is_favorite}
                        onClick={() => m.update.mutate({ id: f.id, patch: { is_favorite: !f.is_favorite } })}
                      >
                        <Star className={f.is_favorite ? "fill-warning text-warning" : ""} />
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${f.name}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setEditing(f)}>
                            <Pencil /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() =>
                              void navigator.clipboard
                                .writeText(f.latex)
                                .then(() => toast.success("LaTeX copied"))
                                .catch(() => toast.error("Copy isn't allowed in this browser"))
                            }
                          >
                            <Copy /> Copy LaTeX
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-danger" onSelect={() => setDeleting(f)}>
                            <Trash2 /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    <MathPreview latex={f.latex} label={`${f.name}: ${f.latex}`} className="text-[17px]" />
                    {f.description ? <p className="text-muted-foreground text-[13px]">{f.description}</p> : null}
                    {f.variables.length ? (
                      <table className="w-full text-[12.5px]">
                        <caption className="sr-only">Variables in {f.name}</caption>
                        <thead>
                          <tr className="text-subtle-foreground text-left text-[11.5px]">
                            <th scope="col" className="py-1 font-medium">
                              Symbol
                            </th>
                            <th scope="col" className="py-1 font-medium">
                              Meaning
                            </th>
                            <th scope="col" className="py-1 text-right font-medium">
                              Unit
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {f.variables.map((v) => (
                            <tr key={v.symbol} className="border-border border-t">
                              <td className="py-1 pr-2">
                                <MathPreview latex={v.symbol} display={false} className="inline-block" />
                              </td>
                              <td className="py-1 pr-2">{v.meaning}</td>
                              <td className="py-1 text-right font-mono">{v.unit ?? "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : null}
                    {f.example ? (
                      <details className="text-[12.5px]">
                        <summary className="text-muted-foreground cursor-pointer">Worked example</summary>
                        <p className="mt-1 whitespace-pre-line">{f.example}</p>
                      </details>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}

      <FormulaDialog
        formula={editing === "new" ? null : editing}
        open={editing != null}
        onClose={() => setEditing(null)}
        defaultCourseId={courseId ?? (course !== "all" && course !== "none" ? course : null)}
        nextPosition={(formulas.data ?? []).length}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        destructive
        title={`Delete “${deleting?.name ?? ""}”?`}
        description="The formula and its variables are deleted."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (deleting) await m.remove.mutateAsync(deleting.id);
        }}
      />
    </div>
  );
}

function FormulaDialog(props: {
  formula: Formula | null;
  open: boolean;
  onClose: () => void;
  defaultCourseId: string | null;
  nextPosition: number;
}) {
  return (
    <Dialog open={props.open} onOpenChange={(o) => !o && props.onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{props.formula ? "Edit formula" : "New formula"}</DialogTitle>
          <DialogDescription>Write the formula in LaTeX. The preview updates as you type.</DialogDescription>
        </DialogHeader>
        {props.open ? <FormulaForm key={props.formula?.id ?? "new"} {...props} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function FormulaForm({
  formula,
  onClose,
  defaultCourseId,
  nextPosition,
}: {
  formula: Formula | null;
  onClose: () => void;
  defaultCourseId: string | null;
  nextPosition: number;
}) {
  const ws = useWorkspace();
  const m = useEntityMutations("formulas", { created: "Formula added", updated: "Formula saved" });
  const [name, setName] = React.useState(formula?.name ?? "");
  const [latex, setLatex] = React.useState(formula?.latex ?? "");
  const [description, setDescription] = React.useState(formula?.description ?? "");
  const [example, setExample] = React.useState(formula?.example ?? "");
  const [course, setCourse] = React.useState(formula?.course_id ?? defaultCourseId ?? "none");
  const [vars, setVars] = React.useState<FormulaVariable[]>(formula?.variables ?? []);
  const [tags, setTags] = React.useState((formula?.tags ?? []).join(", "));

  const braceError = latex.trim() ? latexBraceError(latex) : null;
  const setVar = (i: number, patch: Partial<FormulaVariable>) => setVars((vs) => vs.map((v, j) => (j === i ? { ...v, ...patch } : v)));

  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (braceError) return;
        const patch = {
          name,
          latex,
          description: description || null,
          example: example || null,
          course_id: course === "none" ? null : course,
          variables: completeVariables(vars),
          tags: tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 20),
        };
        if (formula) await m.update.mutateAsync({ id: formula.id, patch });
        else await m.create.mutateAsync({ ...patch, position: nextPosition });
        onClose();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="f-name" label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Kinetic energy" required maxLength={120} />
        </Field>
        <Field id="f-course" label="Course" optional>
          <Select value={course} onValueChange={setCourse}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No course</SelectItem>
              {ws.courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Field id="f-latex" label="Formula (LaTeX)" error={braceError ?? undefined}>
        <Textarea
          value={latex}
          onChange={(e) => setLatex(e.target.value)}
          rows={2}
          className="font-mono text-[13px]"
          placeholder="E_k = \frac{1}{2} m v^2"
          required
          maxLength={4000}
        />
      </Field>
      <div className="border-border bg-surface-hover/50 rounded-lg border px-3 py-2" aria-live="polite">
        <MathPreview latex={latex} />
      </div>

      <fieldset className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <legend className="text-[13px] font-medium">Variables</legend>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!latex.trim()}
            onClick={() => setVars((v) => mergeVariables(v, suggestVariables(latex)))}
          >
            <Wand2 /> Fill from formula
          </Button>
        </div>
        {vars.length ? (
          <div className="grid gap-2">
            {vars.map((v, i) => (
              <div key={i} className="grid grid-cols-[90px_minmax(0,1fr)_90px_auto] gap-2">
                <Input
                  aria-label={`Variable ${i + 1} symbol`}
                  value={v.symbol}
                  onChange={(e) => setVar(i, { symbol: e.target.value })}
                  className="h-8 font-mono text-[13px]"
                  placeholder="v"
                />
                <Input
                  aria-label={`Variable ${i + 1} meaning`}
                  value={v.meaning}
                  onChange={(e) => setVar(i, { meaning: e.target.value })}
                  className="h-8 text-[13px]"
                  placeholder="velocity"
                />
                <Input
                  aria-label={`Variable ${i + 1} unit`}
                  value={v.unit ?? ""}
                  onChange={(e) => setVar(i, { unit: e.target.value })}
                  className="h-8 font-mono text-[13px]"
                  placeholder="m/s"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Remove variable ${v.symbol || i + 1}`}
                  onClick={() => setVars((vs) => vs.filter((_, j) => j !== i))}
                >
                  <X />
                </Button>
              </div>
            ))}
          </div>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="w-fit"
          onClick={() => setVars((vs) => [...vs, { symbol: "", meaning: "", unit: null }])}
        >
          <Plus /> Add variable
        </Button>
        <p className="text-subtle-foreground text-[11.5px]">Rows without a symbol and a meaning are left out when you save.</p>
      </fieldset>

      <Field id="f-desc" label="When to use it" optional>
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={2000} />
      </Field>
      <Field id="f-example" label="Worked example" optional>
        <Textarea value={example} onChange={(e) => setExample(e.target.value)} rows={3} maxLength={4000} />
      </Field>
      <Field id="f-tags" label="Tags" optional hint="Comma-separated, e.g. mechanics, energy">
        <Input value={tags} onChange={(e) => setTags(e.target.value)} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={Boolean(braceError) || m.create.isPending || m.update.isPending}>
          {formula ? "Save" : "Add formula"}
        </Button>
      </DialogFooter>
    </form>
  );
}
