"use client";
import * as React from "react";
import { AlertDialog as AD } from "radix-ui";
import { buttonVariants } from "./button";
import { cn } from "@/lib/utils";

/** Confirmation dialog for destructive or irreversible actions. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  destructive,
  onConfirm,
  confirmDisabled,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  /** Return `false` to keep the dialog open. */
  onConfirm: () => void | boolean | Promise<void | boolean>;
  confirmDisabled?: boolean;
  children?: React.ReactNode;
}) {
  const [busy, setBusy] = React.useState(false);
  return (
    <AD.Root open={open} onOpenChange={onOpenChange}>
      <AD.Portal>
        <AD.Overlay data-slot="overlay" className="fixed inset-0 z-50 bg-[var(--overlay)]" />
        <AD.Content
          data-slot="content"
          className="fixed top-1/2 left-1/2 z-50 grid w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-lg border border-border bg-surface p-6 shadow-lg"
        >
          <div className="grid gap-1.5">
            <AD.Title className="text-base font-semibold">{title}</AD.Title>
            <AD.Description className="text-sm text-muted-foreground">{description}</AD.Description>
          </div>
          {children}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AD.Cancel className={buttonVariants({ variant: "secondary" })}>Cancel</AD.Cancel>
            <AD.Action
              className={cn(buttonVariants({ variant: destructive ? "danger" : "primary" }))}
              disabled={confirmDisabled || busy}
              onClick={(e) => {
                e.preventDefault();
                setBusy(true);
                void Promise.resolve(onConfirm())
                  .then((result) => {
                    if (result !== false) onOpenChange(false);
                  })
                  .catch(() => undefined)
                  .finally(() => setBusy(false));
              }}
            >
              {confirmLabel}
            </AD.Action>
          </div>
        </AD.Content>
      </AD.Portal>
    </AD.Root>
  );
}
