"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { isMac } from "@/lib/utils";

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const mod = isMac() ? "⌘" : "Ctrl";
  const rows: [string, string[]][] = [
    ["Command palette", [mod, "K"]],
    ["Toggle sidebar", [mod, "\\"]],
    ["New course", ["C"]],
    ["Go to Overview", ["G", "O"]],
    ["Go to My Courses", ["G", "C"]],
    ["Go to Semesters", ["G", "S"]],
    ["Go to Settings", ["G", ","]],
    ["Show shortcuts", ["?"]],
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Single-key shortcuts are disabled while you type in a field.</DialogDescription>
        </DialogHeader>
        <dl className="divide-y divide-border">
          {rows.map(([label, keys]) => (
            <div key={label} className="flex items-center justify-between py-2.5 text-[13px]">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="flex gap-1">
                {keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
