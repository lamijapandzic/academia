import * as React from "react";

export function AuthHeading({ title, description }: { title: string; description?: React.ReactNode }) {
  return (
    <div className="mb-7 grid gap-1.5">
      <h1 className="text-[24px] font-semibold tracking-[-0.025em]">{title}</h1>
      {description ? <p className="text-[14px] text-muted-foreground">{description}</p> : null}
    </div>
  );
}

export function AuthDivider({ label = "or" }: { label?: string }) {
  return (
    <div className="my-5 flex items-center gap-3 text-[11.5px] text-subtle-foreground">
      <span className="h-px flex-1 bg-border" />
      {label}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}
