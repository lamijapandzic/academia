"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Bot, CheckCircle2, CircleAlert, FileQuestion, NotebookPen, Timer, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { RichAnswer } from "@/components/ai/rich-answer";
import { useAiReady } from "@/components/ai/tutor-chat";
import { MistakeDialog } from "@/components/mistakes/mistakes-view";
import { useRepository } from "@/lib/data/provider";
import { entityKey, errorMessage, useEntities } from "@/lib/data/hooks";
import { estimateAnswer } from "@/lib/ai/client";
import type { AnswerEstimate } from "@/lib/domain/ai-import";
import { gradeQuestion, parseNumber, remainingSeconds, seededShuffle, summarize, type Graded } from "@/lib/domain/practice";
import type { Mistake, PracticeSet, Question, QuestionAttempt, QuestionResponse, TestAttempt } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { KIND_LABEL } from "./set-page";

export function AttemptPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const attempts = useEntities("test_attempts");
  const sets = useEntities("practice_sets");
  const questions = useEntities("questions");
  const attempt = attempts.data?.find((a) => a.id === attemptId);
  const set = sets.data?.find((s) => s.id === attempt?.set_id);
  if (attempts.isPending || sets.isPending || questions.isPending) return <Skeleton className="h-96" />;
  if (!attempt || !set)
    return (
      <EmptyState
        icon={FileQuestion}
        title="Attempt not found"
        action={
          <Button asChild variant="secondary">
            <Link href="/practice">Practice Center</Link>
          </Button>
        }
      />
    );
  const qs = (questions.data ?? []).filter((q) => q.set_id === set.id).sort((a, b) => a.position - b.position);
  const ordered = attempt.mode === "mock" && set.shuffle ? seededShuffle(qs, attempt.id) : qs;
  return attempt.finished_at ? <Results attempt={attempt} set={set} questions={ordered} /> : <Runner key={attempt.id} attempt={attempt} set={set} questions={ordered} />;
}

/** Recomputes and stores an attempt's totals from its question results. */
async function saveTotals(repo: ReturnType<typeof useRepository>, attempt: TestAttempt, questions: Question[], results: Map<string, Pick<Graded, "outcome" | "points">>, finish: boolean) {
  const s = summarize(questions, results);
  return repo.update("test_attempts", attempt.id, { score_points: s.scorePoints, max_points: s.gradedMax, pending_points: s.pendingPoints, ...(finish ? { finished_at: new Date().toISOString() } : {}) });
}

