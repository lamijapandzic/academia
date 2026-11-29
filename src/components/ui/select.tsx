"use client";
import * as React from "react";
import { Select as SelectPrimitive } from "radix-ui";
import { Check, ChevronsUpDown } from "lucide-react";
import { FieldControlContext } from "@/components/ui/field";
import { cn } from "@/lib/utils";

type TriggerA11y = { id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean };
const TriggerA11yContext = React.createContext<TriggerA11y>({});

/**
 * Select root. `Field` passes `id` and `aria-*` to its child; Radix's Root
 * ignores them, so they are forwarded to the trigger (the focusable element the
 * label points at).
 */
function Select({
  id,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Root> & TriggerA11y) {
  const a11y = React.useMemo(() => ({ id, "aria-describedby": describedBy, "aria-invalid": invalid }), [id, describedBy, invalid]);
  return (
    <TriggerA11yContext.Provider value={a11y}>
      <SelectPrimitive.Root {...props} />
    </TriggerA11yContext.Provider>
  );
}
const SelectValue = SelectPrimitive.Value;

function SelectTrigger({ className, children, ...props }: React.ComponentProps<typeof SelectPrimitive.Trigger>) {
  const own = React.useContext(TriggerA11yContext);
  const field = React.useContext(FieldControlContext);
  const a11y = own.id ? own : field;
  return (
    <SelectPrimitive.Trigger
      id={a11y.id}
      aria-describedby={a11y["aria-describedby"]}
      aria-invalid={a11y["aria-invalid"]}
      className={cn(
        "border-input bg-surface focus-visible:border-primary/60 focus-visible:ring-ring/40 data-[placeholder]:text-subtle-foreground aria-invalid:border-danger/70 flex h-9 w-full items-center justify-between gap-2 rounded-md border px-3 text-sm shadow-xs transition-[border-color,box-shadow] outline-none focus-visible:ring-[3px] [&>span]:truncate",
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronsUpDown className="text-subtle-foreground size-3.5 shrink-0" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({ className, children, position = "popper", ...props }: React.ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        position={position}
        sideOffset={4}
        className={cn(
          "border-border bg-surface animate-scale-in z-50 max-h-[min(var(--radix-select-content-available-height),320px)] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border p-1 shadow-lg",
          className,
        )}
        {...props}
      >
        <SelectPrimitive.Viewport className="scrollbar-thin">{children}</SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

function SelectItem({ className, children, ...props }: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      className={cn(
        "data-[highlighted]:bg-surface-2 relative flex h-8 cursor-default items-center rounded-md pr-8 pl-2 text-[13px] outline-none select-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="absolute right-2">
        <Check className="size-3.5" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}

export { Select, SelectValue, SelectTrigger, SelectContent, SelectItem };
