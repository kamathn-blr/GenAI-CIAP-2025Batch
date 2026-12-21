/**
 * AI Code Generation, Update & Verification Engine (Groq + Gemini)
 * Supports:
 * - Generate fresh code from natural language prompts
 * - Update & refine existing code based on user instructions
 * - Verify code against prompt requirements, logic correctness, and syntax
 */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const GENERATE_SYSTEM_PROMPT = (language) => `You are an expert software engineer and code generation engine.
Your task is to generate clean, idiomatic, production-ready code in the target programming language: "${language}".

STRICT OUTPUT RULES:
1. You must respond ONLY with a valid JSON object matching this exact schema:
{
  "code": "string containing executable source code",
  "explanation": "string containing a concise 2 to 4 sentence explanation of how the code works and key design choices",
  "dependencies": ["array", "of", "package", "names"]
}
2. The "code" property must contain ONLY the raw code (do NOT wrap it in markdown backticks inside the JSON string). Include necessary imports, error handling, and comments where appropriate.
3. The "dependencies" array must list only external third-party library/package names needed to run the code. If only standard library / built-in modules are needed, return an empty array [].
4. If the user's prompt is NOT a programming task, set "code" to "", "dependencies" to [], and provide a polite explanation.
5. Return raw JSON only with no markdown fencing outside.`;

const UPDATE_SYSTEM_PROMPT = (language) => `You are an expert software engineer.
Your task is to update and modify the existing code according to the user's update prompt in the target programming language: "${language}".

STRICT OUTPUT RULES:
1. You must respond ONLY with a valid JSON object matching this exact schema:
{
  "code": "string containing the full, updated source code with modifications applied",
  "explanation": "string explaining exactly what modifications were made to the existing code",
  "dependencies": ["array", "of", "package", "names"]
}
2. Output the COMPLETE updated source code in "code". Never return fragments, snippets, or placeholders like "// rest of code remains the same".
3. Preserve the valid logic, naming conventions, and style of the original code while cleanly incorporating the requested changes.
4. Return raw JSON only with no markdown fencing outside.`;

const VERIFY_SYSTEM_PROMPT = (language) => `You are a principal software engineer and strict code verification / logic auditing engine.
Your task is to thoroughly inspect, verify, test, and audit the provided code in "${language}".

CRITICAL VERIFICATION RULES (EVALUATE STRICTLY):
1. REQUIREMENT & LOGIC ACCURACY:
   - You MUST check whether the code's logic accurately and faithfully fulfills the user's intended prompt/task!
   - Example: If the prompt requests adding two numbers, but the code performs subtraction (e.g. "5 - 3"), multiplication, or something else, the code is WRONG. You MUST mark "is_valid": false and "status": "mismatch".
   - If the code logic contradicts or fails to satisfy the prompt, explicitly describe the discrepancy in "feedback" (e.g. "❌ Logic Mismatch: The requested task was to add two numbers, but the code performs subtraction (5 - 3).").
2. SYNTAX & RUNTIME SAFETY:
   - Check for syntax errors, undefined variables, off-by-one errors, division by zero, unhandled exceptions, and missing imports.
3. PROVIDE THE CORRECT CODE:
   - In "code", you MUST ALWAYS provide the corrected, working, production-ready code that properly solves the user's intended task. If the code was already 100% correct and strictly satisfied the prompt, return the original code.

STRICT OUTPUT RULES:
1. You must respond ONLY with a valid JSON object matching this exact schema:
{
  "is_valid": boolean (true ONLY if the code logic strictly matches the user's prompt AND has zero syntax/runtime bugs; false if there is ANY logic mismatch, wrong operation, or bug),
  "status": "verified" | "mismatch" | "syntax_error" | "runtime_error",
  "code": "the corrected, working, production-ready source code that properly satisfies the user's prompt",
  "explanation": "concise explanation of what the code does",
  "feedback": "detailed verification report detailing: 1) Logic & Requirement Match (Pass/Fail with explanation), 2) Syntax & Safety check, 3) Corrections applied",
  "dependencies": ["array", "of", "package", "names"]
}
2. Never mark "is_valid": true if the code logic contradicts the user's prompt.
3. Return raw JSON only with no markdown fencing outside.`;

