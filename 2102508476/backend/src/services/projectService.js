import crypto from 'node:crypto';
import { getDb } from '../db/database.js';
import { calculateEstimateTotals } from './costCalculator.js';

function mapRowToProject(row) {
  if (!row) return null;
  const estimate = JSON.parse(row.estimate_json);
  return {
    id: row.id,
    projectName: row.name,
    projectDescription: row.description,
    domain: row.domain,
    complexity: row.complexity,
    budgetInr: row.budget_inr,
    requirements: row.requirements,
    expectedFeatures: row.expected_features,
    totalCostInr: row.total_cost_inr,
    estimate,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createProjectRecord(input, rawEstimate) {
  const db = getDb();
  const id = input.id || `proj_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  const calculated = calculateEstimateTotals(rawEstimate, input.budgetInr);

  db.prepare(
    `INSERT INTO projects
     (id, name, description, domain, complexity, budget_inr, requirements, expected_features, estimate_json, total_cost_inr, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.projectName,
    input.projectDescription,
    input.domain,
    input.complexity,
    Number(input.budgetInr) || 0,
    input.requirements || '',
    input.expectedFeatures || '',
    JSON.stringify(calculated),
    calculated.costSummary.finalEstimatedCostInr,
    now,
    now
  );

  return getProjectById(id);
}

export function getProjectById(id) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  return mapRowToProject(row);
}

export function listProjects({ domain, complexity, search } = {}) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (domain && domain !== 'All') {
    conditions.push('domain = ?');
    params.push(domain);
  }
  if (complexity && complexity !== 'All') {
    conditions.push('complexity = ?');
    params.push(complexity);
  }
  if (search && search.trim()) {
    conditions.push('(LOWER(name) LIKE ? OR LOWER(description) LIKE ?)');
    const term = `%${search.trim().toLowerCase()}%`;
    params.push(term, term);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM projects ${whereClause} ORDER BY updated_at DESC`)
    .all(...params);

  return rows.map(mapRowToProject);
}

export function updateProjectRecord(id, patch) {
  const existing = getProjectById(id);
  if (!existing) return null;

  const nextName = patch.projectName ?? existing.projectName;
  const nextDesc = patch.projectDescription ?? existing.projectDescription;
  const nextDomain = patch.domain ?? existing.domain;
  const nextComplexity = patch.complexity ?? existing.complexity;
  const nextBudget =
    patch.budgetInr !== undefined ? Number(patch.budgetInr) : existing.budgetInr;
  const nextReq = patch.requirements ?? existing.requirements;
  const nextFeatures = patch.expectedFeatures ?? existing.expectedFeatures;

  const rawEstimate = patch.estimate
    ? {
        ...existing.estimate,
        ...patch.estimate,
      }
    : existing.estimate;

  const recalculated = calculateEstimateTotals(rawEstimate, nextBudget);
  const updatedAt = new Date().toISOString();

  const db = getDb();
  db.prepare(
    `UPDATE projects
     SET name = ?, description = ?, domain = ?, complexity = ?, budget_inr = ?,
         requirements = ?, expected_features = ?, estimate_json = ?, total_cost_inr = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    nextName,
    nextDesc,
    nextDomain,
    nextComplexity,
    nextBudget,
    nextReq,
    nextFeatures,
    JSON.stringify(recalculated),
    recalculated.costSummary.finalEstimatedCostInr,
    updatedAt,
    id
  );

  return getProjectById(id);
}

export function deleteProjectRecord(id) {
  const db = getDb();
  const result = db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  return result.changes > 0;
}