function Runner({ attempt, set, questions }: { attempt: TestAttempt; set: PracticeSet; questions: Question[] }) {
  const repo = useRepository();
  const qc = useQueryClient();
  const mock = attempt.mode === "mock";
  const [index, setIndex] = React.useState(0);
  const [responses, setResponses] = React.useState<Record<string, QuestionResponse>>({});
  const [checked, setChecked] = React.useState<Record<string, Graded>>({});
  const [confirm, setConfirm] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [left, setLeft] = React.useState<number | null>(() => remainingSeconds(attempt.started_at, mock ? set.time_limit_minutes : null, new Date()));
  const q = questions[index]!;

  const submit = React.useCallback(async () => {
    setBusy(true);
    try {
      const results = new Map<string, Graded>();
      const rows = questions.map((question) => {
        const g = gradeQuestion(question, responses[question.id]);
        results.set(question.id, g);
        return { attempt_id: attempt.id, question_id: question.id, response: responses[question.id] ?? {}, outcome: g.outcome, points_awarded: g.points, feedback: g.reason };
      });
      await repo.createMany("question_attempts", rows);
      await saveTotals(repo, attempt, questions, results, true);
      await Promise.all([qc.invalidateQueries({ queryKey: entityKey("test_attempts") }), qc.invalidateQueries({ queryKey: entityKey("question_attempts") })]);
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  }, [questions, responses, attempt, repo, qc]);

  // Timer for mock exams; submits automatically at zero.
  const submitRef = React.useRef(submit);
  React.useEffect(() => {
    submitRef.current = submit;
  });
  React.useEffect(() => {
    if (left == null) return;
    const id = window.setInterval(() => {
      const r = remainingSeconds(attempt.started_at, set.time_limit_minutes, new Date());
      setLeft(r);
      if (r === 0) {
        window.clearInterval(id);
        toast.message("Time is up — your answers were submitted.");
        void submitRef.current();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [left == null, attempt.started_at, set.time_limit_minutes]); // eslint-disable-line react-hooks/exhaustive-deps

  const setResponse = (r: QuestionResponse) => setResponses((all) => ({ ...all, [q.id]: { ...all[q.id], ...r } }));
  const answered = questions.filter((x) => isAnswered(x, responses[x.id])).length;
  const feedback = checked[q.id];

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[17px] font-semibold">{set.title}</h1>
        <Badge variant={mock ? "info" : "neutral"}>{mock ? "Mock exam" : "Practice"}</Badge>
        {left != null ? (
          <span className={cn("ml-auto flex items-center gap-1.5 font-mono text-[14px] tabular", left < 60 ? "text-danger" : left < 300 ? "text-warning" : "")} role="timer" aria-label="Time remaining">
            <Timer className="size-4" /> {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
          </span>
        ) : null}
      </div>
      <Progress value={(answered / questions.length) * 100} aria-label={`${answered} of ${questions.length} answered`} />

      <nav aria-label="Questions" className="flex flex-wrap gap-1">
        {questions.map((x, i) => (
          <button
            key={x.id}
            type="button"
            onClick={() => setIndex(i)}
            aria-current={i === index}
            aria-label={`Question ${i + 1}${isAnswered(x, responses[x.id]) ? ", answered" : ""}`}
            className={cn(
              "size-8 rounded-md border text-[12px] font-mono tabular",
              i === index ? "border-primary bg-primary text-primary-foreground" : isAnswered(x, responses[x.id]) ? "border-border-strong bg-surface-2" : "border-border bg-surface",
            )}
          >
            {i + 1}
          </button>
        ))}
      </nav>

      <article className="grid gap-4 rounded-xl border border-border bg-surface p-5" aria-labelledby="q-title">
        <p id="q-title" className="text-[12px] text-muted-foreground">
          Question {index + 1} of {questions.length} · {KIND_LABEL[q.kind]} · {q.points} pt{q.points === 1 ? "" : "s"}
        </p>
        <div className="text-[15.5px]">
          <RichAnswer text={q.prompt} citations={[]} />
        </div>
        <ResponseInput question={q} response={responses[q.id]} onChange={setResponse} disabled={Boolean(feedback)} />
        {feedback ? <Feedback question={q} graded={feedback} /> : null}
      </article>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>
          Previous
        </Button>
        {!mock && !feedback ? (
          <Button disabled={!isAnswered(q, responses[q.id])} onClick={() => setChecked((c) => ({ ...c, [q.id]: gradeQuestion(q, responses[q.id]) }))}>
            Check answer
          </Button>
        ) : null}
        {index < questions.length - 1 ? (
          <Button variant={!mock && !feedback ? "secondary" : "primary"} onClick={() => setIndex((i) => i + 1)}>
            Next
          </Button>
        ) : null}
        <Button className="ml-auto" variant={index === questions.length - 1 ? "primary" : "secondary"} disabled={busy} onClick={() => setConfirm(true)}>
          {mock ? "Submit exam" : "Finish"}
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={mock ? "Submit the mock exam?" : "Finish practice?"}
        description={answered < questions.length ? `${questions.length - answered} question${questions.length - answered === 1 ? " is" : "s are"} unanswered and will score 0.` : "All questions are answered."}
        confirmLabel={mock ? "Submit" : "Finish"}
        onConfirm={() => submit()}
      />
    </div>
  );
}

function isAnswered(q: Question, r: QuestionResponse | undefined) {
  return gradeQuestion(q, r).outcome !== "unanswered";
}

function ResponseInput({ question: q, response, onChange, disabled }: { question: Question; response: QuestionResponse | undefined; onChange: (r: QuestionResponse) => void; disabled?: boolean }) {
  const [raw, setRaw] = React.useState(response?.value != null ? String(response.value) : "");
  if (q.kind === "single_choice" || q.kind === "true_false") {
    const options = q.kind === "true_false" ? [{ id: "t", text: "True" }, { id: "f", text: "False" }] : q.choices;
    const selected = q.kind === "true_false" ? (response?.truth == null ? null : response.truth ? "t" : "f") : (response?.choice_ids?.[0] ?? null);
    return (
      <div role="radiogroup" aria-label="Answer" className="grid gap-2">
        {options.map((c) => (
          <label key={c.id} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-[14px]", selected === c.id ? "border-primary bg-primary-soft" : "border-border hover:bg-surface-hover")}>
            <input
              type="radio"
              name={`q-${q.id}`}
              disabled={disabled}
              checked={selected === c.id}
              onChange={() => onChange(q.kind === "true_false" ? { truth: c.id === "t" } : { choice_ids: [c.id] })}
              className="accent-[var(--primary)]"
            />
            <RichAnswer text={c.text} citations={[]} />
          </label>
        ))}
      </div>
    );
  }
  if (q.kind === "multiple_choice") {
    const picked = new Set(response?.choice_ids ?? []);
    return (
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-[12px] text-muted-foreground">Select all that apply. Wrong picks cancel right ones.</legend>
        {q.choices.map((c) => (
          <label key={c.id} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-[14px]", picked.has(c.id) ? "border-primary bg-primary-soft" : "border-border hover:bg-surface-hover")}>
            <Checkbox
              disabled={disabled}
              checked={picked.has(c.id)}
              onCheckedChange={(v) => {
                const next = new Set(picked);
                if (v === true) next.add(c.id);
                else next.delete(c.id);
                onChange({ choice_ids: [...next] });
              }}
            />
            <RichAnswer text={c.text} citations={[]} />
          </label>
        ))}
      </fieldset>
    );
  }
  if (q.kind === "numeric")
    return (
      <div className="flex items-center gap-2">
        <Input
          aria-label="Your answer"
          inputMode="decimal"
          disabled={disabled}
          value={raw}
          onChange={(e) => {
            setRaw(e.target.value);
            onChange({ value: parseNumber(e.target.value) });
          }}
          className="w-48 font-mono"
        />
        {q.answer.unit ? <span className="font-mono text-[13px] text-muted-foreground">{q.answer.unit}</span> : null}
        {raw && parseNumber(raw) == null ? <span className="text-[12px] text-warning">Not a number</span> : null}
      </div>
    );
  return (
    <Textarea
      aria-label="Your answer"
      disabled={disabled}
      value={response?.text ?? ""}
      onChange={(e) => onChange({ text: e.target.value })}
      rows={q.kind === "free_response" ? 6 : 2}
      maxLength={8000}
    />
  );
}

function Feedback({ question: q, graded }: { question: Question; graded: Graded }) {
  const Icon = graded.outcome === "correct" ? CheckCircle2 : graded.outcome === "partial" || graded.outcome === "pending" ? CircleAlert : XCircle;
  return (
    <div className={cn("grid gap-2 rounded-lg border p-3 text-[13.5px]", graded.outcome === "correct" ? "border-success/40 bg-success/10" : graded.outcome === "incorrect" || graded.outcome === "unanswered" ? "border-danger/40 bg-danger/10" : "border-warning/40 bg-warning/10")} role="status">
      <p className="flex items-center gap-1.5 font-medium">
        <Icon className="size-4" /> {graded.outcome === "pending" ? "Not auto-graded" : graded.outcome === "partial" ? `Partly right · ${graded.points} of ${q.points}` : graded.outcome === "correct" ? "Correct" : "Not quite"}
      </p>
      <p className="text-muted-foreground">{graded.reason}</p>
      {q.kind === "free_response" && q.answer.model_answer ? (
        <div>
          <p className="text-[12px] font-medium">Model answer</p>
          <RichAnswer text={q.answer.model_answer} citations={[]} />
        </div>
      ) : null}
      {q.explanation ? (
        <div>
          <p className="text-[12px] font-medium">Explanation</p>
          <RichAnswer text={q.explanation} citations={[]} />
        </div>
      ) : null}
    </div>
  );
}

function Results({ attempt, set, questions }: { attempt: TestAttempt; set: PracticeSet; questions: Question[] }) {
  const repo = useRepository();
  const qc = useQueryClient();
  const qa = useEntities("question_attempts");
  const nodes = useEntities("knowledge_nodes");
  const mistakes = useEntities("mistakes");
  const aiReady = useAiReady();
  const [estimates, setEstimates] = React.useState<Record<string, AnswerEstimate | "loading">>({});
  const [logFor, setLogFor] = React.useState<{ question: Question; answer: QuestionAttempt } | null>(null);
  const rows = new Map((qa.data ?? []).filter((r) => r.attempt_id === attempt.id).map((r) => [r.question_id, r]));
  const results = new Map(questions.map((q) => [q.id, { outcome: rows.get(q.id)?.outcome ?? "unanswered", points: rows.get(q.id)?.points_awarded ?? 0 }] as const));
  const s = summarize(questions, results);
  const passed = set.pass_percent != null && s.percent != null ? s.percent >= set.pass_percent : null;
  const logged = new Set((mistakes.data ?? []).map((m) => m.question_id).filter(Boolean));

  const assess = async (q: Question, row: QuestionAttempt, points: number, outcome: "self_assessed" | "ai_estimated", feedback?: string) => {
    try {
      await repo.update("question_attempts", row.id, { outcome, points_awarded: points, feedback: feedback ?? row.feedback });
      const next = new Map(results);
      next.set(q.id, { outcome, points });
      await saveTotals(repo, attempt, questions, next, false);
      await Promise.all([qc.invalidateQueries({ queryKey: entityKey("question_attempts") }), qc.invalidateQueries({ queryKey: entityKey("test_attempts") })]);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const estimate = async (q: Question, row: QuestionAttempt) => {
    setEstimates((e) => ({ ...e, [q.id]: "loading" }));
    try {
      const res = await estimateAnswer<AnswerEstimate>({ prompt: q.prompt, model_answer: q.answer.model_answer, rubric: q.answer.rubric, response: row.response.text ?? "" });
      setEstimates((e) => ({ ...e, [q.id]: res.data }));
      await repo.create("ai_usage", { feature: "answer_estimate", model: res.model || "unknown", input_tokens: res.usage.input_tokens, output_tokens: res.usage.output_tokens }).catch(() => undefined);
    } catch (e) {
      setEstimates((x) => {
        const { [q.id]: _omit, ...rest } = x;
        void _omit;
        return rest;
      });
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
        <Link href={`/practice/${set.id}`}>
          <ArrowLeft /> {set.title}
        </Link>
      </Button>
      <section className="grid gap-3 rounded-xl border border-border bg-surface p-5" aria-label="Score">
        <p className="text-[12px] text-muted-foreground">{attempt.mode === "mock" ? "Mock exam" : "Practice"} result</p>
        <p className="flex flex-wrap items-baseline gap-3">
          <span className="font-mono text-[34px] leading-none font-semibold tabular">{s.percent == null ? "—" : `${s.percent}%`}</span>
          <span className="text-[13px] text-muted-foreground tabular">
            {s.scorePoints} / {s.gradedMax} points
          </span>
          {passed != null ? <Badge variant={passed ? "success" : "danger"}>{passed ? "Pass" : "Below pass mark"}</Badge> : null}
        </p>
        {s.pendingPoints ? <p className="text-[12.5px] text-warning">{s.pendingPoints} points from open answers aren&apos;t counted until you assess them below.</p> : null}
        {s.byNode.size > 1 || (s.byNode.size === 1 && !s.byNode.has(null)) ? (
          <ul className="grid gap-1.5 pt-2" aria-label="By concept">
            {[...s.byNode.entries()].map(([nodeId, v]) => (
              <li key={nodeId ?? "none"} className="grid grid-cols-[minmax(0,1fr)_120px_48px] items-center gap-3 text-[12.5px]">
                <span className="truncate">{nodes.data?.find((n) => n.id === nodeId)?.name ?? "No concept"}</span>
                <Progress value={v.max ? (v.earned / v.max) * 100 : 0} aria-label="Score" />
                <span className="text-right font-mono tabular">{v.max ? Math.round((v.earned / v.max) * 100) : 0}%</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <ol className="grid gap-3">
        {questions.map((q, i) => {
          const row = rows.get(q.id);
          const est = estimates[q.id];
          const wrong = row && (row.outcome === "incorrect" || row.outcome === "partial" || row.outcome === "unanswered");
          return (
            <li key={q.id} className="grid gap-2 rounded-lg border border-border bg-surface p-4">
              <div className="flex items-start gap-2">
                <span className="font-mono text-[12px] text-muted-foreground tabular">{i + 1}.</span>
                <div className="min-w-0 flex-1 text-[14px]">
                  <RichAnswer text={q.prompt} citations={[]} />
                </div>
                <OutcomeBadge row={row} points={q.points} />
              </div>
              <p className="text-[12.5px] text-muted-foreground">
                Your answer: <span className="text-foreground">{describeResponse(q, row?.response)}</span>
              </p>
              {row?.feedback ? <p className="text-[12.5px] text-muted-foreground">{row.feedback}</p> : null}
              {q.explanation ? (
                <details className="text-[12.5px]">
                  <summary className="cursor-pointer text-muted-foreground">Explanation</summary>
                  <RichAnswer text={q.explanation} citations={[]} />
                </details>
              ) : null}
              {q.kind === "free_response" && row && row.response.text ? (
                <div className="grid gap-2 border-t border-border pt-2">
                  {q.answer.model_answer ? (
                    <div className="text-[12.5px]">
                      <p className="font-medium">Model answer</p>
                      <RichAnswer text={q.answer.model_answer} citations={[]} />
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                    <span className="text-muted-foreground">Assess yourself:</span>
                    {[0, 0.5, 1].map((f) => (
                      <Button key={f} size="sm" variant={row.outcome === "self_assessed" && row.points_awarded === q.points * f ? "subtle" : "ghost"} onClick={() => void assess(q, row, q.points * f, "self_assessed", "Self-assessed.")}>
                        {f === 0 ? "Missed it" : f === 0.5 ? "Partly" : "Got it"}
                      </Button>
                    ))}
                    {aiReady ? (
                      <Button size="sm" variant="secondary" disabled={est === "loading"} onClick={() => void estimate(q, row)}>
                        <Bot /> {est === "loading" ? "Estimating…" : "AI estimate"}
                      </Button>
                    ) : null}
                  </div>
                  {est && est !== "loading" ? (
                    <div className="grid gap-1 rounded-md border border-info/40 bg-info/10 p-3 text-[12.5px]">
                      <p className="font-medium">
                        AI estimate (not an official grade): <span className="font-mono tabular">{Math.round(est.score_percent)}%</span>
                      </p>
                      {est.covered.length ? <p>Covered: {est.covered.join("; ")}</p> : null}
                      {est.missing.length ? <p>Missing: {est.missing.join("; ")}</p> : null}
                      <p className="text-muted-foreground">{est.feedback}</p>
                      <Button size="sm" variant="secondary" className="w-fit" onClick={() => void assess(q, row, Math.round(q.points * est.score_percent) / 100, "ai_estimated", `AI estimate: ${est.feedback}`.slice(0, 4000))}>
                        Use this estimate as the score
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
              {wrong ? (
                logged.has(q.id) ? (
                  <p className="flex items-center gap-1 text-[12px] text-muted-foreground">
                    <NotebookPen className="size-3" /> In your mistake journal
                  </p>
                ) : (
                  <Button size="sm" variant="ghost" className="w-fit" onClick={() => setLogFor({ question: q, answer: row })}>
                    <NotebookPen /> Add to mistake journal
                  </Button>
                )
              ) : null}
            </li>
          );
        })}
      </ol>
      <MistakeDialog
        open={Boolean(logFor)}
        onClose={() => setLogFor(null)}
        mistake={null}
        defaults={
          logFor
            ? ({
                course_id: set.course_id,
                node_id: logFor.question.node_id,
                question_id: logFor.question.id,
                source: "practice",
                description: `${logFor.question.prompt.slice(0, 300)}\nMy answer: ${describeResponse(logFor.question, logFor.answer.response)}`.slice(0, 4000),
                correction: logFor.question.explanation,
              } satisfies Partial<Mistake>)
            : undefined
        }
      />
    </div>
  );
}

function OutcomeBadge({ row, points }: { row: QuestionAttempt | undefined; points: number }) {
  if (!row) return <Badge variant="neutral">—</Badge>;
  const pts = row.points_awarded == null ? "" : ` · ${row.points_awarded}/${points}`;
  switch (row.outcome) {
    case "correct":
      return <Badge variant="success">Correct{pts}</Badge>;
    case "partial":
      return <Badge variant="warning">Partial{pts}</Badge>;
    case "pending":
      return <Badge variant="info">To assess</Badge>;
    case "self_assessed":
      return <Badge variant="neutral">Self-assessed{pts}</Badge>;
    case "ai_estimated":
      return <Badge variant="info">AI estimate{pts}</Badge>;
    case "unanswered":
      return <Badge variant="danger">Unanswered</Badge>;
    default:
      return <Badge variant="danger">Incorrect{pts}</Badge>;
  }
}

export function describeResponse(q: Question, r: QuestionResponse | undefined): string {
  if (!r) return "—";
  if (q.kind === "true_false") return r.truth == null ? "—" : r.truth ? "True" : "False";
  if (q.kind === "single_choice" || q.kind === "multiple_choice") return (r.choice_ids ?? []).map((id) => q.choices.find((c) => c.id === id)?.text ?? id).join(", ") || "—";
  if (q.kind === "numeric") return r.value == null ? "—" : `${r.value}${q.answer.unit ? ` ${q.answer.unit}` : ""}`;
  return r.text?.trim() || "—";
}
