import { DataProvider } from "@/lib/data/provider";
import { ShellSkeleton } from "@/components/shell/shell-skeleton";

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <DataProvider fallback={<ShellSkeleton />}>{children}</DataProvider>;
}
