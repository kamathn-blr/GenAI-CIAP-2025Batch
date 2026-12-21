import crypto from 'node:crypto';
import { aiChatSchema } from '../utils/validators.js';
import { askAssistantWithGemini } from '../services/geminiService.js';
import { getProjectById } from '../services/projectService.js';
import { getDb } from '../db/database.js';

export async function chatWithAssistant(req, res, next) {
  try {
    const { projectId, question, projectContext, history } = aiChatSchema.parse(req.body);

    let resolvedContext = projectContext || null;
    if (projectId && !resolvedContext) {
      const project = getProjectById(projectId);
      if (project) {
        resolvedContext = {
          projectName: project.projectName,
          domain: project.domain,
          complexity: project.complexity,
          budgetInr: project.budgetInr,
          totalCostInr: project.totalCostInr,
          ...project.estimate,
        };
      }
    }

    const answer = await askAssistantWithGemini({
      question,
      projectContext: resolvedContext,
      history,
    });

    const createdAt = new Date().toISOString();
    const db = getDb();
    db.prepare(
      `INSERT INTO ai_chats (id, project_id, question, answer, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      `chat_${crypto.randomUUID().slice(0, 12)}`,
      projectId || null,
      question,
      answer,
      createdAt
    );

    return res.status(200).json({
      success: true,
      data: {
        answer,
        projectId: projectId || null,
        createdAt,
      },
    });
  } catch (err) {
    return next(err);
  }
}
