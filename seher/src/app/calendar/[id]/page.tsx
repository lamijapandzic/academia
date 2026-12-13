import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EVENT_CONTENT } from "@/content/events";
import { EventDetail } from "@/components/event-detail";
import { EVENTS, eventDef } from "@/lib/domain/events";

export const dynamicParams = false;

export function generateStaticParams() {
  return EVENTS.map((e) => ({ id: e.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const def = eventDef(id);
  return { title: def ? EVENT_CONTENT[def.id].name.bs : undefined };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const def = eventDef(id);
  if (!def) notFound();
  return <EventDetail id={def.id} />;
}