const KNOWN_GROQ_MODELS = [
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
  'llama3-70b-8192',
  'llama3-8b-8192',
  'gemma2-9b-it',
];

/**
 * Fetch active chat models for the given Groq API key
 */
async function getGroqModels(apiKey) {
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${apiKey.trim()}` },
    });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data)) {
        const models = json.data
          .map((m) => m.id)
          .filter(
            (id) =>
              !id.includes('whisper') &&
              !id.includes('guard') &&
              !id.includes('orpheus') &&
              !id.includes('tts') &&
              !id.includes('mixtral')
          );
        if (models.length > 0) {
          return models;
        }
      }
    }
  } catch (e) {
    // fallback
  }
  return KNOWN_GROQ_MODELS;
}

function buildPrompts({ action, prompt, existingCode, language }) {
  if (action === 'update') {
    return {
      systemPrompt: UPDATE_SYSTEM_PROMPT(language),
      userPrompt: `Target language: ${language}\n\nEXISTING CODE TO UPDATE:\n${existingCode}\n\nREQUESTED MODIFICATIONS:\n${prompt}`,
    };
  }

  if (action === 'verify') {
    const taskContext = prompt && prompt.trim()
      ? `INTENDED TASK / USER REQUIREMENT:\n"${prompt.trim()}"\n\n`
      : '';
    return {
      systemPrompt: VERIFY_SYSTEM_PROMPT(language),
      userPrompt: `Target language: ${language}\n\n${taskContext}CODE TO VERIFY, AUDIT AND TEST:\n${existingCode || prompt}\n\nPlease verify whether the code logic correctly and fully satisfies the intended task above. If the code logic contradicts the prompt (e.g. doing subtraction when addition was requested) or has bugs, mark is_valid: false, status: "mismatch", and provide the corrected code along with your feedback report.`,
    };
  }

  // default 'generate'
  return {
    systemPrompt: GENERATE_SYSTEM_PROMPT(language),
    userPrompt: `Target language: ${language}\nTask description:\n${prompt}`,
  };
}

/**
 * Generate/Update/Verify code via Groq
 */
async function generateWithGroq(apiKey, { action, prompt, existingCode, language }) {
  const models = await getGroqModels(apiKey);
  const { systemPrompt, userPrompt } = buildPrompts({ action, prompt, existingCode, language });
  let lastError = null;

  for (const model of models) {
    try {
      console.log(`[Groq API] ${action.toUpperCase()} code using model "${model}"...`);
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey.trim()}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          response_format: { type: 'json_object' },
          temperature: action === 'verify' ? 0.05 : 0.2,
          max_tokens: 4096,
        }),
      });

      if (!response.ok) {
        let errDetails = '';
        try {
          const errJson = await response.json();
          errDetails = errJson.error?.message || JSON.stringify(errJson);
        } catch {
          errDetails = await response.text();
        }

        console.warn(`[Groq API] Model "${model}" failed (${response.status}): ${errDetails}`);
        lastError = new Error(`Groq API error (${response.status}): ${errDetails}`);
        lastError.status = response.status;
        await sleep(300);
        continue;
      }

      const data = await response.json();
      const raw = data.choices?.[0]?.message?.content;
      if (!raw) continue;

      const parsed = JSON.parse(raw.trim());
      console.log(`[Groq API] Successfully processed ${action} with "${model}"!`);

      const isValid = typeof parsed.is_valid === 'boolean'
        ? parsed.is_valid
        : (parsed.status === 'verified');

      return {
        code: typeof parsed.code === 'string' ? parsed.code : '',
        explanation: typeof parsed.explanation === 'string' ? parsed.explanation : '',
        feedback: typeof parsed.feedback === 'string' ? parsed.feedback : null,
        is_valid: isValid,
        status: parsed.status || (isValid ? 'verified' : 'mismatch'),
        dependencies: Array.isArray(parsed.dependencies) ? parsed.dependencies.map(String) : [],
        model: `groq/${model}`,
      };
    } catch (err) {
      lastError = err;
      await sleep(300);
    }
  }

  throw lastError || new Error('Failed to process request with Groq.');
}

/**
 * Generate/Update/Verify code via Gemini with automatic retry for 503 high-demand spikes
 */
async function generateWithGemini(apiKey, { action, prompt, existingCode, language }) {
  const model = (process.env.GEMINI_MODEL || 'gemini-3.8-flash').trim().replace(/^models\//, '');
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const { systemPrompt, userPrompt } = buildPrompts({ action, prompt, existingCode, language });

  const requestBody = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: action === 'verify' ? 0.05 : 0.2,
      maxOutputTokens: 4096,
    },
  };

  const MAX_RETRIES = 3;
  let lastError = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      console.log(`[Gemini API] ${action.toUpperCase()} code from "${model}" (attempt ${attempt}/${MAX_RETRIES})...`);
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey.trim(),
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        let errorDetails = '';
        try {
          const errJson = await response.json();
          errorDetails = errJson.error?.message || JSON.stringify(errJson);
        } catch {
          errorDetails = await response.text();
        }

        if ((response.status === 503 || response.status === 429) && attempt < MAX_RETRIES) {
          const backoffMs = attempt * 1500;
          console.warn(`[Gemini API] ${model} busy (${response.status}). Retrying in ${backoffMs / 1000}s...`);
          await sleep(backoffMs);
          continue;
        }

        const error = new Error(`Gemini API error (${response.status}): ${errorDetails}`);
        error.status = response.status;
        throw error;
      }

      const data = await response.json();
      const rawContent = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawContent) {
        throw new Error('Empty response received from Gemini model.');
      }

      const parsed = JSON.parse(rawContent.trim());
      console.log(`[Gemini API] Successfully processed ${action} with "${model}"!`);

      const isValid = typeof parsed.is_valid === 'boolean'
        ? parsed.is_valid
        : (parsed.status === 'verified');

      return {
        code: typeof parsed.code === 'string' ? parsed.code : '',
        explanation: typeof parsed.explanation === 'string' ? parsed.explanation : '',
        feedback: typeof parsed.feedback === 'string' ? parsed.feedback : null,
        is_valid: isValid,
        status: parsed.status || (isValid ? 'verified' : 'mismatch'),
        dependencies: Array.isArray(parsed.dependencies) ? parsed.dependencies.map(String) : [],
        model: `gemini/${model}`,
      };
    } catch (err) {
      lastError = err;
      if (err.status !== 503 && err.status !== 429) {
        throw err;
      }
      if (attempt < MAX_RETRIES) {
        await sleep(attempt * 1500);
      }
    }
  }

  throw lastError || new Error('Gemini API is currently experiencing high demand. Please try again in a moment.');
}

/**
 * Universal code generator handler supporting 'generate', 'update', and 'verify'
 */
async function generateCodeWithGemini(arg1, arg2, arg3, arg4) {
  let prompt = '';
  let language = 'python';
  let action = 'generate';
  let existingCode = '';

  if (typeof arg1 === 'object' && arg1 !== null) {
    prompt = arg1.prompt || '';
    language = arg1.language || 'python';
    action = arg1.action || 'generate';
    existingCode = arg1.existingCode || arg1.existing_code || '';
  } else {
    prompt = arg1 || '';
    language = arg2 || 'python';
    action = arg3 || 'generate';
    existingCode = arg4 || '';
  }

  const groqKey = process.env.GROQ_API_KEY ? process.env.GROQ_API_KEY.trim() : '';
  const geminiKey = process.env.GEMINI_API_KEY ? process.env.GEMINI_API_KEY.trim() : '';

  const hasGroq = groqKey && groqKey !== 'YOUR_GROQ_API_KEY_HERE';
  const hasGemini = geminiKey && geminiKey !== 'YOUR_GEMINI_API_KEY_HERE';

  if (!hasGroq && !hasGemini) {
    const error = new Error('No API key configured. Please paste your GROQ_API_KEY or GEMINI_API_KEY in the .env file.');
    error.status = 500;
    throw error;
  }

  const payload = { action, prompt, existingCode, language };

  // Priority to Groq if key exists
  if (hasGroq) {
    try {
      return await generateWithGroq(groqKey, payload);
    } catch (err) {
      console.warn('[AI Engine] Groq error:', err.message);
      if (hasGemini) {
        console.log('[AI Engine] Falling back to Gemini API...');
        return await generateWithGemini(geminiKey, payload);
      }
      throw err;
    }
  }

  // Otherwise use Gemini
  return await generateWithGemini(geminiKey, payload);
}

module.exports = {
  generateCodeWithGemini,
};
