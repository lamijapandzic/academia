"use client";

import * as React from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { qk, errorMessage } from "@/lib/data/hooks";
import { useRepository } from "@/lib/data/provider";
import { resizeImage } from "@/lib/image";
import { useQueryClient } from "@tanstack/react-query";

export function AvatarUpload({ src, name }: { src?: string | null; name?: string | null }) {
  const repo = useRepository();
  const qc = useQueryClient();
  const input = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const blob = await resizeImage(file);
      await repo.uploadAvatar(blob);
      await qc.invalidateQueries({ queryKey: qk.profile });
      toast.success("Profile picture updated");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="flex items-center gap-4">
      <Avatar src={src} name={name} className="size-14 text-base" />
      <div className="grid gap-1">
        <Button variant="secondary" size="sm" onClick={() => input.current?.click()} disabled={busy}>
          <Upload /> {busy ? "Uploading…" : "Upload picture"}
        </Button>
        <p className="text-[11.5px] text-subtle-foreground">PNG, JPEG or WebP. Cropped to a square.</p>
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-label="Profile picture" onChange={(e) => void onFile(e.target.files?.[0])} />
    </div>
  );
}
