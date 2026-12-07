import { GoogleGenAI, Type } from '@google/genai';
import { env, isGeminiConfigured } from '../config/env.js';
import { formatCatalogueForPrompt } from '../data/componentCatalogue.js';
import { AppError } from '../utils/errors.js';

let aiClient = null;

const RETRYABLE_STATUSES = new Set([429, 503]);
const RETRY_DELAYS_MS = [1000, 3000];

function getErrorStatus(error) {
  return Number(error?.status ?? error?.statusCode ?? error?.response?.status) || 0;
}

function isTimeoutError(error) {
  return error?.name === 'TimeoutError' || error?.code === 'ETIMEDOUT';
}

function isRetryableError(error) {
  return isTimeoutError(error) || RETRYABLE_STATUSES.has(getErrorStatus(error));
}

function isAuthError(error) {
  const status = getErrorStatus(error);
  const message = error?.message?.toLowerCase() || '';
  return status === 401 || status === 403 || message.includes('api key');
}

function withTimeout(operation, timeoutMs) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error('Gemini request timed out');
      error.name = 'TimeoutError';
      error.code = 'ETIMEDOUT';
      reject(error);
    }, timeoutMs);
  });

  return Promise.race([Promise.resolve().then(operation), timeout]).finally(() => {
    clearTimeout(timer);
  });
}

export async function withGeminiResilience(
  operation,
  {
    model = env.geminiModel,
    fallbackModel = env.geminiFallbackModel,
    timeoutMs = 25000,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  } = {}
) {
  const models = [model];
  if (fallbackModel && fallbackModel !== model) models.push(fallbackModel);
  let lastError;

  for (const [modelIndex, currentModel] of models.entries()) {
    const attempts = modelIndex === 0 ? 3 : 1;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        return await withTimeout(() => operation(currentModel), timeoutMs);
      } catch (error) {
        lastError = error;
        if (isAuthError(error) || !isRetryableError(error)) throw error;
        if (attempt < attempts - 1) await sleep(RETRY_DELAYS_MS[attempt]);
      }
    }
  }

  throw new AppError(
    503,
    'AI_BUSY',
    'The AI service is busy right now. Please try again in a moment.'
  );
}

function getAiClient() {
  if (!isGeminiConfigured()) {
    throw new AppError(
      503,
      'GEMINI_NOT_CONFIGURED',
      'Google Gemini API key is not configured on the server. Set GEMINI_API_KEY in backend/.env and restart the backend.'
    );
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
  }
  return aiClient;
}

const estimateResponseSchema = {
  type: Type.OBJECT,
  properties: {
    projectOverview: {
      type: Type.STRING,
      description: 'Concise 2-4 sentence technical overview of the engineering solution.',
    },
    components: {
      type: Type.ARRAY,
      description: 'Required hardware/software components and materials with approximate INR unit prices.',
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          name: { type: Type.STRING },
          quantity: { type: Type.INTEGER },
          estimatedUnitPriceInr: {
            type: Type.NUMBER,
            description: 'Approximate unit price in Indian Rupees (INR).',
          },
          purpose: { type: Type.STRING },
          alternatives: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '1-3 viable alternative or lower-cost components.',
          },
        },
        required: [
          'category',
          'name',
          'quantity',
          'estimatedUnitPriceInr',
          'purpose',
          'alternatives',
        ],
      },
    },
    toolsAndMaterials: {
      type: Type.ARRAY,
      description: 'Required tools, consumables, fasteners, wiring, or fabrication supplies.',
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          category: { type: Type.STRING },
          quantity: { type: Type.INTEGER },
          estimatedUnitPriceInr: { type: Type.NUMBER },
          purpose: { type: Type.STRING },
        },
        required: ['name', 'category', 'quantity', 'estimatedUnitPriceInr', 'purpose'],
      },
    },
    estimatedDevelopmentCostInr: {
      type: Type.NUMBER,
      description:
        'Estimated prototyping, PCB/3D-print fabrication, testing, or cloud setup cost in INR (0 if purely student DIY without external fabrication).',
    },
    contingencyPercentage: {
      type: Type.NUMBER,
      description: 'Recommended contingency buffer percentage between 5 and 20.',
    },
    costReductionSuggestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          estimatedSavingsInr: { type: Type.NUMBER },
        },
        required: ['title', 'description', 'estimatedSavingsInr'],
      },
    },
    implementationPhases: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    riskFactors: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    'projectOverview',
    'components',
    'toolsAndMaterials',
    'estimatedDevelopmentCostInr',
    'contingencyPercentage',
    'costReductionSuggestions',
    'implementationPhases',
    'riskFactors',
  ],
};

