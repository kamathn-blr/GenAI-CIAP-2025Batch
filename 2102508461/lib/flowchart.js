// Checks a flowchart (nodes + edges) and converts it into export formats.
// The Mermaid code is built here, not by the AI, so its syntax is always correct.
import { ApiError } from './http.js';

export const NODE_TYPES = ['start', 'end', 'process', 'decision', 'input', 'output'];
export const EXPORT_FORMATS = ['mermaid', 'json', 'dot', 'text'];

const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function validateFlowchart(data) {
  const fail = (message) => {
    throw new ApiError(400, 'invalid_flowchart', message);
  };

  if (!data || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) {
    fail('A flowchart needs a "nodes" array and an "edges" array.');
  }
  if (data.nodes.length < 2 || data.nodes.length > 60) fail('A flowchart needs 2 to 60 nodes.');
  if (data.edges.length < 1 || data.edges.length > 120) fail('A flowchart needs 1 to 120 edges.');

  const ids = new Map(); // original id -> safe id (n1, n2, ...)
  const nodes = data.nodes.map((node, index) => {
    const oldId = clean(node?.id, 80);
    const label = clean(node?.label, 200);
    if (!oldId || ids.has(oldId)) fail('Every node needs a unique "id".');
    if (!NODE_TYPES.includes(node.type)) fail(`Node type must be one of: ${NODE_TYPES.join(', ')}.`);
    if (!label) fail('Every node needs a "label".');
    ids.set(oldId, `n${index + 1}`);
    return { id: `n${index + 1}`, type: node.type, label };
  });

  const edges = data.edges.map((edge) => {
    const from = ids.get(clean(edge?.from, 80));
    const to = ids.get(clean(edge?.to, 80));
    if (!from || !to) fail('Every edge must connect two existing node ids.');
    return { from, to, label: clean(edge.label, 40) };
  });

  if (nodes.filter((n) => n.type === 'start').length !== 1) fail('There must be exactly one start node.');
  if (!nodes.some((n) => n.type === 'end')) fail('There must be at least one end node.');

  for (const node of nodes) {
    const outgoing = edges.filter((e) => e.from === node.id);
    if (node.type !== 'end' && outgoing.length === 0) fail(`"${node.label}" has no outgoing arrow.`);
    if (node.type === 'decision' && (outgoing.length < 2 || outgoing.some((e) => !e.label))) {
      fail(`Decision "${node.label}" needs at least two labelled arrows.`);
    }
  }

  const reached = new Set([nodes.find((n) => n.type === 'start').id]);
  for (const id of reached) {
    edges.filter((e) => e.from === id).forEach((e) => reached.add(e.to));
  }
  if (reached.size !== nodes.length) fail('Some nodes cannot be reached from the start node.');

  return { title: clean(data.title, 120) || 'Flowchart', nodes, edges };
}

// Mermaid needs these characters written as codes inside labels.
const mermaidText = (text) =>
  text.replace(/[#"<>&`\\]/g, (c) => (c === '`' ? "'" : `#${c.charCodeAt(0)};`));

export function toMermaid({ nodes, edges }) {
  const shapes = {
    start: ['(["', '"])'],
    end: ['(["', '"])'],
    process: ['["', '"]'],
    decision: ['{"', '"}'],
    input: ['[/"', '"/]'],
    output: ['[/"', '"/]'],
  };
  const lines = ['flowchart TD'];
  for (const node of nodes) {
    const [open, close] = shapes[node.type];
    lines.push(`  ${node.id}${open}${mermaidText(node.label)}${close}`);
  }
  for (const edge of edges) {
    const label = edge.label ? `|"${mermaidText(edge.label)}"|` : '';
    lines.push(`  ${edge.from} -->${label} ${edge.to}`);
  }
  return lines.join('\n');
}

function toDot({ title, nodes, edges }) {
  const shapes = { start: 'oval', end: 'oval', process: 'box', decision: 'diamond', input: 'parallelogram', output: 'parallelogram' };
  const quote = (text) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  return [
    `digraph ${quote(title)} {`,
    ...nodes.map((n) => `  ${n.id} [shape=${shapes[n.type]}, label=${quote(n.label)}];`),
    ...edges.map((e) => `  ${e.from} -> ${e.to}${e.label ? ` [label=${quote(e.label)}]` : ''};`),
    '}',
  ].join('\n');
}

function toText({ title, nodes, edges }) {
  const name = new Map(nodes.map((n) => [n.id, n.label]));
  return [
    title,
    ...nodes.map((n) => {
      const next = edges
        .filter((e) => e.from === n.id)
        .map((e) => `${e.label ? `[${e.label}] ` : ''}${name.get(e.to)}`);
      return `- (${n.type}) ${n.label}${next.length ? ` -> ${next.join(' | ')}` : ''}`;
    }),
  ].join('\n');
}

export function exportFlowchart(chart, format) {
  if (format === 'mermaid') return toMermaid(chart);
  if (format === 'dot') return toDot(chart);
  if (format === 'text') return toText(chart);
  if (format === 'json') return JSON.stringify(chart, null, 2);
  throw new ApiError(400, 'invalid_format', `"format" must be one of: ${EXPORT_FORMATS.join(', ')}.`);
}
