"use client";

import * as React from "react";
import { Plus, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

/** Inline editor for short text lists (objectives, textbooks, prerequisites). */
export function ListEditor({
  label,
  items,
  onChange,
  placeholder,
  emptyText,
  max = 50,
}: {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
  emptyText: string;
  max?: number;
}) {
  const [draft, setDraft] = React.useState("");
  const inputId = React.useId();
  const add = () => {
    const v = draft.trim();
    if (!v || items.length >= max) return;
    onChange([...items, v.slice(0, 300)]);
    setDraft("");
  };
  return (
    <div className="grid gap-2">
      <h3 className="text-[12.5px] font-medium text-muted-foreground">{label}</h3>
      {items.length === 0 ? <p className="text-[13px] text-subtle-foreground">{emptyText}</p> : null}
      <ul className="grid gap-px">
        {items.map((item, i) => (
          <li key={`${i}-${item}`} className="group flex items-start gap-2 rounded-md px-2 py-1.5 text-[13.5px] hover:bg-surface-2">
            <span className="mt-[9px] size-1 shrink-0 rounded-full bg-subtle-foreground" aria-hidden />
            <span className="flex-1 leading-relaxed">{item}</span>
            <button
              type="button"
              onClick={() => onChange(items.filter((_, j) => j !== i))}
              aria-label={`Remove “${item}”`}
              className="rounded-sm p-1 text-subtle-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100 max-md:opacity-100"
            >
              <X className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          Add to {label}
        </label>
        <Input id={inputId} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} className="h-8 text-[13px]" maxLength={300} />
        <Button type="submit" variant="secondary" size="icon-sm" aria-label={`Add to ${label}`} disabled={!draft.trim()}>
          <Plus />
        </Button>
      </form>
    </div>
  );
}
