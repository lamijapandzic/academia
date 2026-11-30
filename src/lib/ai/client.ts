"use client";

import { useQuery } from "@tanstack/react-query";
import type { AiMode } from "@/lib/domain/types";

export interface AiStatus {
  configured: boolean;
  model: string;
  requiresAccount: boolean;
}

export function useAiStatus() {
  return useQuery({
    queryKey: ["ai-status"],
    queryFn: async (): Promise<AiStatus> => {
      const res = await fetch("/api/ai/status");
      if (!res.ok) return { configured: false, model: "", requiresAccount: false };
      return (await res.json()) as AiStatus;
    },
    staleTime: 5 * 60_000,
  });
}

export interface ChatRequest {
  mode: AiMode;
  course: { name: string; code: string | null } | null;
  sources: { n: number; title: string; page: number | null; text: string }[];
  messages: { role: "user" | "assistant"; content: string }[];
}

export interface ChatResult {
  text: string;
  model: string | null;
  usage: { input_tokens: number; output_tokens: number } | null;
  refused: boolean;
}

/** Streams a tutor answer; `onText` receives the accumulated text as it arrives. */
export async function streamChat(body: ChatRequest, onText: (text: string) => void, signal?: AbortSignal): Promise<ChatResult> {
  const res = await fetch("/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  if (!res.ok || !res.body) {
    const err = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(err?.error ?? `The AI request failed (${res.status}).`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const result: ChatResult = { text: "", model: null, usage: null, refused: false };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf("\n\n")) !== -1) {
      const frame = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const line = frame.split("\n").find((l) => l.startsWith("data: "));
      if (!line) continue;
      const event = JSON.parse(line.slice(6)) as
        | { type: "text"; text: string }
        | { type: "done"; model: string; usage: ChatResult["usage"] }
        | { type: "refusal"; message: string }
        | { type: "error"; error: string };
      if (event.type === "text") {
        result.text += event.text;
        onText(result.text);
      } else if (event.type === "done") {
        result.model = event.model;
        result.usage = event.usage;
      } else if (event.type === "refusal") {
        result.refused = true;
      } else if (event.type === "error") {
        throw new Error(event.error);
      }
    }
  }
  return result;
}

export async function extractWithAi<T>(body: {
  kind: "syllabus" | "timetable";
  text?: string;
  file?: { media_type: string; data: string };
  term?: { start_date: string; end_date: string } | null;
  course_hints?: string[];
}): Promise<{ data: T; model: string; usage: { input_tokens: number; output_tokens: number } }> {
  const res = await fetch("/api/ai/extract", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => null)) as { error?: string; data?: T; model?: string; usage?: { input_tokens: number; output_tokens: number } } | null;
  if (!res.ok || !json?.data) throw new Error(json?.error ?? `The AI request failed (${res.status}).`);
  return { data: json.data, model: json.model ?? "", usage: json.usage ?? { input_tokens: 0, output_tokens: 0 } };
}

export function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(new Error("Couldn't read the file"));
    reader.readAsDataURL(file);
  });
}

async function postJson<T>(url: string, body: unknown): Promise<{ data: T; model: string; usage: { input_tokens: number; output_tokens: number } }> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => null)) as { error?: string; data?: T; model?: string; usage?: { input_tokens: number; output_tokens: number } } | null;
  if (!res.ok || !json?.data) throw new Error(json?.error ?? `The AI request failed (${res.status}).`);
  return { data: json.data, model: json.model ?? "", usage: json.usage ?? { input_tokens: 0, output_tokens: 0 } };
}

export function generateWithAi<T>(body: { kind: "flashcards" | "questions"; title: string; text: string; count: number; style?: "basic" | "cloze" | "mixed" }) {
  return postJson<T>("/api/ai/generate", body);
}

export function estimateAnswer<T>(body: { prompt: string; model_answer?: string; rubric?: string[]; response: string }) {
  return postJson<T>("/api/ai/estimate", body);
}

export function adviceWithAi<T>(body: { kind: "briefing" | "plan" | "writing" | "lecture"; facts: string }) {
  return postJson<T>("/api/ai/advice", body);
}
