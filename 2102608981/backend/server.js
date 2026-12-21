import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import PDFDocument from "pdfkit";

import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  PageBreak,
  Footer,
  PageNumber,
} from "docx";

import { GoogleGenAI } from "@google/genai";

// --------------------------------------------------
// 1. CONFIGURATION
// --------------------------------------------------

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  process.env.FRONTEND_URL,
].filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
  }),
);

app.use(express.json({ limit: "10mb" }));

// --------------------------------------------------
// 2. COMMON VALIDATION HELPERS
// --------------------------------------------------

function validateReportInput(title, category) {
  if (typeof title !== "string" || !title.trim()) {
    return "Please provide a valid report title.";
  }

  if (title.length > 200) {
    return "Report title must not exceed 200 characters.";
  }

  if (
    category !== undefined &&
    category !== null &&
    typeof category !== "string"
  ) {
    return "Report category must be text.";
  }

  if (typeof category === "string" && category.length > 100) {
    return "Report category must not exceed 100 characters.";
  }

  return null;
}

function validateContent(content) {
  if (typeof content !== "string" || !content.trim()) {
    return "Report content is required.";
  }

  if (content.length > 100000) {
    return "Report content is too large to export.";
  }

  return null;
}

// --------------------------------------------------
// 3. API KEY AUTHENTICATION
// --------------------------------------------------

const authenticateApiKey = (req, res, next) => {
  const providedKey = req.headers["x-api-key"];

  if (
    !providedKey ||
    !process.env.REPORTIFY_API_KEY ||
    providedKey !== process.env.REPORTIFY_API_KEY
  ) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized. Invalid or missing API key.",
    });
  }

  next();
};

// --------------------------------------------------
// 4. COMMON AI REPORT GENERATION FUNCTION
// --------------------------------------------------

async function generateReportContent(title, category) {
  const prompt = `
You are an expert professional report writer.

Create a polished, concise, informative and well-structured report.

REPORT TITLE: ${title}
REPORT CATEGORY: ${category || "General Report"}

WRITING REQUIREMENTS:

- Target length: 500–700 words.
- Use clear, formal, natural and professional language.
- Keep the report directly relevant to the given topic.
- Avoid repetition, filler content and unnecessarily long paragraphs.
- Prioritise useful insights over word count.
- Use practical examples only where they add value.
- Do not invent statistics, research findings, quotations or references.
- Use bullet points where they improve readability.
- Use Markdown headings and emphasis.
- Maintain a logical flow between sections.

REPORT STRUCTURE:

# A suitable professional report title

## 1. Executive Summary
Briefly explain the subject, purpose and most important takeaways.

## 2. Introduction
Introduce the topic and explain its relevance and objectives.

## 3. Key Areas of Discussion
Cover 3–5 relevant subtopics using descriptive headings.
Explain important concepts and include examples where useful.

## 4. Key Findings and Insights
Present the most important observations and implications.
Use concise bullet points where appropriate.

## 5. Conclusion and Recommendations
Summarise the report and provide practical recommendations.

FINAL QUALITY CHECK:

- Ensure every section contributes useful information.
- Remove repeated ideas and generic statements.
- Keep the report focused on the given topic.
- Do not add a table of contents or acknowledgements.
- Do not fabricate references or citations.
- Return only the finished report in Markdown format.
`;

  const response = await ai.models.generateContent({
    model: "gemini-3.8-flash",
    contents: prompt,
  });

  if (!response.text) {
    throw new Error("The AI service returned an empty report.");
  }

  return response.text.trim();
}

// --------------------------------------------------
// 5. MARKDOWN FORMATTING HELPERS
// --------------------------------------------------

function removeMarkdownFormatting(text) {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/~~(.*?)~~/g, "$1")
    .trim();
}

function removeDuplicateMainTitle(content, title) {
  const lines = content.split(/\r?\n/);

  while (lines.length && !lines[0].trim()) {
    lines.shift();
  }

  if (
    lines.length &&
    lines[0].trim().startsWith("# ") &&
    lines[0].trim().replace(/^#\s*/, "").toLowerCase() ===
      title.trim().toLowerCase()
  ) {
    lines.shift();
  }

  return lines.join("\n").trim();
}

// --------------------------------------------------
// 6. HEALTH CHECK API
// --------------------------------------------------

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Reportify AI backend is running!",
  });
});

// --------------------------------------------------
// 7. FRONTEND AI REPORT GENERATION API
// --------------------------------------------------

app.post("/api/generate-ai-report", async (req, res) => {
  try {
    const { title, category } = req.body || {};

    const validationError = validateReportInput(title, category);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    const content = await generateReportContent(title.trim(), category?.trim());

    res.json({
      success: true,
      content,
    });
  } catch (error) {
    console.error("AI Report Generation Error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to generate AI report. Please try again.",
    });
  }
});

