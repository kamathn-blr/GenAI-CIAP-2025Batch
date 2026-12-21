const config = require('../config');

// Helper to clean markdown code blocks (e.g., ```python ... ``` -> code)
function stripCodeFences(text) {
  if (!text) return '';
  let cleaned = text.trim();
  // Match ```lang ... ``` or ``` ... ```
  const fenceRegex = /^```(?:[a-zA-Z0-9_\-+]*\s*\n)?([\s\S]*?)\n?```$/;
  const match = cleaned.match(fenceRegex);
  if (match) {
    return match[1].trim();
  }
  // If only leading or trailing fences exist
  cleaned = cleaned.replace(/^```[a-zA-Z0-9_\-+]*\s*\n/, '').replace(/\n?```$/, '');
  return cleaned.trim();
}

/**
 * Initializes and executes Gemini API calls using either @google/genai or @google/generative-ai
 */
class GeminiService {
  constructor() {
    this.apiKey = config.gemini.apiKey;
    this.modelName = config.gemini.model;
    this.fallbackModelName = config.gemini.fallbackModel;
    this.genAIClient = null;
    this.sdkType = null;

    this.initClient();
  }

  initClient() {
    this.apiKey = (config.gemini.apiKey || process.env.GEMINI_API_KEY || '').trim();
    if (
      !this.apiKey ||
      this.apiKey === 'your_gemini_api_key_here' ||
      this.apiKey === 'GEMINI API KEY' ||
      this.apiKey.length < 15
    ) {
      this.genAIClient = null;
      this.sdkType = null;
      return;
    }

    // Try @google/genai first
    try {
      const { GoogleGenAI } = require('@google/genai');
      this.genAIClient = new GoogleGenAI({ apiKey: this.apiKey });
      this.sdkType = 'genai';
      return;
    } catch (e) {
      // Fall through to @google/generative-ai
    }

    try {
      const { GoogleGenerativeAI } = require('@google/generative-ai');
      this.genAIClient = new GoogleGenerativeAI(this.apiKey);
      this.sdkType = 'generative-ai';
    } catch (e) {
      console.warn('[GeminiService] Could not initialize Google GenAI SDK:', e.message);
    }
  }

  getClient(apiKeyOverride = null) {
    const key = (apiKeyOverride || this.apiKey || config.gemini.apiKey || process.env.GEMINI_API_KEY || '').trim();
    if (
      !key ||
      key === 'your_gemini_api_key_here' ||
      key === 'GEMINI API KEY' ||
      key.length < 15
    ) {
      return null;
    }

    try {
      const { GoogleGenAI } = require('@google/genai');
      return { client: new GoogleGenAI({ apiKey: key }), type: 'genai' };
    } catch (e) {
      try {
        const { GoogleGenerativeAI } = require('@google/generative-ai');
        return { client: new GoogleGenerativeAI(key), type: 'generative-ai' };
      } catch (err) {
        return null;
      }
    }
  }

  isConfigured(apiKeyOverride = null) {
    return Boolean(this.getClient(apiKeyOverride));
  }

  /**
   * Helper to invoke the model across SDK versions and return both text and actual modelUsed
   */
  async generateTextWithMeta(prompt, modelOverride = null, apiKeyOverride = null, attemptedModels = []) {
    const bundle = this.getClient(apiKeyOverride);
    if (!bundle) {
      throw new Error(
        'Gemini API key is not configured. Please set a valid GEMINI_API_KEY in your .env file or enter your API key in Settings.'
      );
    }

    const { client, type } = bundle;
    const modelToUse = modelOverride || this.modelName;
    const tried = [...attemptedModels, modelToUse];

    try {
      if (type === 'genai') {
        const response = await client.models.generateContent({
          model: modelToUse,
          contents: prompt,
        });
        return { text: response.text || '', modelUsed: modelToUse };
      } else if (type === 'generative-ai') {
        const model = client.getGenerativeModel({ model: modelToUse });
        const result = await model.generateContent(prompt);
        const response = await result.response;
        return { text: response.text() || '', modelUsed: modelToUse };
      }
      throw new Error('No compatible Google GenAI SDK loaded.');
    } catch (err) {
      const errStr = (err && (err.message || (typeof err.toString === 'function' ? err.toString() : '') || '')) + ' ' + (err.status || '') + ' ' + (err.code || '');

      // Handle invalid API key specifically
      if (errStr.includes('API key not valid') || errStr.includes('API_KEY_INVALID')) {
        throw new Error('The configured Google Gemini API key is invalid. Please get a valid key from https://aistudio.google.com/app/apikey');
      }

      // If model not found (404) or temporarily high demand / unavailable (503), cascade to fallback models
      const isRecoverable =
        errStr.includes('not found') ||
        errStr.includes('404') ||
        errStr.includes('503') ||
        errStr.includes('high demand') ||
        errStr.includes('UNAVAILABLE') ||
        errStr.includes('no longer available') ||
        err.status === 404 ||
        err.status === 503;

      if (isRecoverable) {
        const fallbackCascade = [this.fallbackModelName].filter(
          (m) => m && m !== this.modelName
        );
        const nextFallback = fallbackCascade.find((m) => !tried.includes(m));
        if (nextFallback) {
          console.warn(`[GeminiService] Model ${modelToUse} failed, automatically retrying with fallback ${nextFallback}...`);

          try {
            return await this.generateTextWithMeta(prompt, nextFallback, apiKeyOverride, tried);
          } catch (fallbackErr) {
            console.error(
              `[GeminiService] Fallback model ${nextFallback} also failed:`,
              fallbackErr.message,
              'Status:', fallbackErr.status,
              'Code:', fallbackErr.code
            );
            throw fallbackErr;
          }
        }
      }
      throw err;
    }
  }

