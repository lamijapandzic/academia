import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { AI_MODEL, EXTRACTION_SYSTEM, FALLBACK_BETA, aiErrorResponse, anthropic, authorizeAi } from "@/lib/ai/server";
import { syllabusExtractionSchema, timetableExtractionSchema } from "@/lib/domain/ai-import";

const MAX_FILE_BASE64 = 14_000_000; // ≈ 10 MB file

const bodySchema = z
  .object({
    kind: z.enum(["syllabus", "timetable"]),
    text: z.string().max(100_000).optional(),
    file: z
      .object({
        media_type: z.enum(["application/pdf", "image/png", "image/jpeg", "image/webp"]),
        data: z.string().max(MAX_FILE_BASE64).regex(/^[A-Za-z0-9+/=]+$/, "base64"),
      })
      .optional(),
    term: z.object({ start_date: z.string().max(10), end_date: z.string().max(10) }).nullable().optional(),
    course_hints: z.array(z.string().max(160)).max(40).optional(),
  })
  .refine((b) => Boolean(b.text?.trim()) !== Boolean(b.file), "Send either text or one file");

/** Reads a syllabus or timetable and returns a structured proposal for the student to review. Nothing is saved here. */
export async function POST(request: NextRequest) {
  const access = await authorizeAi(request);
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { kind, text, file, term, course_hints } = parsed.data;

  const schema = kind === "syllabus" ? syllabusExtractionSchema : timetableExtractionSchema;
  const task =
    kind === "syllabus"
      ? "Extract the course details, instructors, assessment plan (with weights), weekly sessions and topic schedule from this syllabus."
      : `Extract every weekly class session from this timetable. For course_hint use the course code if shown, otherwise its name.${course_hints?.length ? ` The student's courses are: ${course_hints.join("; ")}.` : ""}`;
  const termLine = term ? `The academic term runs from ${term.start_date} to ${term.end_date}.` : "The academic term dates are unknown.";

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (file) {
    content.push(
      file.media_type === "application/pdf"
        ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: file.data } }
        : { type: "image", source: { type: "base64", media_type: file.media_type, data: file.data } },
    );
  }
  content.push({ type: "text", text: `${task}\n${termLine}${text ? `\n\n<document>\n${text.replace(/<\/?document>/gi, "")}\n</document>` : ""}` });

  try {
    const res = await anthropic().beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
      system: EXTRACTION_SYSTEM,
      messages: [{ role: "user", content }],
    });
    if (res.stop_reason === "refusal") return NextResponse.json({ error: "The AI declined to read this document." }, { status: 422 });
    if (res.stop_reason === "max_tokens") return NextResponse.json({ error: "The document is too long to extract in one go. Try a shorter section." }, { status: 422 });
    // Re-validate on our side: the proposal must satisfy the same schema the UI relies on.
    const checked = schema.safeParse(res.parsed_output);
    if (!checked.success) return NextResponse.json({ error: "The AI's answer didn't match the expected format. Try again or enter the details manually." }, { status: 422 });
    return NextResponse.json({
      data: checked.data,
      model: res.model,
      usage: { input_tokens: res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0), output_tokens: res.usage.output_tokens },
    });
  } catch (err) {
    const e = aiErrorResponse(err);
    return NextResponse.json({ error: e.error }, { status: e.status });
  }
}