// --------------------------------------------------
// 8. PROFESSIONAL PDF GENERATION API
// --------------------------------------------------

app.post("/api/generate-pdf", (req, res) => {
  try {
    const { title, content, category } = req.body || {};

    const validationError = validateContent(content);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    const reportTitle =
      typeof title === "string" && title.trim()
        ? title.trim()
        : "Reportify AI Report";

    const cleanContent = removeDuplicateMainTitle(content, reportTitle);

    const pdf = new PDFDocument({
      size: "A4",
      margins: {
        top: 65,
        bottom: 75,
        left: 60,
        right: 60,
      },
      bufferPages: true,
      info: {
        Title: reportTitle,
        Author: "Reportify AI",
        Subject: category || "Professional Report",
      },
    });

    res.setHeader("Content-Type", "application/pdf");

    res.setHeader(
      "Content-Disposition",
      'attachment; filename="reportify-report.pdf"',
    );

    pdf.pipe(res);

    // COVER PAGE

    pdf.rect(0, 0, 595.28, 842).fill("#F7F8FC");

    pdf
      .font("Helvetica-Bold")
      .fontSize(16)
      .fillColor("#4936A8")
      .text("REPORTIFY AI", 60, 100);

    pdf
      .moveTo(60, 135)
      .lineTo(535, 135)
      .lineWidth(2)
      .strokeColor("#6954C8")
      .stroke();

    pdf
      .font("Helvetica-Bold")
      .fontSize(28)
      .fillColor("#172554")
      .text(reportTitle, 60, 250, {
        width: 460,
        align: "left",
        lineGap: 8,
      });

    pdf
      .font("Helvetica")
      .fontSize(12)
      .fillColor("#64748B")
      .text(category || "Professional Report", 60, pdf.y + 25);

    pdf
      .fontSize(10)
      .fillColor("#64748B")
      .text(`Generated on ${new Date().toLocaleDateString("en-IN")}`, 60, 650);

    pdf
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor("#4936A8")
      .text("Prepared using Reportify AI", 60, 680);

    // REPORT CONTENT PAGE

    pdf.addPage();

    const lines = cleanContent.split(/\r?\n/);

    for (const rawLine of lines) {
      const line = rawLine.trim();

      if (!line) {
        pdf.moveDown(0.5);
        continue;
      }

      // Main heading
      if (line.startsWith("# ")) {
        pdf.moveDown(0.8);

        pdf
          .font("Helvetica-Bold")
          .fontSize(20)
          .fillColor("#172554")
          .text(removeMarkdownFormatting(line.replace(/^#\s*/, "")), {
            lineGap: 5,
          });

        pdf.moveDown(0.5);

        continue;
      }

      // Section heading
      if (line.startsWith("## ")) {
        pdf.moveDown(0.8);

        pdf
          .font("Helvetica-Bold")
          .fontSize(15)
          .fillColor("#4936A8")
          .text(removeMarkdownFormatting(line.replace(/^##\s*/, "")), {
            lineGap: 4,
          });

        pdf.moveDown(0.3);

        continue;
      }

      // Subsection heading
      if (line.startsWith("### ")) {
        pdf.moveDown(0.5);

        pdf
          .font("Helvetica-Bold")
          .fontSize(12)
          .fillColor("#334155")
          .text(removeMarkdownFormatting(line.replace(/^###\s*/, "")));

        pdf.moveDown(0.2);

        continue;
      }

      // Bullet points
      if (/^[-*]\s+/.test(line)) {
        const bulletText = removeMarkdownFormatting(
          line.replace(/^[-*]\s+/, ""),
        );

        pdf
          .font("Helvetica")
          .fontSize(10.5)
          .fillColor("#334155")
          .text(`•  ${bulletText}`, {
            width: 455,
            indent: 10,
            lineGap: 4,
          });

        pdf.moveDown(0.25);

        continue;
      }

      // Numbered lists
      if (/^\d+[.)]\s+/.test(line)) {
        const listText = removeMarkdownFormatting(line);

        pdf
          .font("Helvetica")
          .fontSize(10.5)
          .fillColor("#334155")
          .text(listText, {
            width: 455,
            indent: 10,
            lineGap: 4,
          });

        pdf.moveDown(0.25);

        continue;
      }

      // Normal paragraphs
      pdf
        .font("Helvetica")
        .fontSize(10.5)
        .fillColor("#334155")
        .text(removeMarkdownFormatting(line), {
          width: 475,
          align: "left",
          lineGap: 5,
        });

      pdf.moveDown(0.4);
    }

    // PAGE HEADERS AND FOOTERS

    const pageRange = pdf.bufferedPageRange();

    for (
      let pageIndex = pageRange.start;
      pageIndex < pageRange.start + pageRange.count;
      pageIndex++
    ) {
      pdf.switchToPage(pageIndex);

      // Header on report pages only
      if (pageIndex > 0) {
        pdf
          .font("Helvetica-Bold")
          .fontSize(8)
          .fillColor("#6954C8")
          .text("REPORTIFY AI", 60, 35, {
            width: 475,
            align: "left",
          });
      }

      // Footer on every page
      pdf
        .moveTo(60, 790)
        .lineTo(535, 790)
        .lineWidth(0.5)
        .strokeColor("#CBD5E1")
        .stroke();

      pdf
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#64748B")
        .text(
          `REPORTIFY AI  |  Page ${pageIndex + 1} of ${pageRange.count}`,
          60,
          800,
          {
            width: 475,
            align: "center",
          },
        );
    }

    pdf.end();
  } catch (error) {
    console.error("PDF Generation Error:", error);

    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: "Unable to generate PDF.",
      });
    }
  }
});

// --------------------------------------------------
// 9. PROFESSIONAL WORD DOCUMENT GENERATION API
// --------------------------------------------------

function parseInlineMarkdown(text) {
  const runs = [];

  const regex =
    /(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;

  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      runs.push(
        new TextRun({
          text: text.slice(lastIndex, match.index),
          size: 22,
          color: "334155",
        }),
      );
    }

    const token = match[0];

    if (token.startsWith("**") || token.startsWith("__")) {
      runs.push(
        new TextRun({
          text: token.slice(2, -2),
          bold: true,
          size: 22,
          color: "172554",
        }),
      );
    } else if (token.startsWith("*")) {
      runs.push(
        new TextRun({
          text: token.slice(1, -1),
          italics: true,
          size: 22,
          color: "334155",
        }),
      );
    } else if (token.startsWith("`")) {
      runs.push(
        new TextRun({
          text: token.slice(1, -1),
          font: "Consolas",
          size: 20,
          color: "4936A8",
        }),
      );
    } else {
      const linkMatch = token.match(/^\[([^\]]+)\]\([^)]+\)$/);

      runs.push(
        new TextRun({
          text: linkMatch ? linkMatch[1] : token,
          color: "4936A8",
          underline: {},
          size: 22,
        }),
      );
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    runs.push(
      new TextRun({
        text: text.slice(lastIndex),
        size: 22,
        color: "334155",
      }),
    );
  }

  return runs;
}

