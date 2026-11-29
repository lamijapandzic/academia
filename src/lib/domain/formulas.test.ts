import { describe, expect, it } from "vitest";
import { completeVariables, latexBraceError, mergeVariables, suggestVariables } from "./formulas";
import { documentMimeType, guessDocumentKind, normaliseExtractedText, safeFileName, titleFromFileName, viewerFor } from "./documents";

describe("formula variables", () => {
  it("suggests letters, subscripts and Greek symbols, skipping commands, units and differentials", () => {
    expect(suggestVariables("x(t) = x_0 + v_{max} t + \\frac{1}{2} a t^2")).toEqual(["x", "t", "x_0", "v_{max}", "a"]);
    expect(suggestVariables("\\omega = 2\\pi f \; \\text{rad/s}")).toEqual(["\\omega", "\\pi", "f"]);
    expect(suggestVariables("v = \\frac{dx}{dt}")).toEqual(["v", "x", "t"]);
    expect(suggestVariables("N(t) = N_0 e^{-\\lambda t}")).toEqual(["N", "t", "N_0", "\\lambda"]);
  });
  it("merges without overwriting and drops incomplete rows", () => {
    const merged = mergeVariables([{ symbol: "F", meaning: "force", unit: "N" }], ["F", "m"]);
    expect(merged).toEqual([
      { symbol: "F", meaning: "force", unit: "N" },
      { symbol: "m", meaning: "", unit: null },
    ]);
    expect(completeVariables(merged)).toEqual([{ symbol: "F", meaning: "force", unit: "N" }]);
  });
  it("finds unbalanced braces, ignoring escaped ones", () => {
    expect(latexBraceError("\\frac{a}{b}")).toBeNull();
    expect(latexBraceError("\\frac{a}{b")).toMatch(/1 opening brace/);
    expect(latexBraceError("a}")).toMatch(/closing brace/);
    expect(latexBraceError("\\{ x \\}")).toBeNull();
  });
});

describe("documents", () => {
  it("cleans file names", () => {
    expect(safeFileName("../Predavanje 3: Čvrstoća.pdf")).toBe("Predavanje-3-Cvrstoca.pdf");
    expect(safeFileName("///")).toBe("file");
  });
  it("derives titles and kinds", () => {
    expect(titleFromFileName("lecture_03-kinematics.pdf")).toBe("Lecture 03 kinematics");
    expect(guessDocumentKind("MATH101_Syllabus_2026.pdf")).toBe("syllabus");
    expect(guessDocumentKind("midterm-2025.pdf")).toBe("exam");
    expect(guessDocumentKind("hw3.pdf")).toBe("assignment");
    expect(guessDocumentKind("photo.png")).toBe("other");
  });
  it("detects MIME types from extensions and picks a viewer", () => {
    expect(documentMimeType("notes.md", "")).toBe("text/markdown");
    expect(documentMimeType("x.exe", "application/x-msdownload")).toBeNull();
    expect(viewerFor("application/pdf")).toBe("pdf");
    expect(viewerFor("image/png")).toBe("image");
    expect(viewerFor("application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toBe("download");
  });
  it("normalises extracted text", () => {
    expect(normaliseExtractedText("a  \t b\n\n\n c\u0000", 100)).toBe("a b\nc");
  });
});
