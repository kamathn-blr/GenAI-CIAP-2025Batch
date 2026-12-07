import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

function slugify(name) {
  return (name || 'engineering-estimate')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function exportEstimateToCsv(project) {
  const estimate = project.estimate || {};
  const components = estimate.components || [];
  const tools = estimate.toolsAndMaterials || [];
  const summary = estimate.costSummary || {};

  const escapeCsv = (val) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = [
    ['Project Name', project.projectName],
    ['Domain', project.domain],
    ['Complexity', project.complexity],
    ['Target Budget (INR)', project.budgetInr],
    ['Total Estimated Cost (INR)', summary.finalEstimatedCostInr ?? project.totalCostInr],
    ['Pricing Note', 'Approximate AI + Catalogue INR Estimates (not real-time vendor quotes)'],
    [],
    [
      'Type',
      'Category',
      'Name',
      'Quantity',
      'Unit Price (INR)',
      'Total Cost (INR)',
      'Purpose',
      'Alternatives',
    ],
    ...components.map((c) => [
      'Component',
      c.category,
      c.name,
      c.quantity,
      c.estimatedUnitPriceInr,
      c.totalCostInr,
      c.purpose,
      (c.alternatives || []).join(' | '),
    ]),
    ...tools.map((t) => [
      'Tool/Material',
      t.category,
      t.name,
      t.quantity,
      t.estimatedUnitPriceInr,
      t.totalCostInr,
      t.purpose,
      '',
    ]),
    [],
    ['Summary Item', 'Amount (INR)'],
    ['Components Subtotal', summary.componentsSubtotalInr ?? 0],
    ['Tools & Materials Subtotal', summary.toolsSubtotalInr ?? 0],
    ['Development & Prototyping Cost', summary.estimatedDevelopmentCostInr ?? 0],
    [`Contingency (${summary.contingencyPercentage ?? 10}%)`, summary.contingencyCostInr ?? 0],
    ['Final Estimated Project Cost', summary.finalEstimatedCostInr ?? 0],
  ];

  const csvContent = rows.map((row) => row.map(escapeCsv).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slugify(project.projectName)}-bom.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportEstimateToPdf(project) {
  const estimate = project.estimate || {};
  const components = estimate.components || [];
  const tools = estimate.toolsAndMaterials || [];
  const summary = estimate.costSummary || {};
  const budget = estimate.budgetComparison || {};
  const suggestions = estimate.costReductionSuggestions || [];

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const fmt = (n) => `INR ${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

  // Header bar
  doc.setFillColor(79, 70, 229);
  doc.rect(0, 0, 595, 76, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text('Engineering Project Cost & Component Estimate', 40, 34);
  doc.setFontSize(10);
  doc.text(
    `${project.projectName}  |  ${project.domain} (${project.complexity})`,
    40,
    54
  );

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9.5);
  const overviewLines = doc.splitTextToSize(
    estimate.projectOverview || project.projectDescription || '',
    515
  );
  doc.text(overviewLines, 40, 98);

  let yPos = 104 + overviewLines.length * 12;

  // Disclaimer box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(40, yPos, 515, 26, 4, 4, 'FD');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Note: Unit prices are approximate INR estimates (AI + reference catalogue). Verify supplier quotes before procurement.',
    48,
    yPos + 16
  );

  yPos += 40;

  // Budget Summary Table
  autoTable(doc, {
    startY: yPos,
    head: [['Cost Breakdown Metric', 'Amount']],
    body: [
      ['Target Student/Project Budget', fmt(budget.targetBudgetInr ?? project.budgetInr)],
      ['Components Subtotal', fmt(summary.componentsSubtotalInr)],
      ['Tools & Consumables Subtotal', fmt(summary.toolsSubtotalInr)],
      ['Development & Prototyping Cost', fmt(summary.estimatedDevelopmentCostInr)],
      [`Contingency Buffer (${summary.contingencyPercentage ?? 10}%)`, fmt(summary.contingencyCostInr)],
      ['FINAL ESTIMATED PROJECT COST', fmt(summary.finalEstimatedCostInr)],
      [
        'Budget Variance',
        budget.withinBudget
          ? `Under budget by ${fmt(budget.differenceInr)} (${budget.utilizationPercentage}% used)`
          : `Over budget by ${fmt(Math.abs(budget.differenceInr || 0))} (${budget.utilizationPercentage}% used)`,
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [79, 70, 229], fontSize: 9.5 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 40, right: 40 },
  });

  // Components Table
  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 18,
    head: [['Component', 'Category', 'Qty', 'Unit Est.', 'Total', 'Purpose']],
    body: components.map((c) => [
      c.name,
      c.category,
      String(c.quantity),
      fmt(c.estimatedUnitPriceInr),
      fmt(c.totalCostInr),
      c.purpose,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [30, 41, 59], fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
    columnStyles: {
      0: { cellWidth: 115 },
      1: { cellWidth: 85 },
      2: { cellWidth: 30, halign: 'center' },
      3: { cellWidth: 55, halign: 'right' },
      4: { cellWidth: 55, halign: 'right' },
      5: { cellWidth: 175 },
    },
    margin: { left: 40, right: 40 },
  });

  // Tools Table
  if (tools.length > 0) {
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 16,
      head: [['Tools & Materials', 'Qty', 'Unit Est.', 'Total', 'Purpose']],
      body: tools.map((t) => [
        t.name,
        String(t.quantity),
        fmt(t.estimatedUnitPriceInr),
        fmt(t.totalCostInr),
        t.purpose,
      ]),
      theme: 'striped',
      headStyles: { fillColor: [51, 65, 85], fontSize: 8.5 },
      bodyStyles: { fontSize: 8 },
      margin: { left: 40, right: 40 },
    });
  }

  // Cost Reduction Suggestions
  if (suggestions.length > 0) {
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 16,
      head: [['AI Cost-Reduction Suggestion', 'Details', 'Est. Savings']],
      body: suggestions.map((s) => [s.title, s.description, fmt(s.estimatedSavingsInr)]),
      theme: 'grid',
      headStyles: { fillColor: [16, 185, 129], fontSize: 8.5 },
      bodyStyles: { fontSize: 8 },
      margin: { left: 40, right: 40 },
    });
  }

  doc.save(`${slugify(project.projectName)}-estimate.pdf`);
}