app.post("/api/generate-docx", async (req, res) => {
  try {
    const { title, content, category } = req.body || {};

    const validationError = validateContent(content);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    const reportTitle =
      typeof title === "string" && title.trim()
        ? title.trim()
        : "Reportify AI Report";

    const cleanContent = removeDuplicateMainTitle(content, reportTitle);

    const lines = cleanContent.split(/\r?\n/);

    const paragraphs = [];

    // COVER PAGE

    paragraphs.push(
      new Paragraph({
        text: "REPORTIFY AI",
        alignment: AlignmentType.LEFT,
        spacing: {
          before: 1800,
          after: 500,
        },
        children: [
          new TextRun({
            text: "REPORTIFY AI",
            bold: true,
            size: 32,
            color: "4936A8",
          }),
        ],
      }),
    );

    paragraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: reportTitle,
            bold: true,
            size: 40,
            color: "172554",
          }),
        ],
        spacing: {
          before: 1000,
          after: 400,
        },
      }),
    );

    paragraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: category || "Professional Report",
            size: 24,
            color: "64748B",
          }),
        ],
        spacing: {
          after: 800,
        },
      }),
    );

    paragraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `Generated on ${new Date().toLocaleDateString("en-IN")}`,
            size: 20,
            color: "64748B",
          }),
        ],
        spacing: {
          before: 1000,
        },
      }),
    );

    paragraphs.push(
      new Paragraph({
        children: [new PageBreak()],
      }),
    );

    // REPORT CONTENT

    for (const rawLine of lines) {
      const line = rawLine.trim();

      if (!line) {
        paragraphs.push(
          new Paragraph({
            text: "",
            spacing: {
              after: 100,
            },
          }),
        );

        continue;
      }

      // Main heading
      if (line.startsWith("# ")) {
        paragraphs.push(
          new Paragraph({
            text: removeMarkdownFormatting(line.replace(/^#\s*/, "")),
            heading: HeadingLevel.TITLE,
            spacing: {
              before: 300,
              after: 250,
            },
          }),
        );

        continue;
      }

      // Section heading
      if (line.startsWith("## ")) {
        paragraphs.push(
          new Paragraph({
            text: removeMarkdownFormatting(line.replace(/^##\s*/, "")),
            heading: HeadingLevel.HEADING_1,
            spacing: {
              before: 300,
              after: 160,
            },
          }),
        );

        continue;
      }

      // Subsection heading
      if (line.startsWith("### ")) {
        paragraphs.push(
          new Paragraph({
            text: removeMarkdownFormatting(line.replace(/^###\s*/, "")),
            heading: HeadingLevel.HEADING_2,
            spacing: {
              before: 200,
              after: 120,
            },
          }),
        );

        continue;
      }

      // Bullet points
      if (/^[-*]\s+/.test(line)) {
        paragraphs.push(
          new Paragraph({
            children: parseInlineMarkdown(line.replace(/^[-*]\s+/, "")),
            bullet: {
              indent: 360,
            },
            spacing: {
              after: 100,
            },
          }),
        );

        continue;
      }

      // Numbered list
      if (/^\d+[.)]\s+/.test(line)) {
        const match = line.match(/^(\d+[.)])\s+(.*)$/);

        paragraphs.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `${match[1]} `,
                bold: true,
                size: 22,
              }),
              ...parseInlineMarkdown(match[2]),
            ],
            spacing: {
              after: 100,
            },
          }),
        );

        continue;
      }

      // Normal paragraph
      paragraphs.push(
        new Paragraph({
          children: parseInlineMarkdown(line),
          alignment: AlignmentType.JUSTIFIED,
          spacing: {
            after: 180,
            line: 300,
          },
        }),
      );
    }

    // CREATE WORD DOCUMENT

    const document = new Document({
      creator: "Reportify AI",
      title: reportTitle,
      description: "Professionally generated report by Reportify AI",

      styles: {
        default: {
          document: {
            run: {
              font: "Arial",
              size: 22,
              color: "334155",
            },
            paragraph: {
              spacing: {
                line: 300,
              },
            },
          },
        },
        paragraphStyles: [
          {
            id: "Heading1",
            name: "Heading 1",
            basedOn: "Normal",
            next: "Normal",
            quickFormat: true,
            run: {
              font: "Arial",
              size: 30,
              bold: true,
              color: "4936A8",
            },
            paragraph: {
              spacing: {
                before: 300,
                after: 160,
              },
            },
          },
          {
            id: "Heading2",
            name: "Heading 2",
            basedOn: "Normal",
            next: "Normal",
            quickFormat: true,
            run: {
              font: "Arial",
              size: 25,
              bold: true,
              color: "334155",
            },
          },
        ],
      },

      sections: [
        {
          properties: {
            page: {
              margin: {
                top: 1200,
                bottom: 1200,
                left: 1200,
                right: 1200,
              },
            },
          },

          footers: {
            default: new Footer({
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: "REPORTIFY AI  |  Page ",
                      size: 18,
                      color: "64748B",
                    }),
                    new TextRun({
                      children: [PageNumber.CURRENT],
                      size: 18,
                      color: "64748B",
                    }),
                  ],
                }),
              ],
            }),
          },

          children: paragraphs,
        },
      ],
    });

    const buffer = await Packer.toBuffer(document);

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );

    res.setHeader(
      "Content-Disposition",
      'attachment; filename="reportify-report.docx"',
    );

    res.send(buffer);
  } catch (error) {
    console.error("DOCX Generation Error:", error);

    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: "Unable to generate Word document.",
      });
    }
  }
});

