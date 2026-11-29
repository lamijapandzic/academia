import * as React from "react";
import { Label } from "./label";
import { cn } from "@/lib/utils";

/** Form field wrapper: label, control, optional hint and accessible error. */
/**
 * Lets composite controls (e.g. Select inside a react-hook-form Controller) find
 * the id and descriptions of the Field around them, so the label still names them.
 */
export const FieldControlContext = React.createContext<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>({});

export function Field({
  id,
  label,
  hint,
  error,
  optional,
  className,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const child = React.isValidElement<Record<string, unknown>>(children)
    ? React.cloneElement(children, {
        id,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
      })
    : children;
  return (
    <FieldControlContext.Provider value={{ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined }}>
      <div className={cn("grid gap-1.5", className)}>
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor={id}>{label}</Label>
          {optional ? <span className="text-subtle-foreground text-xs">Optional</span> : null}
        </div>
        {child}
        {hint && !error ? (
          <p id={hintId} className="text-muted-foreground text-xs">
            {hint}
          </p>
        ) : null}
        {error ? (
          <p id={errorId} role="alert" className="text-danger text-xs">
            {error}
          </p>
        ) : null}
      </div>
    </FieldControlContext.Provider>
  );
}
