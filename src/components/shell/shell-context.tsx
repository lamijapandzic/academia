"use client";

import * as React from "react";

export interface ShellActions {
  openPalette: () => void;
  openCourseDialog: (opts?: { semesterId?: string | null }) => void;
  openSemesterDialog: () => void;
  openShortcuts: () => void;
  toggleSidebar: () => void;
}

export const ShellContext = React.createContext<ShellActions | null>(null);

export function useShell(): ShellActions {
  const ctx = React.useContext(ShellContext);
  if (!ctx) throw new Error("useShell must be used inside the app shell");
  return ctx;
}
