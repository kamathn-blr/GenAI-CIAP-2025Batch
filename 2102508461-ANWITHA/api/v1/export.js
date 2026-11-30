// POST /api/v1/export - convert a flowchart into mermaid, json, dot or text.
import { endpoint, json, readJson } from '../../lib/http.js';
import { requireApiKey } from '../../lib/auth.js';
import { exportFlowchart, validateFlowchart } from '../../lib/flowchart.js';

export default endpoint('POST', async (request) => {
  requireApiKey(request, 'export');
  const body = await readJson(request);
  const chart = validateFlowchart(body.flowchart);
  const format = body.format || 'mermaid';
  const content = exportFlowchart(chart, format);
  return json(200, { success: true, format, content });
});
