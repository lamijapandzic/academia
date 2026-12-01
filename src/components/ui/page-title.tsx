"use client";

import { findNavItem, ALL_NAV_ITEMS } from "@/lib/navigation";
import { TITLE_ALIASES, type MessageKey } from "@/lib/i18n/messages";
import { useT } from "@/lib/i18n/use-i18n";

const BY_LABEL = new Map(ALL_NAV_ITEMS.map((i) => [i.label, i.id]));

/** Translates a module page title (its English navigation label) into the interface language. */
export function PageTitle({ title }: { title: string }) {
  const t = useT();
  const id = BY_LABEL.get(title) ?? TITLE_ALIASES[title];
  return <>{id && findNavItem(id) ? t(`nav.${id}` as MessageKey) : title}</>;
}