  /**
   * Helper to invoke the model across SDK versions (returns generated text)
   */
  async generateText(prompt, modelOverride = null, apiKeyOverride = null, attemptedModels = []) {
    const { text } = await this.generateTextWithMeta(prompt, modelOverride, apiKeyOverride, attemptedModels);
    return text;
  }

  /**
   * Bidirectional Code Conversion: Java <-> Python
   */
  async convertCode({ sourceCode, sourceLang, targetLang, apiKey = null }) {
    if (!sourceCode || !sourceCode.trim()) {
      throw new Error('Source code cannot be empty.');
    }

    const sLang = sourceLang.toLowerCase().trim();
    const tLang = targetLang.toLowerCase().trim();

    if (!['java', 'python'].includes(sLang) || !['java', 'python'].includes(tLang)) {
      throw new Error('Only Java and Python conversions are supported.');
    }

    if (sLang === tLang) {
      throw new Error('Source and target languages must be different.');
    }

    let specificInstructions = '';
    if (sLang === 'java' && tLang === 'python') {
      specificInstructions = `
- Convert Java code into clean, idiomatic, PEP 8 compliant Python 3 code.
- If the Java code contains a 'public static void main(String[] args)', convert it into an 'if __name__ == "__main__":' block.
- Convert Java primitive types and wrappers (int, double, boolean, String) into natural Python types.
- Convert Java Collections (ArrayList, HashMap, HashSet) into native Python lists, dicts, and sets.
- Convert Java loops, stream operations, and lambdas into Pythonic for-loops, list/dict comprehensions, or built-in functions.
- Convert Java 'try-catch-finally' blocks into Python 'try-except-finally' blocks with appropriate Python exceptions.
- Translate class inheritance and interface implementations appropriately into Python classes.
- Preserve method and variable intentions, converting camelCase variable/function names to Pythonic snake_case where appropriate.
`;
    } else {
      specificInstructions = `
- Convert Python code into clean, idiomatic, fully compilable Java 17+ code.
- Wrap standalone functions and script-level code inside a 'public class Main' unless another class name is more appropriate.
- If the Python script has top-level execution code or an 'if __name__ == "__main__":' block, create a 'public static void main(String[] args)' method.
- Add all required Java import statements at the top (e.g., import java.util.*;, import java.io.*;).
- Explicitly declare strong static types for all variables, method parameters, and return types.
- Convert Python lists, dictionaries, and sets into appropriate Java Collections (e.g., List<T> with ArrayList<T>, Map<K,V> with HashMap<K,V>, Set<T> with HashSet<T>).
- Convert Python 'try-except-finally' into Java 'try-catch-finally' with proper checked/unchecked exception types.
- Preserve algorithm logic, boundary conditions, and flow control.
`;
    }

    const prompt = `You are a Principal Software Engineer and expert in Java and Python compiler and language translation.

Your task is to convert the following ${sourceLang.toUpperCase()} code into ${targetLang.toUpperCase()} code.

SOURCE CODE (${sourceLang.toUpperCase()}):
\`\`\`${sLang}
${sourceCode}
\`\`\`

CONVERSION RULES:
1. Preserve the exact functionality, algorithm behavior, and outputs of the original code.
2. Maintain variable and parameter semantics.
3. ${specificInstructions}
4. DO NOT invent fictitious functions, third-party libraries, or unrequested features.
5. Return ONLY the clean, ready-to-run ${targetLang.toUpperCase()} code.
6. Do NOT include markdown explanations, conversational greetings, or notes before or after the code.
7. Wrap your code output strictly in a single markdown code block with the language identifier:
\`\`\`${tLang}
// your converted code here
\`\`\`
`;

    const { text: rawResponse, modelUsed } = await this.generateTextWithMeta(prompt, null, apiKey);
    const convertedCode = stripCodeFences(rawResponse);

    return {
      convertedCode,
      sourceLang,
      targetLang,
      modelUsed,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Explain Code Feature: Original code, Converted code, or conversion process
   */
  async explainCode({ code, language, sourceCode, sourceLang, mode = 'single', apiKey = null }) {
    if (!code || !code.trim()) {
      throw new Error('Code is required for explanation.');
    }

    let prompt = '';

    if (mode === 'conversion' && sourceCode && sourceLang) {
      prompt = `You are a friendly, expert Computer Science professor explaining a code conversion to a student.

ORIGINAL ${sourceLang.toUpperCase()} CODE:
\`\`\`${sourceLang.toLowerCase()}
${sourceCode}
\`\`\`

CONVERTED ${language.toUpperCase()} CODE:
\`\`\`${language.toLowerCase()}
${code}
\`\`\`

Explain the conversion process in clear, educational English with these sections:
1. **Conversion Overview**: Summary of what was translated from ${sourceLang.toUpperCase()} to ${language.toUpperCase()}.
2. **Key Construct Mappings**: How types, classes, methods, collections, and exceptions were mapped.
3. **Language-Specific Idioms**: What idioms or conventions were adapted (e.g. PEP 8, OOP conventions).
4. **Logic & Output Equivalence**: Confirmation that behavior, algorithmic steps, and outputs remain identical.

Use clean Markdown with bullet points. Keep explanations intuitive and accessible.`;
    } else {
      prompt = `You are a friendly, expert Computer Science professor explaining code to a student.

CODE (${language.toUpperCase()}):
\`\`\`${language.toLowerCase()}
${code}
\`\`\`

Provide a clear, easy-to-understand explanation structured with these sections:
1. **High-Level Purpose**: What does this program or code snippet achieve in 1-2 simple sentences?
2. **Step-by-Step Logic**: Walk through the classes, methods, data structures, and algorithms step by step in plain English.
3. **Key Language Concepts**: Highlight 2-3 important ${language.toUpperCase()} language features or syntax elements used here (e.g., memory management, typing, loops, collections).
4. **Time & Space Complexity**: Estimate the Big-O Time Complexity and Space Complexity with brief reasoning.

Use clean Markdown formatting with clear bullet points. Keep explanations simple, educational, and free of unnecessary jargon.`;
    }

    const explanation = await this.generateText(prompt, null, apiKey);
    return {
      explanation,
      language,
      mode,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Optimize Code Feature: Suggests performance, algorithmic, and idiomatic improvements
   */
  async optimizeCode({ code, language, apiKey = null }) {
    if (!code || !code.trim()) {
      throw new Error('Code is required for optimization.');
    }

    const prompt = `You are a Senior Performance Engineer and Code Reviewer.

Analyze the following ${language.toUpperCase()} code and optimize it for efficiency, readability, memory usage, and modern idiomatic patterns while strictly preserving its original behavior and output.

ORIGINAL CODE (${language.toUpperCase()}):
\`\`\`${language.toLowerCase()}
${code}
\`\`\`

Provide your response in the following structured format:

### OPTIMIZED_CODE_START
\`\`\`${language.toLowerCase()}
// Provide the optimized code here
\`\`\`
### OPTIMIZED_CODE_END

### IMPROVEMENTS
- List 3 to 5 specific improvements made (e.g., algorithmic complexity, memory reduction, idiomatic syntax).

### COMPLEXITY_COMPARISON
- **Original Time Complexity**: [O(?)]
- **Optimized Time Complexity**: [O(?)]
- **Original Space Complexity**: [O(?)]
- **Optimized Space Complexity**: [O(?)]
`;

    const rawResponse = await this.generateText(prompt, null, apiKey);

    // Extract optimized code between markers if present
    let optimizedCode = '';
    let explanation = rawResponse;

    const codeBlockMatch = rawResponse.match(/### OPTIMIZED_CODE_START\s*```[a-zA-Z0-9_\-+]*\s*\n([\s\S]*?)\n```\s*### OPTIMIZED_CODE_END/);
    if (codeBlockMatch) {
      optimizedCode = codeBlockMatch[1].trim();
      explanation = rawResponse.replace(/### OPTIMIZED_CODE_START[\s\S]*?### OPTIMIZED_CODE_END/, '').trim();
    } else {
      // Fallback extraction of first code block
      const generalMatch = rawResponse.match(/```[a-zA-Z0-9_\-+]*\s*\n([\s\S]*?)\n```/);
      if (generalMatch) {
        optimizedCode = generalMatch[1].trim();
      } else {
        optimizedCode = code; // fallback to original if parsing fails
      }
    }

    return {
      optimizedCode,
      analysis: explanation,
      language,
      timestamp: new Date().toISOString(),
    };
  }
}

module.exports = new GeminiService();

