/**
 * Strip Python comments (#...) and string/docstring literals before syntax-keyword
 * checks so valid Python containing quoted Java/C++ examples is never rejected.
 */
function stripPythonStringsAndComments(source) {
  let out = '';
  let i = 0;
  const len = source.length;
  while (i < len) {
    const ch = source[i];
    if ((ch === '"' || ch === "'") && source.slice(i, i + 3) === ch.repeat(3)) {
      const quote = ch.repeat(3);
      i += 3;
      while (i < len && source.slice(i, i + 3) !== quote) {
        if (source[i] === '\\') i += 2;
        else {
          if (source[i] === '\n') out += '\n';
          i += 1;
        }
      }
      i += 3;
      out += ' ';
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      while (i < len && source[i] !== quote && source[i] !== '\n') {
        if (source[i] === '\\') i += 2;
        else i += 1;
      }
      if (source[i] === quote) i += 1;
      out += ' ';
      continue;
    }
    if (ch === '#') {
      while (i < len && source[i] !== '\n') i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

/** Detect high-confidence Java/C++ syntax pasted into a Python-only input. */
export function detectNonPythonSource(code) {
  if (typeof code !== 'string') return null;
  const src = code.trim();
  if (!src) return null;

  // Detect preprocessor includes from raw lines before `#` comment stripping
  const hasCppInclude = /^\s*#\s*include\s*(?:<[a-zA-Z0-9_./+]+>|"[^"\n]+\.h(?:pp)?")\s*;?\s*$/m.test(src);

  const stripped = stripPythonStringsAndComments(src);

  // Standalone unmistakable Java signatures
  const javaStrongSignals = [
    /\bSystem\.(?:out|err)\.(?:print|println|printf)\s*\(/,
    /\bpublic\s+static\s+void\s+main\s*\(/,
    /^\s*import\s+java(?:x)?\.[a-zA-Z_][\w.*]*\s*;?/m,
    /^\s*package\s+[a-zA-Z_][\w.]*\s*;/m,
    /\b(?:public|private|protected)\s+(?:static\s+)?(?:final\s+)?(?:class|interface|enum|record)\s+[A-Za-z_]\w*\s*(?:extends|implements|\{)/,
    /\b(?:public|private|protected)\s+(?:static\s+)?(?:void|int|long|double|float|boolean|char|String|List<|Map<|Set<)\s+[a-zA-Z_]\w*\s*\([^)]*\)\s*(?:throws\s+[\w.,\s]+)?\{/,
    /^\s*(?:final\s+)?class\s+[A-Z]\w*\s*(?:extends\s+\w+\s*)?(?:implements\s+[\w,\s]+)?\{/m,
  ];
  if (javaStrongSignals.some((re) => re.test(stripped))) {
    return 'Java';
  }

  // Java contextual patterns requiring 2+ distinct signals
  const javaSignals = [
    /\bSystem\.(?:out|err)\b/,
    /\bString\s*\[\s*\]\s*\w+/,
    /\bnew\s+(?:ArrayList|HashMap|HashSet|LinkedList|Scanner)\s*[<(]/,
    /\bboolean\s+[a-zA-Z_]\w*\s*[=;]/,
    /\b(?:public|private|protected)\s+[A-Za-z_]\w*\s*\([^)]*\)\s*\{/,
  ];

  // Standalone unmistakable C++ signatures
  const cppStrongSignals = [
    /\busing\s+namespace\s+std\s*;/,
    /\bstd::(?:cout|cin|cerr|endl|vector|string|map|set|unordered_map|pair|sort)\b/,
    /\b(?:cout|cin|cerr)\s*(?:<<|>>)/,
    /^\s*(?:int|void|auto)\s+main\s*\([^)]*\)\s*\{/m,
  ];
  if (hasCppInclude || cppStrongSignals.some((re) => re.test(stripped))) {
    return 'C++';
  }

  const cppSignals = [
    /\bprintf\s*\(/,
    /\bscanf\s*\(/,
    /\bvector\s*<[^>]+>\s+[a-zA-Z_]\w*/,
    /\b(?:nullptr|sizeof)\b/,
    /->\s*[a-zA-Z_]\w+\s*[;(]/,
  ];

  const count = (patterns) => patterns.reduce((total, pattern) => total + Number(pattern.test(stripped)), 0);
  if (count(javaSignals) >= 2) return 'Java';
  if (count(cppSignals) >= 2) return 'C++';
  return null;
}
