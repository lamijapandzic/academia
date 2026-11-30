"use client";

import * as React from "react";
import { Download, PiggyBank, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { EXPENSE_CATEGORIES, formatMoney, INCOME_CATEGORIES, monthSummaries } from "@/lib/domain/ecosystem";
import { toDelimited } from "@/lib/domain/flashcards";
import type { Expense } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

const monthLabel = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

export function FinanceView() {
  const ws = useWorkspace();
  const expenses = useEntities("expenses");
  const budgets = useEntities("budgets");
  const m = useEntityMutations("expenses", { removed: "Removed" });
  const [month, setMonth] = React.useState(ws.clock.date.slice(0, 7));
  const [adding, setAdding] = React.useState<"expense" | "income" | null>(null);
  const [budgetOpen, setBudgetOpen] = React.useState(false);
  const months = [...new Set([ws.clock.date.slice(0, 7), ...(expenses.data ?? []).map((e) => e.occurred_on.slice(0, 7))])].sort().reverse();
  const summaries = monthSummaries(expenses.data ?? [], budgets.data ?? [], month);
  const rows = (expenses.data ?? []).filter((e) => e.occurred_on.startsWith(month)).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at));

  const exportCsv = () => {
    const csv = toDelimited([["date", "type", "category", "amount", "currency", "description"], ...(expenses.data ?? []).map((e) => [e.occurred_on, e.kind, e.category, e.amount.toFixed(2), e.currency, e.description ?? ""])], ",");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "academia-finance.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Student finance"
        description="Track spending and income against monthly budgets. Amounts in different currencies are kept separate — Academia doesn't convert them."
        actions={
          <>
            <Select value={month} onValueChange={setMonth}>
              <SelectTrigger className="w-44" aria-label="Month">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {months.map((mo) => (
                  <SelectItem key={mo} value={mo}>
                    {monthLabel(mo)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="secondary" onClick={() => setBudgetOpen(true)}>
              Budgets
            </Button>
            <Button variant="secondary" onClick={() => setAdding("income")}>
              <Plus /> Income
            </Button>
            <Button onClick={() => setAdding("expense")}>
              <Plus /> Expense
            </Button>
          </>
        }
      />
      {expenses.isPending ? (
        <Skeleton className="h-48" />
      ) : !summaries.length && !rows.length ? (
        <EmptyState icon={PiggyBank} title={`Nothing recorded for ${monthLabel(month)}`} description="Add expenses and income, and set monthly budgets per category." action={<Button onClick={() => setAdding("expense")}>Add an expense</Button>} />
      ) : (
        summaries.map((s) => (
          <section key={s.currency} className="grid gap-4 rounded-lg border border-border bg-surface p-4" aria-label={`${s.currency} summary`}>
            <div className="grid grid-cols-3 gap-3">
              {[
                ["Income", s.income],
                ["Spent", s.spent],
                ["Balance", s.net],
              ].map(([label, value]) => (
                <div key={label as string}>
                  <p className="text-[11.5px] text-muted-foreground">{label}</p>
                  <p className={cn("font-mono text-[18px] font-medium tabular", label === "Balance" && (value as number) < 0 && "text-danger")}>{formatMoney(value as number, s.currency)}</p>
                </div>
              ))}
            </div>
            {s.byCategory.length ? (
              <ul className="grid gap-2" aria-label="By category">
                {s.byCategory.map((c) => (
                  <li key={c.category} className="grid grid-cols-[minmax(0,1fr)_minmax(80px,180px)_auto] items-center gap-3 text-[12.5px]">
                    <span className="truncate">{c.category}</span>
                    {c.limit ? <Progress value={Math.min(100, (c.spent / c.limit) * 100)} aria-label={`${c.category} budget used`} /> : <span />}
                    <span className="flex items-center justify-end gap-2 font-mono tabular">
                      {formatMoney(c.spent, s.currency)}
                      {c.limit ? <span className="text-muted-foreground">/ {formatMoney(c.limit, s.currency)}</span> : null}
                      {c.status === "over" ? <Badge variant="danger">Over</Badge> : c.status === "near" ? <Badge variant="warning">Near limit</Badge> : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ))
      )}
      {rows.length ? (
        <section className="grid gap-2" aria-labelledby="tx-h">
          <div className="flex items-center justify-between">
            <h2 id="tx-h" className="text-[13.5px] font-medium">
              Transactions
            </h2>
            <Button variant="ghost" size="sm" onClick={exportCsv}>
              <Download /> Export all (CSV)
            </Button>
          </div>
          <ul className="divide-y divide-border rounded-lg border border-border bg-surface" aria-label="Transactions">
            {rows.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                <span className="w-16 shrink-0 text-[12px] text-muted-foreground">{formatDate(e.occurred_on, { day: "numeric", month: "short" })}</span>
                <span className="min-w-0 flex-1 truncate">
                  {e.category}
                  {e.description ? <span className="text-muted-foreground"> · {e.description}</span> : null}
                </span>
                <span className={cn("font-mono tabular", e.kind === "income" && "text-success")}>
                  {e.kind === "income" ? "+" : "−"}
                  {formatMoney(e.amount, e.currency)}
                </span>
                <Button variant="ghost" size="icon-xs" aria-label={`Delete ${e.category} ${e.amount}`} onClick={() => m.remove.mutate(e.id)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <Dialog open={adding != null} onOpenChange={(o) => !o && setAdding(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{adding === "income" ? "Add income" : "Add expense"}</DialogTitle>
            <DialogDescription>Recorded in your workspace only.</DialogDescription>
          </DialogHeader>
          {adding ? <ExpenseForm kind={adding} onClose={() => setAdding(null)} /> : null}
        </DialogContent>
      </Dialog>
      <Dialog open={budgetOpen} onOpenChange={setBudgetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Monthly budgets</DialogTitle>
            <DialogDescription>A limit per category; you&apos;ll see when you&apos;re near (85%) or over it.</DialogDescription>
          </DialogHeader>
          {budgetOpen ? <BudgetEditor /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ExpenseForm({ kind, onClose }: { kind: Expense["kind"]; onClose: () => void }) {
  const ws = useWorkspace();
  const expenses = useEntities("expenses");
  const m = useEntityMutations("expenses", { created: kind === "income" ? "Income added" : "Expense added" });
  const lastCurrency = [...(expenses.data ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.currency ?? "BAM";
  const cats = kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const [amount, setAmount] = React.useState("");
  const [currency, setCurrency] = React.useState(lastCurrency);
  const [category, setCategory] = React.useState<string>(cats[0]!);
  const [description, setDescription] = React.useState("");
  const [date, setDate] = React.useState(ws.clock.date);
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        await m.create.mutateAsync({ kind, amount: Number(amount.replace(",", ".")), currency, category, description: description || null, occurred_on: date });
        onClose();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_100px]">
        <Field id="ex-amount" label="Amount">
          <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" required className="font-mono" autoFocus />
        </Field>
        <Field id="ex-cur" label="Currency">
          <Input value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase().slice(0, 3))} className="font-mono" maxLength={3} />
        </Field>
        <Field id="ex-cat" label="Category">
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {cats.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="ex-date" label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
      </div>
      <Field id="ex-desc" label="Description" optional>
        <Input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={!(Number(amount.replace(",", ".")) > 0)}>
          Add
        </Button>
      </DialogFooter>
    </form>
  );
}

function BudgetEditor() {
  const budgets = useEntities("budgets");
  const m = useEntityMutations("budgets", { created: "Budget added" });
  const [category, setCategory] = React.useState<string>(EXPENSE_CATEGORIES[0]);
  const [limit, setLimit] = React.useState("");
  const [currency, setCurrency] = React.useState("BAM");
  return (
    <div className="grid gap-4">
      <ul className="grid gap-1.5" aria-label="Budgets">
        {(budgets.data ?? []).map((b) => (
          <li key={b.id} className="flex items-center gap-2 text-[13px]">
            <span className="flex-1">{b.category}</span>
            <span className="font-mono tabular">{formatMoney(b.monthly_limit, b.currency)}</span>
            <Button variant="ghost" size="icon-xs" aria-label={`Remove budget for ${b.category}`} onClick={() => m.remove.mutate(b.id)}>
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="grid gap-3 sm:grid-cols-[1fr_110px_80px_auto] sm:items-end"
        onSubmit={async (e) => {
          e.preventDefault();
          await m.create.mutateAsync({ category, monthly_limit: Number(limit.replace(",", ".")), currency });
          setLimit("");
        }}
      >
        <Field id="bd-cat" label="Category">
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EXPENSE_CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="bd-limit" label="Per month">
          <Input value={limit} onChange={(e) => setLimit(e.target.value)} inputMode="decimal" className="font-mono" />
        </Field>
        <Field id="bd-cur" label="Currency">
          <Input value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase().slice(0, 3))} className="font-mono" maxLength={3} />
        </Field>
        <Button type="submit" disabled={!(Number(limit.replace(",", ".")) > 0)}>
          Add
        </Button>
      </form>
      <DialogFooter>
        <span />
      </DialogFooter>
    </div>
  );
}
