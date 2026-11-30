import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AI_MODEL, FALLBACK_BETA, aiErrorResponse, anthropic, authorizeAi, sourcesBlock, systemPrompt } from "@/lib/ai/server";

const bodySchema = z.object({
  mode: z.enum(["tutor", "hint", "studio"]),
  course: z.object({ name: z.string().max(160), code: z.string().max(40).nullable() }).nullable(),
  sources: z
    .array(z.object({ n: z.number().int().min(1).max(20), title: z.string().max(200), page: z.number().int().min(1).max(10000).nullable(), text: z.string().max(3000) }))
    .max(12),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(12000) }))
    .min(1)
    .max(40)
    .refine((m) => m[m.length - 1]!.role === "user", "The last message must be the student's question"),
});

/**
 * Grounded tutor chat. The browser selects the relevant excerpts (retrieval
 * runs where the data lives) and sends only those; the answer streams back as
 * server-sent events: {type:"text"} deltas, then {type:"done"} with usage, or
 * {type:"error"} / {type:"refusal"}.
 */
export async function POST(request: NextRequest) {
  const access = await authorizeAi(request);
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { mode, course, sources, messages } = parsed.data;
  const totalChars = sources.reduce((s, x) => s + x.text.length, 0) + messages.reduce((s, m) => s + m.content.length, 0);
  if (totalChars > 120_000) return NextResponse.json({ error: "This conversation is too long. Start a new one." }, { status: 413 });

  const last = messages[messages.length - 1]!;
  const history = messages.slice(0, -1).map((m) => ({ role: m.role, content: m.content }));

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
      try {
        const s = anthropic().beta.messages.stream(
          {
            model: AI_MODEL,
            max_tokens: 8000,
            betas: [FALLBACK_BETA],
            fallbacks: "default",
            output_config: { effort: "medium" },
            system: [{ type: "text", text: systemPrompt(mode, course), cache_control: { type: "ephemeral" } }],
            messages: [...history, { role: "user", content: `${sourcesBlock(sources)}\n\n<question>\n${last.content}\n</question>` }],
          },
          { signal: request.signal },
        );
        for await (const event of s) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") send({ type: "text", text: event.delta.text });
        }
        const final = await s.finalMessage();
        if (final.stop_reason === "refusal") send({ type: "refusal", message: "The AI declined to answer this request." });
        send({
          type: "done",
          model: final.model,
          stop_reason: final.stop_reason,
          usage: { input_tokens: final.usage.input_tokens + (final.usage.cache_read_input_tokens ?? 0) + (final.usage.cache_creation_input_tokens ?? 0), output_tokens: final.usage.output_tokens },
        });
      } catch (err) {
        if (!request.signal.aborted) send({ type: "error", error: aiErrorResponse(err).error });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
