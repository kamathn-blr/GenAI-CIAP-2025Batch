import crypto from 'node:crypto';
import { findCatalogueMatch } from '../data/componentCatalogue.js';

function roundInr(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num);
}

function roundOneDecimal(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

/**
 * Deterministically computes component totals, subtotals, contingency,
 * final estimated budget, category distribution, and budget utilization.
 * Never trusts AI-generated totals.
 */
export function calculateEstimateTotals(rawEstimate, userBudgetInr = 0) {
  const targetBudget = Math.max(0, Number(userBudgetInr) || 0);

  const normalizedComponents = (rawEstimate.components || []).map((comp) => {
    const quantity = Math.max(1, Math.round(Number(comp.quantity) || 1));
    const unitPrice = roundInr(comp.estimatedUnitPriceInr ?? comp.unitPriceInr ?? 0);
    const totalCost = roundInr(quantity * unitPrice);
    const catalogueMatch = findCatalogueMatch(comp.name);

    return {
      id: comp.id || crypto.randomUUID(),
      category: (comp.category || 'General Components').trim(),
      name: (comp.name || 'Unnamed Component').trim(),
      quantity,
      estimatedUnitPriceInr: unitPrice,
      totalCostInr: totalCost,
      purpose: (comp.purpose || 'Core project component').trim(),
      alternatives: Array.isArray(comp.alternatives)
        ? comp.alternatives.map((a) => String(a).trim()).filter(Boolean)
        : [],
      catalogueMatched: Boolean(catalogueMatch),
      catalogueReferenceInr: catalogueMatch ? catalogueMatch.unitPriceInr : null,
      priceType: 'approximate_estimate',
    };
  });

  const normalizedTools = (rawEstimate.toolsAndMaterials || []).map((tool) => {
    const quantity = Math.max(1, Math.round(Number(tool.quantity) || 1));
    const unitPrice = roundInr(
      tool.estimatedUnitPriceInr ?? tool.estimatedCostInr ?? tool.unitPriceInr ?? 0
    );
    const totalCost = roundInr(quantity * unitPrice);

    return {
      id: tool.id || crypto.randomUUID(),
      name: (tool.name || 'Unnamed Tool/Material').trim(),
      category: (tool.category || 'Tools & Consumables').trim(),
      quantity,
      estimatedUnitPriceInr: unitPrice,
      totalCostInr: totalCost,
      purpose: (tool.purpose || 'Assembly and testing support').trim(),
    };
  });

  const componentsSubtotalInr = normalizedComponents.reduce(
    (sum, item) => sum + item.totalCostInr,
    0
  );
  const toolsSubtotalInr = normalizedTools.reduce(
    (sum, item) => sum + item.totalCostInr,
    0
  );
  const developmentCostInr = roundInr(rawEstimate.estimatedDevelopmentCostInr ?? 0);

  const baseSubtotalInr = componentsSubtotalInr + toolsSubtotalInr + developmentCostInr;

  const contingencyPercentage = Math.min(
    35,
    Math.max(0, roundOneDecimal(Number(rawEstimate.contingencyPercentage ?? 10)))
  );
  const contingencyCostInr = roundInr((baseSubtotalInr * contingencyPercentage) / 100);
  const finalEstimatedCostInr = baseSubtotalInr + contingencyCostInr;

  const remainingBudgetInr = targetBudget - finalEstimatedCostInr;
  const utilizationPercentage =
    targetBudget > 0 ? roundOneDecimal((finalEstimatedCostInr / targetBudget) * 100) : 0;

  let budgetStatus = 'within_budget';
  if (targetBudget > 0) {
    if (finalEstimatedCostInr > targetBudget) {
      budgetStatus = 'over_budget';
    } else if (utilizationPercentage >= 85) {
      budgetStatus = 'near_limit';
    }
  }

  // Group category breakdown across components + tools + dev + contingency
  const categoryMap = new Map();
  for (const comp of normalizedComponents) {
    categoryMap.set(
      comp.category,
      (categoryMap.get(comp.category) || 0) + comp.totalCostInr
    );
  }
  if (toolsSubtotalInr > 0) {
    categoryMap.set(
      'Tools & Consumables',
      (categoryMap.get('Tools & Consumables') || 0) + toolsSubtotalInr
    );
  }
  if (developmentCostInr > 0) {
    categoryMap.set('Development & Prototyping', developmentCostInr);
  }
  if (contingencyCostInr > 0) {
    categoryMap.set('Contingency Buffer', contingencyCostInr);
  }

  const categoryBreakdown = Array.from(categoryMap.entries())
    .map(([category, amountInr]) => ({
      category,
      amountInr,
      percentage:
        finalEstimatedCostInr > 0
          ? roundOneDecimal((amountInr / finalEstimatedCostInr) * 100)
          : 0,
    }))
    .sort((a, b) => b.amountInr - a.amountInr);

  return {
    projectOverview: rawEstimate.projectOverview || '',
    components: normalizedComponents,
    toolsAndMaterials: normalizedTools,
    costSummary: {
      currency: 'INR',
      componentsSubtotalInr,
      toolsSubtotalInr,
      estimatedDevelopmentCostInr: developmentCostInr,
      baseSubtotalInr,
      contingencyPercentage,
      contingencyCostInr,
      finalEstimatedCostInr,
    },
    budgetComparison: {
      targetBudgetInr: targetBudget,
      estimatedCostInr: finalEstimatedCostInr,
      differenceInr: remainingBudgetInr,
      utilizationPercentage,
      withinBudget: targetBudget > 0 ? finalEstimatedCostInr <= targetBudget : true,
      status: budgetStatus,
    },
    categoryBreakdown,
    costReductionSuggestions: Array.isArray(rawEstimate.costReductionSuggestions)
      ? rawEstimate.costReductionSuggestions.map((s) => ({
          title: String(s.title || 'Cost optimization'),
          description: String(s.description || ''),
          estimatedSavingsInr: roundInr(s.estimatedSavingsInr ?? 0),
        }))
      : [],
    implementationPhases: Array.isArray(rawEstimate.implementationPhases)
      ? rawEstimate.implementationPhases.map((p) => String(p))
      : [],
    riskFactors: Array.isArray(rawEstimate.riskFactors)
      ? rawEstimate.riskFactors.map((r) => String(r))
      : [],
    pricingDisclaimer:
      'Component prices are AI-generated approximate INR estimates grounded against the configurable reference catalogue — not real-time vendor quotes. Totals are calculated deterministically by the backend.',
  };
}
