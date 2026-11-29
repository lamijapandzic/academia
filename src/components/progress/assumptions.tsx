import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { RuleAssumption, UniversityRules } from "@/lib/universities/types";

/** Labels every rule Academia applies without official confirmation. */
export function AssumptionsList({ rules }: { rules: UniversityRules }) {
  if (!rules.assumptions.length) return null;
  return (
    <section aria-labelledby="assume-h" className="grid gap-2">
      <h2 id="assume-h" className="text-[12.5px] font-medium text-foreground">
        Assumptions — not confirmed by {rules.shortName}
      </h2>
      <p className="text-[12px] text-muted-foreground">
        These rules aren&apos;t stated in the official sources. Academia applies them so it can calculate, but they are not official policy.
      </p>
      <ul className="grid gap-2">
        {rules.assumptions.map((a) => (
          <li key={a.key} className="grid gap-0.5 rounded-md border border-border bg-surface px-3 py-2">
            <p className="flex flex-wrap items-center gap-2 text-[12.5px] font-medium text-foreground">
              <Badge variant="warning">Assumption</Badge>
              {a.title}
            </p>
            <p className="text-[12px] text-muted-foreground">{a.detail}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Warning shown where an unconfirmed rule changes the numbers on screen. */
export function AssumptionInUse({ assumptions, rules }: { assumptions: RuleAssumption[]; rules: UniversityRules }) {
  if (!assumptions.length) return null;
  return (
    <div role="note" className="flex items-start gap-2.5 rounded-lg border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-[12.5px]">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <div className="grid gap-0.5">
        {assumptions.map((a) => (
          <p key={a.key}>
            <span className="font-medium">Assumption, not confirmed by {rules.shortName}:</span> {a.title}. {a.detail}
          </p>
        ))}
      </div>
    </div>
  );
}
