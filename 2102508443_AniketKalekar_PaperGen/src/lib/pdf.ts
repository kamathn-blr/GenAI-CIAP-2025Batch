import { jsPDF } from "jspdf";
import type { PaperData } from "@/components/PaperPreview";
import { formatDistributionSummary } from "@/lib/marksValidation";
import { latexToReadableText } from "@/lib/latexToText";

interface PdfOptions {
  includeAnswerKey?: boolean;
}

export function buildPaperPdfDocument(paper: PaperData, options: PdfOptions = {}) {
  const { includeAnswerKey = false } = options;
  const doc = new jsPDF({ unit: "mm", format: "a4" });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  const footerY = pageHeight - 12;
  const maxY = pageHeight - 20;

  let y = margin;

  function ensureSpace(neededHeight: number) {
    if (y + neededHeight > maxY) {
      doc.addPage();
      y = margin;
    }
  }

  // Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  const titleLines = doc.splitTextToSize(paper.title || "Question Paper", contentWidth);
  doc.text(titleLines, pageWidth / 2, y, { align: "center" });
  y += titleLines.length * 7 + 2;

  // Subject / Date / Total Marks header
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const dateStr = paper.created_at
    ? new Date(paper.created_at).toLocaleDateString()
    : new Date().toLocaleDateString();
  const totalMarks = paper.config?.totalMarks ?? "—";
  const distSummary = formatDistributionSummary(paper.config?.distribution);
  const totalLabel = distSummary
    ? `Total: ${totalMarks} marks | ${distSummary}`
    : `Total Marks: ${totalMarks}`;
  const difficulty = paper.config?.difficulty
    ? `${paper.config.difficulty.charAt(0).toUpperCase()}${paper.config.difficulty.slice(1)}`
    : "Standard";

  doc.text(`Date: ${dateStr}`, margin, y);
  doc.text(`Difficulty: ${difficulty}`, pageWidth / 2, y, { align: "center" });
  doc.text(totalLabel, pageWidth - margin, y, { align: "right" });
  y += 4;

  doc.setDrawColor(180);
  doc.line(margin, y, pageWidth - margin, y);
  y += 7;

  // Instructions
  doc.setFont("helvetica", "italic");
  doc.setFontSize(9.5);
  doc.setTextColor(80);
  doc.text(
    "Instructions: Answer all questions. Marks for each question are indicated on the right.",
    margin,
    y
  );
  doc.setTextColor(0);
  y += 8;

  // Sections & Questions
  for (const section of paper.questions) {
    ensureSpace(14);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.text(section.title.toUpperCase(), margin, y);
    y += 6;

    section.questions.forEach((q, idx) => {
      const marksLabel = `[${q.marks} ${q.marks === 1 ? "mark" : "marks"}]`;
      const questionWidth = contentWidth - 26;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10.5);
      const qLines = doc.splitTextToSize(
        `${idx + 1}. ${latexToReadableText(q.text)}`,
        questionWidth
      );

      const optionsHeight =
        q.type === "mcq" && q.options ? q.options.length * 5.5 + 2 : 0;
      const needed = qLines.length * 5.5 + optionsHeight + 4;
      ensureSpace(needed);

      doc.text(qLines, margin, y);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.text(marksLabel, pageWidth - margin, y, { align: "right" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10.5);

      y += qLines.length * 5.5 + 1.5;

      if (q.type === "mcq" && q.options && q.options.length > 0) {
        doc.setFontSize(10);
        q.options.forEach((opt, oIdx) => {
          const optText = `${String.fromCharCode(65 + oIdx)}. ${latexToReadableText(opt)}`;
          const optLines = doc.splitTextToSize(optText, contentWidth - 10);
          ensureSpace(optLines.length * 5);
          doc.text(optLines, margin + 6, y);
          y += optLines.length * 5;
        });
        doc.setFontSize(10.5);
      }

      y += 3.5;
    });

    y += 3;
  }

  // Optional Answer Key on a separate page
  if (includeAnswerKey) {
    doc.addPage();
    y = margin;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text("Answer Key", pageWidth / 2, y, { align: "center" });
    y += 8;
    doc.setDrawColor(180);
    doc.line(margin, y, pageWidth - margin, y);
    y += 8;

    for (const section of paper.questions) {
      ensureSpace(12);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(section.title.toUpperCase(), margin, y);
      y += 6;

      section.questions.forEach((q, idx) => {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        const ansLines = doc.splitTextToSize(
          `${idx + 1}. ${latexToReadableText(q.answer || "—")}`,
          contentWidth
        );
        ensureSpace(ansLines.length * 5 + 3);
        doc.text(ansLines, margin, y);
        y += ansLines.length * 5 + 3;
      });

      y += 3;
    }
  }

  // Page numbers on all pages
  const totalPages = doc.getNumberOfPages();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(120);
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth / 2, footerY, {
      align: "center",
    });
  }

  const safeFilename = (paper.title || "question-paper")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return { doc, filename: `${safeFilename || "question-paper"}.pdf` };
}

export function downloadPaperPdf(paper: PaperData, options: PdfOptions = {}) {
  const { doc, filename } = buildPaperPdfDocument(paper, options);
  doc.save(filename);
}
