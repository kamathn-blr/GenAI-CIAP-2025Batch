const SUPERSCRIPTS: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴",
  "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
  "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾",
  "n": "ⁿ", "i": "ⁱ",
};

const SUBSCRIPTS: Record<string, string> = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄",
  "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
  "+": "₊", "-": "₋", "=": "₌", "(": "₍", ")": "₎",
};

const SYMBOLS: Array<[RegExp, string]> = [
  [/\\alpha\b/g, "α"],
  [/\\beta\b/g, "β"],
  [/\\gamma\b/g, "γ"],
  [/\\delta\b/g, "δ"],
  [/\\epsilon\b/g, "ε"],
  [/\\theta\b/g, "θ"],
  [/\\lambda\b/g, "λ"],
  [/\\mu\b/g, "μ"],
  [/\\pi\b/g, "π"],
  [/\\sigma\b/g, "σ"],
  [/\\phi\b/g, "φ"],
  [/\\omega\b/g, "ω"],
  [/\\Delta\b/g, "Δ"],
  [/\\Sigma\b/g, "Σ"],
  [/\\Omega\b/g, "Ω"],
  [/\\int\b/g, "∫"],
  [/\\sum\b/g, "∑"],
  [/\\prod\b/g, "∏"],
  [/\\infty\b/g, "∞"],
  [/\\leq\b/g, "≤"],
  [/\\geq\b/g, "≥"],
  [/\\neq\b/g, "≠"],
  [/\\approx\b/g, "≈"],
  [/\\times\b/g, "×"],
  [/\\div\b/g, "÷"],
  [/\\pm\b/g, "±"],
  [/\\cdot\b/g, "·"],
  [/\\rightarrow\b|\\to\b/g, "→"],
  [/\\leftarrow\b/g, "←"],
  [/\\Rightarrow\b/g, "⇒"],
  [/\\degree\b|\\circ\b/g, "°"],
];

function toScript(str: string, map: Record<string, string>, fallbackPrefix: string): string {
  const chars = str.split("");
  if (chars.every((c) => map[c])) {
    return chars.map((c) => map[c]).join("");
  }
  return `${fallbackPrefix}${str}`;
}

/**
 * Converts LaTeX math ($...$ and $$...$$) into readable Unicode plain text for jsPDF.
 */
export function latexToReadableText(input: string): string {
  if (!input) return "";

  return input.replace(/\$\$([\s\S]+?)\$\$|\$([^$]+?)\$/g, (_match, display, inline) => {
    let expr = (display ?? inline ?? "").trim();

    // \frac{a}{b} -> (a)/(b)
    expr = expr.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)");
    // \sqrt{x} -> √(x) or √x
    expr = expr.replace(/\\sqrt\{([^{}]+)\}/g, (_m: string, inner: string) =>
      inner.length === 1 ? `√${inner}` : `√(${inner})`
    );

    // Symbols
    for (const [re, sym] of SYMBOLS) {
      expr = expr.replace(re, sym);
    }

    // Superscripts: ^{...} or ^x
    expr = expr.replace(/\^\{([^{}]+)\}/g, (_m: string, inner: string) =>
      toScript(inner, SUPERSCRIPTS, "^")
    );
    expr = expr.replace(/\^([0-9a-zA-Z+\-])/g, (_m: string, ch: string) =>
      SUPERSCRIPTS[ch] ?? `^${ch}`
    );

    // Subscripts: _{...} or _x
    expr = expr.replace(/_\{([^{}]+)\}/g, (_m: string, inner: string) =>
      toScript(inner, SUBSCRIPTS, "_")
    );
    expr = expr.replace(/_([0-9])/g, (_m: string, ch: string) =>
      SUBSCRIPTS[ch] ?? `_${ch}`
    );

    // Strip remaining LaTeX formatting commands like \text{...}, \mathrm{...}
    expr = expr.replace(/\\(?:text|mathrm|mathbf|mathit)\{([^{}]+)\}/g, "$1");
    expr = expr.replace(/[{}]/g, "");

    return expr;
  });
}
