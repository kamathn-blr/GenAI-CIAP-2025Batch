/**
 * Lightweight Client-Side Language Detection & Mismatch Checker
 *
 * Designed for Code Optimisation and Complexity Explanation Assistant.
 * Uses pattern heuristics to detect obvious mismatches between the dropdown
 * selection and pasted source code without external API calls.
 */

export const SUPPORTED_LANGUAGES = {
  python: 'Python',
  java: 'Java',
  c: 'C',
  cpp: 'C++',
  javascript: 'JavaScript'
};

// Patterns with weights indicating distinctive language features
const LANGUAGE_PATTERNS = {
  python: [
    { pattern: /^\s*def\s+[a-zA-Z_]\w*\s*\([^)]*\)\s*:/m, weight: 5, desc: "function definition 'def ...:'" },
    { pattern: /^\s*elif\s+.*?:/m, weight: 5, desc: "conditional 'elif ...:'" },
    { pattern: /^\s*from\s+[a-zA-Z0-9_.]+\s+import\s+[a-zA-Z0-9_*, ]+/m, weight: 4, desc: "'from ... import ...'" },
    { pattern: /^\s*import\s+[a-zA-Z0-9_.]+(\s+as\s+[a-zA-Z0-9_]+)?\s*$/m, weight: 3, desc: "'import ...'" },
    { pattern: /__name__\s*==\s*['"]__main__['"]/, weight: 5, desc: "'__name__ == __main__'" },
    { pattern: /\bself\.[a-zA-Z_]\w*|\bdef\s+__init__\s*\(/, weight: 5, desc: "Python class method/self reference" },
    { pattern: /^\s*class\s+[a-zA-Z_]\w*(\([^)]*\))?\s*:/m, weight: 4, desc: "Python class header 'class ...:'" },
    { pattern: /\bfor\s+[a-zA-Z_]\w*\s+in\s+range\s*\(/, weight: 4, desc: "'for ... in range(...)'" },
    { pattern: /\b(True|False|None)\b/, weight: 2, desc: "Python boolean/None literals" },
    { pattern: /^\s*#(?!\s*(include|define))\s+.*$/m, weight: 2, desc: "Python comment '# ...'" }
  ],

  java: [
    { pattern: /\bpublic\s+(final\s+)?class\s+[a-zA-Z_]\w*/, weight: 5, desc: "'public class ...'" },
    { pattern: /\bpublic\s+static\s+void\s+main\s*\(\s*String\s*(\[\s*\]\s*args|args\s*\[\s*\])\s*\)/, weight: 5, desc: "'public static void main(String[] args)'" },
    { pattern: /\bSystem\.out\.(println|print|printf)\s*\(/, weight: 5, desc: "'System.out.println(...)'" },
    { pattern: /^\s*import\s+java\.[a-zA-Z0-9_.]+;/m, weight: 5, desc: "'import java...;'" },
    { pattern: /^\s*package\s+[a-zA-Z0-9_.]+;/m, weight: 4, desc: "'package ...;'" },
    { pattern: /@Override\b/, weight: 4, desc: "'@Override' annotation" },
    { pattern: /\b(public|private|protected)\s+(static\s+)?(final\s+)?(void|int|boolean|String|double|float|long|char)\s+[a-zA-Z_]\w*\s*\(/, weight: 4, desc: "Java method declaration" },
    { pattern: /\bnew\s+(ArrayList|HashMap|HashSet|Scanner|StringBuilder|LinkedList)<.*?>\s*\(/, weight: 4, desc: "Java Collections instantiation" },
    { pattern: /\b(Integer\.parseInt|Double\.parseDouble|Boolean\.parseBoolean)\s*\(/, weight: 4, desc: "Java type parsing method" },
    { pattern: /\bboolean\s+[a-zA-Z_]\w*\s*[;=]/, weight: 3, desc: "'boolean' type variable" }
  ],

  cpp: [
    { pattern: /#include\s*<(iostream|vector|algorithm|string|map|unordered_map|queue|stack|set)>/, weight: 5, desc: "C++ standard library header" },
    { pattern: /\bstd::(cout|cin|endl|vector|string|map|unordered_map|pair|sort|make_pair)\b/, weight: 5, desc: "'std::' namespace usage" },
    { pattern: /\bcout\s*<<|\bcin\s*>>/, weight: 5, desc: "C++ stream operators 'cout <<' / 'cin >>'" },
    { pattern: /\busing\s+namespace\s+std\s*;/, weight: 5, desc: "'using namespace std;'" },
    { pattern: /\btemplate\s*<\s*(typename|class)\s+[a-zA-Z_]\w*\s*>/, weight: 5, desc: "C++ template declaration" },
    { pattern: /\bnullptr\b/, weight: 3, desc: "'nullptr' keyword" },
    { pattern: /\b(std::)?(vector|unordered_map|map|pair)<[a-zA-Z0-9_:*,< >]+>/, weight: 4, desc: "C++ STL container type" },
    { pattern: /\b(public|private|protected)\s*:/, weight: 4, desc: "C++ access specifier label 'public:'" }
  ],

  c: [
    { pattern: /#include\s*<(stdio\.h|stdlib\.h|string\.h|math\.h|stdbool\.h|unistd\.h)>/, weight: 5, desc: "C standard header (<stdio.h>, etc.)" },
    { pattern: /\b(printf|scanf)\s*\(/, weight: 4, desc: "'printf(...)' or 'scanf(...)'" },
    { pattern: /\b(malloc|calloc|realloc|free)\s*\(/, weight: 4, desc: "C dynamic memory allocation (malloc/free)" },
    { pattern: /#define\s+[A-Z0-9_]+\s+/, weight: 3, desc: "C preprocessor macro '#define'" }
  ],

  javascript: [
    { pattern: /\bconsole\.(log|warn|error|info|debug)\s*\(/, weight: 5, desc: "'console.log(...)'" },
    { pattern: /\b(const|let|var)\s+[a-zA-Z_$]\w*\s*=[^=]/, weight: 4, desc: "JS variable declaration 'const/let/var ... ='" },
    { pattern: /\bfunction(\s+[a-zA-Z_$]\w*)?\s*\([^)]*\)\s*\{/, weight: 4, desc: "'function (...) {'" },
    { pattern: /=>\s*\{|=>\s*[^\n;]+/, weight: 4, desc: "ES6 arrow function '=>'" },
    { pattern: /===|!==/, weight: 4, desc: "strict equality '===' or '!=='" },
    { pattern: /\bdocument\.(getElementById|querySelector|createElement)|window\.|localStorage\./, weight: 5, desc: "Browser DOM API" },
    { pattern: /\brequire\s*\(['"][^'"]+['"]\)|module\.exports\s*=|export\s+default\b/, weight: 5, desc: "Node.js / ES module syntax" },
    { pattern: /\basync\s+function|\.then\s*\(|\.catch\s*\(/, weight: 4, desc: "JavaScript Promise / async" },
    { pattern: /\bundefined\b/, weight: 3, desc: "'undefined' keyword" },
    { pattern: /\bJSON\.(stringify|parse)\s*\(/, weight: 4, desc: "'JSON.stringify/parse'" }
  ]
};

/**
 * Computes scores for all supported programming languages based on pattern matches.
 * Returns map of scores and matched descriptions.
 */
function scoreLanguages(code) {
  const scores = {};
  const reasons = {};

  for (const [lang, rules] of Object.entries(LANGUAGE_PATTERNS)) {
    scores[lang] = 0;
    reasons[lang] = [];

    for (const rule of rules) {
      if (rule.pattern.test(code)) {
        scores[lang] += rule.weight;
        reasons[lang].push(rule.desc);
      }
    }
  }

  // Cross-language disqualifications & penalties:
  // 1. Python code should not have semicolons at end of lines or braces wrapping blocks
  const semicolonLineCount = (code.match(/;\s*$/gm) || []).length;
  const braceCount = (code.match(/[{}]/g) || []).length;
  if (semicolonLineCount >= 2 && braceCount >= 2) {
    // Heavily penalize Python score if code uses C-style braces and semicolons
    scores.python = Math.max(0, scores.python - 8);
  }

  // 2. C cannot have C++ specific headers or namespace
  if (scores.cpp >= 5) {
    scores.c = Math.max(0, scores.c - 4);
  }

  // 3. JavaScript cannot have type-based variable declarations like 'int x;' or 'public static'
  if (scores.java >= 5 || scores.c >= 4 || scores.cpp >= 4) {
    if (!LANGUAGE_PATTERNS.javascript[0].pattern.test(code)) { // no console.log
      scores.javascript = Math.max(0, scores.javascript - 4);
    }
  }

  return { scores, reasons };
}

/**
 * Detects whether the pasted code significantly mismatches the selected language.
 *
 * @param {string} selectedLanguage - The language key currently selected in the dropdown
 * @param {string} code - The source code entered in the editor
 * @returns {object} Detection result:
 *   - isMismatch: boolean
 *   - detectedLanguage: string | null
 *   - detectedLanguageLabel: string | null
 *   - selectedLanguageLabel: string
 *   - confidence: 'high' | 'medium' | 'none'
 *   - reasons: string[]
 */
export function detectLanguageMismatch(selectedLanguage, code) {
  const selectedLabel = SUPPORTED_LANGUAGES[selectedLanguage] || selectedLanguage;

  if (!code || typeof code !== 'string') {
    return {
      isMismatch: false,
      detectedLanguage: null,
      detectedLanguageLabel: null,
      selectedLanguageLabel: selectedLabel,
      confidence: 'none',
      reasons: []
    };
  }

  const cleanCode = code.trim();

  // Guard against very short snippets (< 35 characters or < 2 non-empty lines)
  // to avoid false positives on trivial expressions like "x = 10" or "return a + b"
  const lines = cleanCode.split('\n').filter(l => l.trim().length > 0);
  if (cleanCode.length < 35 || lines.length < 2) {
    return {
      isMismatch: false,
      detectedLanguage: null,
      detectedLanguageLabel: null,
      selectedLanguageLabel: selectedLabel,
      confidence: 'none',
      reasons: []
    };
  }

  const { scores, reasons } = scoreLanguages(cleanCode);

  // Find candidate language with highest score
  let topCandidate = null;
  let topScore = 0;

  for (const [lang, score] of Object.entries(scores)) {
    if (score > topScore) {
      topScore = score;
      topCandidate = lang;
    }
  }

  const selectedScore = scores[selectedLanguage] || 0;

  // C and C++ are close cousins:
  // If user selected 'cpp' and code is pure C (valid in C++), do NOT flag mismatch.
  if (selectedLanguage === 'cpp' && topCandidate === 'c') {
    return {
      isMismatch: false,
      detectedLanguage: null,
      detectedLanguageLabel: null,
      selectedLanguageLabel: selectedLabel,
      confidence: 'none',
      reasons: []
    };
  }

  // A confident mismatch requires:
  // 1. Detected language score is high (>= 4 points)
  // 2. The detected candidate is DIFFERENT from selected language
  // 3. The detected score significantly outperforms the selected language (difference >= 3)
  // 4. The selected language score is very low (<= 1 point)
  const isConfidentMismatch =
    topCandidate !== null &&
    topCandidate !== selectedLanguage &&
    topScore >= 4 &&
    selectedScore <= 1 &&
    (topScore - selectedScore) >= 3;

  if (isConfidentMismatch) {
    return {
      isMismatch: true,
      detectedLanguage: topCandidate,
      detectedLanguageLabel: SUPPORTED_LANGUAGES[topCandidate] || topCandidate,
      selectedLanguageLabel: selectedLabel,
      confidence: topScore >= 8 ? 'high' : 'medium',
      reasons: reasons[topCandidate] || []
    };
  }

  return {
    isMismatch: false,
    detectedLanguage: topCandidate,
    detectedLanguageLabel: SUPPORTED_LANGUAGES[topCandidate] || topCandidate,
    selectedLanguageLabel: selectedLabel,
    confidence: 'none',
    reasons: []
  };
}