// --------------------------------------------------
// 10. PROTECTED API TEST ENDPOINT
// --------------------------------------------------

app.get("/api/v1/test", authenticateApiKey, (req, res) => {
  res.json({
    success: true,
    message: "Reportify AI API authentication successful!",
  });
});

// --------------------------------------------------
// 11. PROTECTED EXTERNAL AI REPORT API
// --------------------------------------------------

app.post("/api/v1/generate-report", authenticateApiKey, async (req, res) => {
  try {
    const { title, category } = req.body || {};

    const validationError = validateReportInput(title, category);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    console.log("External API request received.");

    const content = await generateReportContent(title.trim(), category?.trim());

    console.log("AI report generated successfully.");

    res.json({
      success: true,
      title: title.trim(),
      category: category?.trim() || "General Report",
      content,
    });
  } catch (error) {
    console.error("External API Error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to generate report.",
    });
  }
});

// --------------------------------------------------
// 12. GLOBAL ERROR HANDLING
// --------------------------------------------------

app.use((err, req, res, next) => {
  console.error("Server Error:", err);

  if (res.headersSent) {
    return next(err);
  }

  res.status(500).json({
    success: false,
    message: "An unexpected server error occurred.",
  });
});

// --------------------------------------------------
// 13. START SERVER
// --------------------------------------------------

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Reportify AI backend running on port ${PORT}`);
});