function handleGeminiError(error) {
  if (error instanceof AppError) throw error;
  const msg = error?.message || 'Gemini API request failed';
  const status = error?.status || 502;
  if (msg.toLowerCase().includes('api key') || status === 401 || status === 403) {
    throw new AppError(
      502,
      'GEMINI_AUTH_ERROR',
      'Gemini API authentication failed. Please verify your GEMINI_API_KEY in backend/.env.'
    );
  }
  if (status === 429) {
    throw new AppError(
      429,
      'GEMINI_RATE_LIMIT',
      'Gemini API rate limit or quota exceeded. Please try again shortly.'
    );
  }
  throw new AppError(502, 'GEMINI_API_ERROR', `Gemini AI service error: ${msg}`);
}

export async function generateProjectEstimateWithGemini(input) {
  const ai = getAiClient();
  const catalogueContext = formatCatalogueForPrompt(input.domain);

  const prompt = `
You are a senior engineering project architect and procurement estimator in India.
Analyze the following engineering project and produce a realistic, itemized Bill of Materials (BOM), tools/consumables, development cost, contingency percentage, and cost-reduction advice in Indian Rupees (INR).

IMPORTANT RULES:
1. Never claim prices are live or real-time market quotes. All prices must be realistic, approximate student/maker INR estimates.
2. Prefer using the reference catalogue prices below whenever a matching component fits the project.
3. Do NOT compute final totals yourself — only provide accurate per-unit approximate prices and quantities; the backend will compute all totals.
4. Match the complexity level (${input.complexity}) and keep the target budget (₹${input.budgetInr}) in mind, while remaining technically honest if the target budget is tight.
5. Include practical, specific alternatives for each component.
6. Every voltage rail must have a compatible power source in the parts list (e.g. do not choose a 12V pump with only a 3.7V battery; include a converter or choose a matching part).
7. Right-size parts to the project (do not choose a 4-channel module when 1 channel is enough).

REFERENCE CATALOGUE (Approximate INR baselines):
${catalogueContext}

PROJECT SPECIFICATION:
- Project Name: ${input.projectName}
- Engineering Domain: ${input.domain}
- Complexity Level: ${input.complexity}
- Target Budget: ₹${input.budgetInr} INR
- Description: ${input.projectDescription}
- Technical Requirements: ${input.requirements}
- Expected Features: ${input.expectedFeatures}
`.trim();

  try {
    const response = await withGeminiResilience((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0.3,
          responseMimeType: 'application/json',
          responseSchema: estimateResponseSchema,
        },
      })
    );

    const rawText = response.text;
    if (!rawText) {
      throw new AppError(502, 'GEMINI_EMPTY_RESPONSE', 'Gemini returned an empty response.');
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new AppError(
        502,
        'GEMINI_INVALID_JSON',
        'Gemini returned malformed JSON that could not be parsed.'
      );
    }

    return parsed;
  } catch (error) {
    handleGeminiError(error);
  }
}

export async function askAssistantWithGemini({ question, projectContext, history = [] }) {
  const ai = getAiClient();

  const contextBlock = projectContext
    ? `ACTIVE PROJECT CONTEXT:
Name: ${projectContext.projectName || projectContext.name || 'Engineering Project'}
Domain: ${projectContext.domain || 'General'} | Complexity: ${projectContext.complexity || 'N/A'}
Target Budget: ₹${projectContext.budgetInr ?? projectContext.budgetComparison?.targetBudgetInr ?? 'N/A'}
Estimated Total Cost: ₹${projectContext.costSummary?.finalEstimatedCostInr ?? projectContext.totalCostInr ?? 'N/A'}
Components:
${(projectContext.components || [])
  .map(
    (c) =>
      `- ${c.name} (${c.category}): qty ${c.quantity} × ~₹${c.estimatedUnitPriceInr} = ₹${c.totalCostInr} | Purpose: ${c.purpose}${
        c.alternatives?.length ? ` | Alternatives: ${c.alternatives.join(', ')}` : ''
      }`
  )
  .join('\n')}
Tools & Materials:
${(projectContext.toolsAndMaterials || [])
  .map((t) => `- ${t.name}: qty ${t.quantity} × ~₹${t.estimatedUnitPriceInr} = ₹${t.totalCostInr}`)
  .join('\n')}`
    : 'No specific project loaded. Answer as a general engineering project mentor for Indian engineering students.';

  const conversationHistory = history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const prompt = `
You are an expert Engineering Project Mentor & Cost Optimization Assistant.
Answer clearly, concisely, and practically in markdown. Use INR (₹) for costs. Always remind briefly when citing component prices that prices are approximate estimates.

${contextBlock}

${conversationHistory ? `RECENT CONVERSATION:\n${conversationHistory}\n` : ''}
USER QUESTION:
${question}
`.trim();

  try {
    const response = await withGeminiResilience((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0.4,
        },
      })
    );

    const answer = response.text?.trim();
    if (!answer) {
      throw new AppError(502, 'GEMINI_EMPTY_RESPONSE', 'Gemini returned an empty response.');
    }
    return answer;
  } catch (error) {
    handleGeminiError(error);
  }
}
