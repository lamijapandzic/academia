/**
 * Standard formula sheets per subject area. When a catalog course is added,
 * the packs whose keywords match its title are copied into the student's
 * Formula Library for that course. These are textbook formulas (not taken from
 * any syllabus); the student can edit or delete them like any other formula.
 */
import type { FormulaVariable } from "@/lib/domain/types";

export interface PackFormula {
  name: string;
  latex: string;
  description?: string;
  variables?: FormulaVariable[];
}

export interface FormulaPack {
  id: string;
  label: string;
  /** Matched against the course title (case-insensitive). */
  match: RegExp;
  formulas: PackFormula[];
}

const v = (symbol: string, meaning: string, unit: string | null = null): FormulaVariable => ({ symbol, meaning, unit });

export const FORMULA_PACKS: FormulaPack[] = [
  {
    id: "calculus",
    label: "Calculus",
    match: /calculus|mathematical skills|advanced mathematics/i,
    formulas: [
      { name: "Definition of the derivative", latex: "f'(x) = \\lim_{h \\to 0} \\frac{f(x+h) - f(x)}{h}" },
      { name: "Power rule", latex: "\\frac{d}{dx} x^n = n x^{n-1}" },
      { name: "Product rule", latex: "(fg)' = f'g + fg'" },
      { name: "Quotient rule", latex: "\\left(\\frac{f}{g}\\right)' = \\frac{f'g - fg'}{g^2}" },
      { name: "Chain rule", latex: "\\frac{d}{dx} f(g(x)) = f'(g(x))\\, g'(x)" },
      { name: "Derivatives of exp and ln", latex: "\\frac{d}{dx} e^x = e^x, \\quad \\frac{d}{dx} \\ln x = \\frac{1}{x}" },
      { name: "Derivatives of sin and cos", latex: "\\frac{d}{dx} \\sin x = \\cos x, \\quad \\frac{d}{dx} \\cos x = -\\sin x" },
      { name: "L'Hôpital's rule", latex: "\\lim_{x \\to a} \\frac{f(x)}{g(x)} = \\lim_{x \\to a} \\frac{f'(x)}{g'(x)}", description: "For 0/0 or ∞/∞ forms." },
      { name: "Fundamental theorem of calculus", latex: "\\int_a^b f(x)\\, dx = F(b) - F(a), \\quad F' = f" },
      { name: "Power rule for integrals", latex: "\\int x^n\\, dx = \\frac{x^{n+1}}{n+1} + C, \\quad n \\neq -1" },
      { name: "Integration by parts", latex: "\\int u\\, dv = uv - \\int v\\, du" },
      { name: "Substitution", latex: "\\int f(g(x))\\, g'(x)\\, dx = \\int f(u)\\, du" },
      { name: "Taylor series", latex: "f(x) = \\sum_{n=0}^{\\infty} \\frac{f^{(n)}(a)}{n!} (x-a)^n" },
      { name: "Geometric series", latex: "\\sum_{n=0}^{\\infty} ar^n = \\frac{a}{1-r}, \\quad |r| < 1" },
      { name: "Arc length", latex: "L = \\int_a^b \\sqrt{1 + (f'(x))^2}\\, dx" },
    ],
  },
  {
    id: "linear-algebra",
    label: "Linear algebra",
    match: /linear algebra|advanced mathematics/i,
    formulas: [
      { name: "Matrix product entry", latex: "(AB)_{ij} = \\sum_{k} a_{ik} b_{kj}" },
      { name: "2×2 determinant", latex: "\\det \\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} = ad - bc" },
      { name: "2×2 inverse", latex: "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}^{-1} = \\frac{1}{ad - bc} \\begin{pmatrix} d & -b \\\\ -c & a \\end{pmatrix}" },
      { name: "Eigenvalue equation", latex: "A\\mathbf{v} = \\lambda \\mathbf{v}, \\quad \\det(A - \\lambda I) = 0" },
      { name: "Dot product", latex: "\\mathbf{a} \\cdot \\mathbf{b} = \\sum_i a_i b_i = \\|\\mathbf{a}\\| \\|\\mathbf{b}\\| \\cos \\theta" },
      { name: "Rank–nullity theorem", latex: "\\operatorname{rank}(A) + \\operatorname{nullity}(A) = n" },
      { name: "Cramer's rule", latex: "x_i = \\frac{\\det(A_i)}{\\det(A)}" },
    ],
  },
  {
    id: "differential-equations",
    label: "Differential equations",
    match: /differential equation|advanced mathematics/i,
    formulas: [
      { name: "First-order linear ODE", latex: "y' + p(x) y = q(x), \\quad \\mu(x) = e^{\\int p(x)\\, dx}", description: "Multiply by the integrating factor μ, then integrate." },
      { name: "Separable equation", latex: "\\frac{dy}{dx} = g(x) h(y) \\Rightarrow \\int \\frac{dy}{h(y)} = \\int g(x)\\, dx" },
      { name: "Characteristic equation", latex: "ay'' + by' + cy = 0 \\Rightarrow ar^2 + br + c = 0" },
      { name: "Complex roots solution", latex: "r = \\alpha \\pm i\\beta \\Rightarrow y = e^{\\alpha x}(C_1 \\cos \\beta x + C_2 \\sin \\beta x)" },
      { name: "Laplace transform", latex: "\\mathcal{L}\\{f(t)\\} = \\int_0^{\\infty} e^{-st} f(t)\\, dt" },
      { name: "Laplace of a derivative", latex: "\\mathcal{L}\\{f'\\} = sF(s) - f(0)" },
    ],
  },
  {
    id: "statistics",
    label: "Probability and statistics",
    match: /probab|statistic|econometric|quantitative|data science|business analytics|psychometric/i,
    formulas: [
      { name: "Sample mean", latex: "\\bar{x} = \\frac{1}{n} \\sum_{i=1}^{n} x_i" },
      { name: "Sample variance", latex: "s^2 = \\frac{1}{n-1} \\sum_{i=1}^{n} (x_i - \\bar{x})^2" },
      { name: "z-score", latex: "z = \\frac{x - \\mu}{\\sigma}" },
      { name: "Bayes' theorem", latex: "P(A \\mid B) = \\frac{P(B \\mid A)\\, P(A)}{P(B)}" },
      { name: "Addition rule", latex: "P(A \\cup B) = P(A) + P(B) - P(A \\cap B)" },
      { name: "Binomial probability", latex: "P(X = k) = \\binom{n}{k} p^k (1-p)^{n-k}" },
      { name: "Normal density", latex: "f(x) = \\frac{1}{\\sigma \\sqrt{2\\pi}} e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}" },
      { name: "Expected value", latex: "E[X] = \\sum_x x\\, P(X = x)" },
      { name: "Variance identity", latex: "\\operatorname{Var}(X) = E[X^2] - (E[X])^2" },
      { name: "Confidence interval for a mean", latex: "\\bar{x} \\pm z_{\\alpha/2} \\frac{\\sigma}{\\sqrt{n}}" },
      { name: "t statistic", latex: "t = \\frac{\\bar{x} - \\mu_0}{s / \\sqrt{n}}" },
      { name: "Pearson correlation", latex: "r = \\frac{\\sum (x_i - \\bar{x})(y_i - \\bar{y})}{\\sqrt{\\sum (x_i - \\bar{x})^2 \\sum (y_i - \\bar{y})^2}}" },
      { name: "Least-squares slope", latex: "\\hat{\\beta}_1 = \\frac{\\sum (x_i - \\bar{x})(y_i - \\bar{y})}{\\sum (x_i - \\bar{x})^2}, \\quad \\hat{\\beta}_0 = \\bar{y} - \\hat{\\beta}_1 \\bar{x}" },
    ],
  },
  {
    id: "discrete",
    label: "Discrete mathematics",
    match: /discrete|theory of computation|algorithm/i,
    formulas: [
      { name: "Permutations", latex: "P(n, k) = \\frac{n!}{(n-k)!}" },
      { name: "Combinations", latex: "\\binom{n}{k} = \\frac{n!}{k!\\,(n-k)!}" },
      { name: "Binomial theorem", latex: "(a+b)^n = \\sum_{k=0}^{n} \\binom{n}{k} a^{n-k} b^k" },
      { name: "Inclusion–exclusion", latex: "|A \\cup B| = |A| + |B| - |A \\cap B|" },
      { name: "Arithmetic series", latex: "\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}" },
      { name: "Finite geometric series", latex: "\\sum_{i=0}^{n} r^i = \\frac{r^{n+1} - 1}{r - 1}, \\quad r \\neq 1" },
      { name: "De Morgan's laws", latex: "\\neg(p \\land q) \\equiv \\neg p \\lor \\neg q, \\quad \\neg(p \\lor q) \\equiv \\neg p \\land \\neg q" },
      { name: "Handshake lemma", latex: "\\sum_{v \\in V} \\deg(v) = 2|E|" },
      { name: "Master theorem (form)", latex: "T(n) = aT\\left(\\frac{n}{b}\\right) + f(n)", description: "Compare f(n) with n^{log_b a} to pick the case." },
    ],
  },
  {
    id: "mechanics",
    label: "Mechanics",
    match: /\bphysics|^dynamics|\bstatics|engineering mechanics|strength of materials|machine (design|elements)/i,
    formulas: [
      { name: "Velocity with constant acceleration", latex: "v = v_0 + at", variables: [v("v", "velocity", "m/s"), v("a", "acceleration", "m/s²"), v("t", "time", "s")] },
      { name: "Position with constant acceleration", latex: "x = x_0 + v_0 t + \\tfrac{1}{2} a t^2" },
      { name: "Velocity–displacement relation", latex: "v^2 = v_0^2 + 2a(x - x_0)" },
      { name: "Newton's second law", latex: "\\sum \\vec{F} = m\\vec{a}", variables: [v("F", "force", "N"), v("m", "mass", "kg"), v("a", "acceleration", "m/s²")] },
      { name: "Work", latex: "W = \\vec{F} \\cdot \\vec{d} = Fd\\cos\\theta", variables: [v("W", "work", "J")] },
      { name: "Kinetic energy", latex: "K = \\tfrac{1}{2} m v^2" },
      { name: "Gravitational potential energy", latex: "U = mgh" },
      { name: "Momentum and impulse", latex: "\\vec{p} = m\\vec{v}, \\quad \\vec{J} = \\Delta \\vec{p} = \\int \\vec{F}\\, dt" },
      { name: "Power", latex: "P = \\frac{dW}{dt} = \\vec{F} \\cdot \\vec{v}", variables: [v("P", "power", "W")] },
      { name: "Centripetal acceleration", latex: "a_c = \\frac{v^2}{r} = \\omega^2 r" },
      { name: "Torque", latex: "\\tau = rF\\sin\\theta = I\\alpha" },
      { name: "Hooke's law", latex: "F = -kx" },
      { name: "Normal stress and strain", latex: "\\sigma = \\frac{F}{A}, \\quad \\varepsilon = \\frac{\\Delta L}{L_0}, \\quad \\sigma = E\\varepsilon" },
    ],
  },
  {
    id: "circuits",
    label: "Electric circuits",
    match: /circuit|electronic|power system|\bphysics|electric/i,
    formulas: [
      { name: "Ohm's law", latex: "V = IR", variables: [v("V", "voltage", "V"), v("I", "current", "A"), v("R", "resistance", "Ω")] },
      { name: "Electrical power", latex: "P = VI = I^2 R = \\frac{V^2}{R}" },
      { name: "Resistors in series", latex: "R_{eq} = R_1 + R_2 + \\cdots + R_n" },
      { name: "Resistors in parallel", latex: "\\frac{1}{R_{eq}} = \\frac{1}{R_1} + \\frac{1}{R_2} + \\cdots + \\frac{1}{R_n}" },
      { name: "Kirchhoff's current law", latex: "\\sum I_{in} = \\sum I_{out}" },
      { name: "Kirchhoff's voltage law", latex: "\\sum_{loop} V = 0" },
      { name: "Coulomb's law", latex: "F = k\\frac{|q_1 q_2|}{r^2}, \\quad k = \\frac{1}{4\\pi\\varepsilon_0}" },
      { name: "Capacitor", latex: "Q = CV, \\quad E = \\tfrac{1}{2} C V^2" },
      { name: "RC time constant", latex: "\\tau = RC, \\quad v_C(t) = V_0 e^{-t/\\tau}" },
      { name: "Impedances", latex: "Z_R = R, \\quad Z_L = j\\omega L, \\quad Z_C = \\frac{1}{j\\omega C}" },
    ],
  },
  {
    id: "signals",
    label: "Signals and control",
    match: /signals|signal processing|control system|motion control|digital control|digital communications|telecommunication/i,
    formulas: [
      { name: "Fourier transform", latex: "X(f) = \\int_{-\\infty}^{\\infty} x(t)\\, e^{-j2\\pi ft}\\, dt" },
      { name: "Convolution", latex: "(x * h)(t) = \\int_{-\\infty}^{\\infty} x(\\tau)\\, h(t - \\tau)\\, d\\tau" },
      { name: "Nyquist sampling rate", latex: "f_s \\geq 2 f_{max}" },
      { name: "Closed-loop transfer function", latex: "T(s) = \\frac{G(s)}{1 + G(s)H(s)}" },
      { name: "Shannon capacity", latex: "C = B \\log_2\\left(1 + \\frac{S}{N}\\right)" },
    ],
  },
  {
    id: "thermo",
    label: "Thermodynamics and fluids",
    match: /thermo|\bheat\b|fluid|energy conversion|hvac/i,
    formulas: [
      { name: "First law of thermodynamics", latex: "\\Delta U = Q - W" },
      { name: "Ideal gas law", latex: "PV = nRT", variables: [v("R", "gas constant", "8.314 J/(mol·K)")] },
      { name: "Sensible heat", latex: "Q = mc\\Delta T" },
      { name: "Fourier's law of conduction", latex: "\\dot{Q} = -kA\\frac{dT}{dx}" },
      { name: "Convection", latex: "\\dot{Q} = hA(T_s - T_\\infty)" },
      { name: "Carnot efficiency", latex: "\\eta_{max} = 1 - \\frac{T_C}{T_H}" },
      { name: "Bernoulli's equation", latex: "P + \\tfrac{1}{2}\\rho v^2 + \\rho g h = \\text{const}" },
      { name: "Continuity equation", latex: "A_1 v_1 = A_2 v_2" },
      { name: "Reynolds number", latex: "Re = \\frac{\\rho v D}{\\mu}" },
    ],
  },
  {
    id: "chemistry",
    label: "Chemistry",
    match: /chemi|biochemi/i,
    formulas: [
      { name: "Molarity", latex: "c = \\frac{n}{V}", variables: [v("c", "concentration", "mol/L")] },
      { name: "Dilution", latex: "c_1 V_1 = c_2 V_2" },
      { name: "pH", latex: "\\text{pH} = -\\log_{10}[\\text{H}^+]" },
      { name: "Henderson–Hasselbalch", latex: "\\text{pH} = \\text{p}K_a + \\log_{10}\\frac{[\\text{A}^-]}{[\\text{HA}]}" },
      { name: "Ideal gas law", latex: "PV = nRT" },
      { name: "Gibbs free energy", latex: "\\Delta G = \\Delta H - T\\Delta S" },
      { name: "Standard free energy and K", latex: "\\Delta G^\\circ = -RT \\ln K" },
      { name: "Arrhenius equation", latex: "k = A e^{-E_a / RT}" },
      { name: "Michaelis–Menten", latex: "v = \\frac{V_{max}[S]}{K_m + [S]}" },
    ],
  },
  {
    id: "genetics",
    label: "Genetics",
    match: /genetic|molecular biology|cell biology|bioinformatic/i,
    formulas: [
      { name: "Hardy–Weinberg", latex: "p^2 + 2pq + q^2 = 1, \\quad p + q = 1" },
      { name: "Exponential growth", latex: "N(t) = N_0 e^{rt}" },
      { name: "Doubling time", latex: "t_d = \\frac{\\ln 2}{r}" },
    ],
  },
  {
    id: "economics",
    label: "Economics",
    match: /economics|economy|money and banking|international trade/i,
    formulas: [
      { name: "Price elasticity of demand", latex: "E_d = \\frac{\\%\\Delta Q_d}{\\%\\Delta P}" },
      { name: "GDP (expenditure approach)", latex: "Y = C + I + G + (X - M)" },
      { name: "Profit", latex: "\\pi = TR - TC" },
      { name: "Profit maximisation", latex: "MR = MC" },
      { name: "Inflation rate", latex: "\\pi_t = \\frac{CPI_t - CPI_{t-1}}{CPI_{t-1}} \\times 100\\%" },
      { name: "Fisher equation", latex: "i \\approx r + \\pi" },
      { name: "Money multiplier", latex: "m = \\frac{1}{rr}" },
    ],
  },
  {
    id: "finance",
    label: "Finance and accounting",
    match: /financ|accounting|banking|investment|business analytics|managerial/i,
    formulas: [
      { name: "Accounting equation", latex: "\\text{Assets} = \\text{Liabilities} + \\text{Equity}" },
      { name: "Future value (compound interest)", latex: "FV = PV(1 + r)^n" },
      { name: "Present value", latex: "PV = \\frac{FV}{(1 + r)^n}" },
      { name: "Present value of an annuity", latex: "PV = PMT \\cdot \\frac{1 - (1 + r)^{-n}}{r}" },
      { name: "Net present value", latex: "NPV = \\sum_{t=0}^{n} \\frac{CF_t}{(1 + r)^t}" },
      { name: "Return on investment", latex: "ROI = \\frac{\\text{Gain} - \\text{Cost}}{\\text{Cost}}" },
      { name: "Break-even quantity", latex: "Q_{BE} = \\frac{FC}{P - VC}" },
      { name: "CAPM", latex: "E[R_i] = R_f + \\beta_i (E[R_m] - R_f)" },
      { name: "Effective annual rate", latex: "EAR = \\left(1 + \\frac{r}{m}\\right)^m - 1" },
    ],
  },
  {
    id: "machine-learning",
    label: "Machine learning",
    match: /machine learning|deep learning|artificial intelligence|data science|business intelligence/i,
    formulas: [
      { name: "Sigmoid", latex: "\\sigma(z) = \\frac{1}{1 + e^{-z}}" },
      { name: "Mean squared error", latex: "MSE = \\frac{1}{n} \\sum_{i=1}^{n} (y_i - \\hat{y}_i)^2" },
      { name: "Cross-entropy loss", latex: "L = -\\sum_{i} y_i \\log \\hat{y}_i" },
      { name: "Gradient descent", latex: "\\theta \\leftarrow \\theta - \\eta \\nabla_\\theta L" },
      { name: "Softmax", latex: "\\operatorname{softmax}(z)_i = \\frac{e^{z_i}}{\\sum_j e^{z_j}}" },
      { name: "Precision, recall, F1", latex: "P = \\frac{TP}{TP + FP}, \\quad R = \\frac{TP}{TP + FN}, \\quad F_1 = \\frac{2PR}{P + R}" },
    ],
  },
];

/** Packs that apply to a course title (in pack order, without duplicates). */
export function packsForCourse(title: string): FormulaPack[] {
  if (/\blaw\b/i.test(title)) return []; // e.g. "International Trade Law" is a law course
  return FORMULA_PACKS.filter((p) => p.match.test(title));
}

/** Formulas for a course, de-duplicated by name across packs. */
export function formulasForCourse(title: string): (PackFormula & { pack: string })[] {
  const seen = new Set<string>();
  return packsForCourse(title).flatMap((p) =>
    p.formulas.filter((f) => !seen.has(f.name) && seen.add(f.name)).map((f) => ({ ...f, pack: p.label })),
  );
}
