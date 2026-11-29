import type { FormulaVariable } from "./types";

const LATEX_COMMANDS = new Set([
  "frac", "dfrac", "tfrac", "sqrt", "sum", "prod", "int", "iint", "oint", "lim", "log", "ln", "exp", "sin", "cos", "tan", "cot", "sec", "csc",
  "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "left", "right", "cdot", "times", "div", "pm", "mp", "leq", "geq", "neq", "approx",
  "equiv", "propto", "infty", "partial", "nabla", "vec", "hat", "bar", "dot", "ddot", "overline", "underline", "mathrm", "mathbf", "text",
  "operatorname", "quad", "qquad", "to", "rightarrow", "leftarrow", "Rightarrow", "iff", "forall", "exists", "in", "notin", "subset", "cup", "cap",
  "max", "min", "det", "mod", "binom", "begin", "end", "displaystyle", "circ", "degree", "prime", "ldots", "cdots", "dots", "mathcal", "boldsymbol",
]);

/** Greek letter names that are usually variables (\omega, \Delta…). */
const GREEK = new Set([
  "alpha", "beta", "gamma", "delta", "epsilon", "varepsilon", "zeta", "eta", "theta", "vartheta", "iota", "kappa", "lambda", "mu", "nu", "xi",
  "pi", "rho", "sigma", "tau", "upsilon", "phi", "varphi", "chi", "psi", "omega", "Gamma", "Delta", "Theta", "Lambda", "Xi", "Pi", "Sigma",
  "Phi", "Psi", "Omega",
]);

/**
 * Symbols that look like variables in a LaTeX formula, in order of first
 * appearance: single letters (with simple subscripts like v_0 or v_{max}) and
 * Greek letters. Used to pre-fill the variable table; the student confirms.
 */
export function suggestVariables(latex: string): string[] {
  const out: string[] = [];
  const add = (s: string) => {
    if (!out.includes(s)) out.push(s);
  };
  // Remove \text{…}, \mathrm{…} and \operatorname{…} contents (units and words, not variables).
  const src = latex.replace(/\\(?:text|mathrm|operatorname|begin|end)\s*\{[^{}]*\}/g, " ");
  const re = /\\([A-Za-z]+)|([A-Za-z])(?:_(\{[A-Za-z0-9,]+\}|[A-Za-z0-9]))?/g;
  for (const m of src.matchAll(re)) {
    if (m[1]) {
      if (GREEK.has(m[1])) add(`\\${m[1]}`);
      else if (!LATEX_COMMANDS.has(m[1])) continue;
      continue;
    }
    const letter = m[2]!;
    const sub = m[3] ? `_${m[3]}` : "";
    // Skip "d" in derivatives like dx/dt and "e" when used as Euler's number in e^{…}.
    const after = src.slice((m.index ?? 0) + m[0].length);
    if (letter === "d" && !sub && /^[A-Za-z\\]/.test(after)) continue;
    if (letter === "e" && !sub && after.startsWith("^")) continue;
    add(letter + sub);
  }
  return out.slice(0, 40);
}

/** Merges suggested symbols into an existing variable table without losing what the student typed. */
export function mergeVariables(existing: FormulaVariable[], symbols: string[]): FormulaVariable[] {
  const have = new Set(existing.map((v) => v.symbol));
  return [...existing, ...symbols.filter((s) => !have.has(s)).map((symbol) => ({ symbol, meaning: "", unit: null }))];
}

/** Variables with a symbol and a meaning (rows left blank are dropped on save). */
export function completeVariables(vars: FormulaVariable[]): FormulaVariable[] {
  return vars
    .map((v) => ({ symbol: v.symbol.trim(), meaning: v.meaning.trim(), unit: v.unit?.trim() || null }))
    .filter((v) => v.symbol && v.meaning);
}

/** Balanced-brace check — catches the most common typing mistake before KaTeX does. */
export function latexBraceError(latex: string): string | null {
  let depth = 0;
  for (let i = 0; i < latex.length; i++) {
    const c = latex[i];
    if (c === "\\") {
      i++;
      continue;
    }
    if (c === "{") depth++;
    if (c === "}") depth--;
    if (depth < 0) return "There is a closing brace } without a matching {.";
  }
  return depth > 0 ? `${depth} opening brace${depth === 1 ? "" : "s"} { not closed.` : null;
}
