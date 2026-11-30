import type { DocumentKind, LibraryDocument } from "./types";

/** File types the library accepts (mirrors the storage bucket's allow-list). */
export const ACCEPTED_DOCUMENT_TYPES: Record<string, string> = {
  "application/pdf": "PDF",
  "image/png": "PNG image",
  "image/jpeg": "JPEG image",
  "image/webp": "WebP image",
  "text/plain": "Text",
  "text/markdown": "Markdown",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "PowerPoint",
  "audio/webm": "Audio",
  "audio/ogg": "Audio",
  "audio/mp4": "Audio",
  "audio/mpeg": "Audio",
};

const EXTENSION_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  txt: "text/plain",
  md: "text/markdown",
  markdown: "text/markdown",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  webm: "audio/webm",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  mp3: "audio/mpeg",
};

/** Browsers often report "" (or a generic type) for .md files; fall back to the extension. */
export function documentMimeType(fileName: string, reported: string): string | null {
  // Recorders report e.g. "audio/webm;codecs=opus"; compare the base type.
  const base = reported.split(";")[0]!.trim();
  if (base && ACCEPTED_DOCUMENT_TYPES[base]) return base;
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  return EXTENSION_TYPES[ext] ?? null;
}

/** Storage-safe file name: no path separators or control characters, sane length, keeps the extension. */
export function safeFileName(name: string): string {
  const base = name.normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const cleaned = base
    .replace(/[^A-Za-z0-9._ -]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+/, "")
    .slice(-120);
  return cleaned || "file";
}

/** Title suggested from a file name: "lecture_03-kinematics.pdf" → "Lecture 03 kinematics". */
export function titleFromFileName(name: string): string {
  const stem = name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return (stem.charAt(0).toUpperCase() + stem.slice(1)).slice(0, 200) || "Untitled document";
}

const KIND_HINTS: [RegExp, DocumentKind][] = [
  [/syllab/i, "syllabus"],
  [/\b(exam|midterm|final|quiz)\b/i, "exam"],
  [/\b(lecture|lec|slides?|week)\b/i, "lecture"],
  [/\b(homework|hw|assignment|problem set|pset)\d*\b/i, "assignment"],
  [/\b(textbook|book|chapter|ch)\b/i, "textbook"],
  [/\b(paper|article|journal)\b/i, "paper"],
  [/\bnotes?\b/i, "notes"],
];

export function guessDocumentKind(name: string): DocumentKind {
  const text = name.replace(/[_.-]+/g, " ");
  return KIND_HINTS.find(([re]) => re.test(text))?.[1] ?? "other";
}

export type Viewer = "pdf" | "image" | "text" | "audio" | "download";
export function viewerFor(mime: string | null): Viewer {
  if (mime?.startsWith("audio/")) return "audio";
  if (mime === "application/pdf") return "pdf";
  if (mime?.startsWith("image/")) return "image";
  if (mime === "text/plain" || mime === "text/markdown") return "text";
  return "download";
}

export function formatBytes(bytes: number | null): string {
  if (bytes == null) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Collapses whitespace and caps extracted text so it fits the database column. */
export function normaliseExtractedText(text: string, max = 400000): string {
  // Form feeds (\f) mark PDF page breaks and are kept so answers can cite pages.
  return text
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim()
    .slice(0, max);
}

/** Page break marker inserted between PDF pages during extraction. */
export const PAGE_BREAK = "\f";

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  lecture: "Lecture",
  textbook: "Textbook",
  syllabus: "Syllabus",
  assignment: "Assignment",
  exam: "Exam",
  notes: "Notes",
  paper: "Paper",
  recording: "Recording",
  other: "Other",
};

export function isProcessing(d: LibraryDocument): boolean {
  return d.status === "uploading" || d.status === "processing";
}
