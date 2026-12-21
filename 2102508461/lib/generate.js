// The generation steps shared by the website route and the API route.
import { randomUUID } from 'node:crypto';
import { ApiError } from './http.js';
import { generateFlowchart } from './gemini.js';
import { toMermaid } from './flowchart.js';
import { sendWebhook } from './webhook.js';

export const OUTPUTS = ['flowchart', 'algorithm', 'both'];

export async function createFlowchart(input, client, webhookUrl, output = 'flowchart') {
  if (!OUTPUTS.includes(output)) {
    throw new ApiError(400, 'invalid_output', `"output" must be one of: ${OUTPUTS.join(', ')}.`);
  }
  const logic = typeof input === 'string' ? input.trim() : '';
  if (logic.length < 5 || logic.length > 4000) {
    throw new ApiError(400, 'invalid_logic', '"logic" must be text between 5 and 4000 characters.');
  }

  const requestId = randomUUID();
  const info = { request_id: requestId, client };

  let chart;
  try {
    chart = await generateFlowchart(logic);
  } catch (error) {
    if (webhookUrl) {
      await sendWebhook(webhookUrl, 'flowchart.failed', { ...info, error: error.code || 'internal_error' });
    }
    throw error;
  }

  const { algorithm, ...flowchart } = chart;
  const result = { output, title: flowchart.title };
  if (output !== 'flowchart') result.algorithm = algorithm;
  if (output !== 'algorithm') result.flowchart = { ...flowchart, mermaid: toMermaid(flowchart) };

  const webhook = webhookUrl
    ? await sendWebhook(webhookUrl, 'flowchart.generated', { ...info, ...result })
    : null;

  return { success: true, request_id: requestId, ...result, webhook };
}
