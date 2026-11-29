"use client";

import * as React from "react";
import { useGradeBook } from "@/lib/workspace/use-grade-book";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cumulativeSummary, honorsFor, standingFor, termSummary, type RecordOptions } from "./academic-record";
import { buildAttempts } from "./record-builder";
import { rulesFor } from "./registry";

/** University-aware academic record for the signed-in student (null rules = general mode). */
export function useAcademicRecord() {
  const ws = useWorkspace();
  const book = useGradeBook();
  const rules = rulesFor(ws.profile?.university_id);
  const attempts = React.useMemo(() => buildAttempts(book.summaries, ws.semesters), [book.summaries, ws.semesters]);

  const evaluate = React.useCallback(
    (opts: RecordOptions = {}) => {
      if (!rules) return null;
      const cumulative = cumulativeSummary(attempts, rules, opts);
      const official = cumulativeSummary(attempts, rules, { ...opts, includeProjected: false });
      const terms = [...ws.semesters]
        .sort((a, b) => a.start_date.localeCompare(b.start_date))
        .map((s) => {
          const term = termSummary(attempts, s.id, rules, opts);
          const upTo = cumulativeSummary(
            attempts.filter((a) => a.term_start <= s.start_date),
            rules,
            opts,
          );
          const missingCredits = attempts.some((a) => a.term_id === s.id && a.credits == null);
          return { semester: s, term, cumulativeToDate: upTo, honors: honorsFor(term, upTo, rules, missingCredits) };
        })
        .filter((t) => t.term.registeredCredits > 0 || attempts.some((a) => a.term_id === t.semester.id));
      return {
        cumulative,
        officialCumulative: official,
        terms,
        standing: standingFor(official.earnedCredits, rules),
        extraLoadEligible: rules.extraLoad && cumulative.gpa != null ? cumulative.gpa + 1e-9 >= rules.extraLoad.minCgpa : null,
      };
    },
    [attempts, rules, ws.semesters],
  );

  const current = React.useMemo(() => evaluate(), [evaluate]);
  return { rules, attempts, current, evaluate, book, isLoading: book.isLoading };
}
