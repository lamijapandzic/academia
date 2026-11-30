"use client";

import type * as PdfJs from "pdfjs-dist";

let loader: Promise<typeof PdfJs> | null = null;

/** Loads PDF.js on demand (it's large) and points it at its bundled worker. */
export function loadPdfJs(): Promise<typeof PdfJs> {
  loader ??= import("pdfjs-dist").then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    return pdfjs;
  });
  return loader;
}

/**
 * Extracts the text layer of a PDF in the browser (no upload to any service).
 * Scanned PDFs without a text layer return an empty string.
 */
export async function extractPdfText(data: ArrayBuffer, maxChars = 400000): Promise<{ text: string; pages: number }> {
  const pdfjs = await loadPdfJs();
  const task = pdfjs.getDocument({ data: new Uint8Array(data) });
  const doc = await task.promise;
  const parts: string[] = [];
  let length = 0;
  try {
    for (let i = 1; i <= doc.numPages && length < maxChars; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let line = "";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        line += item.str;
        if (item.hasEOL) line += "\n";
        else if (item.str && !line.endsWith(" ")) line += " ";
      }
      parts.push(line.trim());
      length += line.length;
      page.cleanup();
    }
    return { text: parts.join("\n\f\n"), pages: doc.numPages };
  } finally {
    await task.destroy();
  }
}
