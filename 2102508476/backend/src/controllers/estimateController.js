import crypto from 'node:crypto';
import { estimateInputSchema } from '../utils/validators.js';
import { generateProjectEstimateWithGemini } from '../services/geminiService.js';
import { calculateEstimateTotals } from '../services/costCalculator.js';
import { createProjectRecord, getProjectById } from '../services/projectService.js';
import { dispatchWebhookEvent } from '../services/webhookService.js';
import { AppError } from '../utils/errors.js';

export async function generateEstimate(req, res, next) {
  try {
    const input = estimateInputSchema.parse(req.body);
    const aiRawEstimate = await generateProjectEstimateWithGemini(input);
    const calculatedEstimate = calculateEstimateTotals(aiRawEstimate, input.budgetInr);

    let savedRecord;
    if (input.saveProject) {
      savedRecord = createProjectRecord(input, calculatedEstimate);
    } else {
      const now = new Date().toISOString();
      savedRecord = {
        id: `est_${crypto.randomUUID().slice(0, 12)}`,
        projectName: input.projectName,
        projectDescription: input.projectDescription,
        domain: input.domain,
        complexity: input.complexity,
        budgetInr: input.budgetInr,
        requirements: input.requirements,
        expectedFeatures: input.expectedFeatures,
        totalCostInr: calculatedEstimate.costSummary.finalEstimatedCostInr,
        estimate: calculatedEstimate,
        createdAt: now,
        updatedAt: now,
      };
    }

    // Dispatch estimate.completed webhook notifications cleanly without failing estimate response
    let webhookDeliveries = [];
    try {
      webhookDeliveries = await dispatchWebhookEvent('estimate.completed', {
        event: 'estimate.completed',
        estimateId: savedRecord.id,
        projectName: savedRecord.projectName,
        estimatedCost: savedRecord.totalCostInr,
        currency: 'INR',
        status: 'completed',
        timestamp: new Date().toISOString(),
      });
    } catch {
      // Logged internally by webhookService
    }

    return res.status(201).json({
      success: true,
      data: savedRecord,
      meta: {
        saved: input.saveProject,
        webhooksTriggered: webhookDeliveries.length,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getEstimate(req, res, next) {
  try {
    const { id } = req.params;
    const project = getProjectById(id);
    if (!project) {
      throw new AppError(404, 'ESTIMATE_NOT_FOUND', `Estimate with ID "${id}" was not found.`);
    }

    return res.status(200).json({
      success: true,
      data: project,
    });
  } catch (err) {
    return next(err);
  }
}
