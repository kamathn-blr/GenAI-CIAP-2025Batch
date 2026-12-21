"use client";

import {
  getExtension,
  isImageExtension,
  isLegacyExtension,
  isSupportedExtension,
} from "@/lib/fileLimits";

export const MAX_OCR_PAGES = 15;
const MAX_IMAGE_DIM = 1600;
const JPEG_QUALITY = 0.8;
const OCR_DELAY_MS = 350;

export interface OcrBudget {
  used: number;
  max: number;
  skipped: number;
}

export interface ExtractResult {
  status: "done" | "needs_ocr";
  text: string;
  skippedOcrPages?: number;
}

function validateCleanText(text: string): string {
  const trimmed = text.trim();
  if (
    /\bendobj\b/i.test(trimmed) ||
    /%PDF-/i.test(trimmed) ||
    /\/Filter\s*\/[A-Za-z0-9]+/i.test(trimmed)
  ) {
    throw new Error("Extracted text appears to contain raw PDF binary syntax.");
  }
  return trimmed;
}

function looksMathGarbled(text: string): boolean {
  if (!text) return false;
  // Private-use area characters often indicate custom math font encoding
  if (/[\uE000-\uF8FF]/.test(text)) return true;
  // High ratio of isolated single-character tokens
  const tokens = text.split(/\s+/).filter(Boolean);
  if (tokens.length > 10) {
    const singleCharCount = tokens.filter((t) => t.length === 1).length;
    if (singleCharCount / tokens.length > 0.45) return true;
  }
  return false;
}

function canvasToJpegDataUrl(canvas: HTMLCanvasElement): string {
  let target = canvas;
  const maxSide = Math.max(canvas.width, canvas.height);
  if (maxSide > MAX_IMAGE_DIM) {
    const scale = MAX_IMAGE_DIM / maxSide;
    const resized = document.createElement("canvas");
    resized.width = Math.round(canvas.width * scale);
    resized.height = Math.round(canvas.height * scale);
    const ctx = resized.getContext("2d");
    if (ctx) {
      ctx.drawImage(canvas, 0, 0, resized.width, resized.height);
      target = resized;
    }
  }
  return target.toDataURL("image/jpeg", JPEG_QUALITY);
}

async function fileToResizedJpegDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
}

// Sequential OCR queue to protect free-tier rate limits
let ocrQueue: Promise<void> = Promise.resolve();

async function callOcrWithRetry(dataUrl: string, attempt = 1): Promise<string> {
  const res = await fetch("/api/ocr", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image: dataUrl }),
  });

  if (res.status === 429 && attempt === 1) {
    const retryAfter = parseInt(res.headers.get("retry-after") || "8", 10);
    await new Promise((r) => setTimeout(r, Math.min(retryAfter, 15) * 1000));
    return callOcrWithRetry(dataUrl, 2);
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || `OCR failed (${res.status}).`);
  }
  return typeof data?.text === "string" ? data.text.trim() : "";
}

function enqueueOcr(dataUrl: string): Promise<string> {
  const run = ocrQueue.then(async () => {
    const text = await callOcrWithRetry(dataUrl);
    await new Promise((r) => setTimeout(r, OCR_DELAY_MS));
    return text;
  });
  ocrQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

async function extractPdf(
  file: File,
  ocrBudget?: OcrBudget,
  onProgress?: (label: string) => void
): Promise<ExtractResult> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;

  const pageTexts: string[] = [];
  let skippedOcrPages = 0;

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    const linesMap = new Map<number, Array<{ x: number; str: string }>>();
    for (const item of content.items) {
      if (!("str" in item) || !item.str) continue;
      const transform = (item as { transform?: number[] }).transform;
      const y = transform ? Math.round(transform[5]) : 0;
      const x = transform ? transform[4] : 0;
      const existing = linesMap.get(y) ?? [];
      existing.push({ x, str: item.str });
      linesMap.set(y, existing);
    }

    const sortedYs = Array.from(linesMap.keys()).sort((a, b) => b - a);
    const lines = sortedYs.map((y) => {
      const items = linesMap.get(y)!.sort((a, b) => a.x - b.x);
      return items.map((i) => i.str).join(" ").trim();
    });

    const pageText = lines.filter(Boolean).join("\n");

    if (pageText.length < 30 || looksMathGarbled(pageText)) {
      if (ocrBudget && ocrBudget.used >= ocrBudget.max) {
        ocrBudget.skipped++;
        skippedOcrPages++;
        if (pageText) pageTexts.push(pageText);
        continue;
      }

      if (ocrBudget) ocrBudget.used++;
      onProgress?.(`OCR page ${p} of ${pdf.numPages}`);

      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const dataUrl = canvasToJpegDataUrl(canvas);
        const ocrText = await enqueueOcr(dataUrl);
        if (ocrText) pageTexts.push(ocrText);
      }
    } else {
      pageTexts.push(pageText);
    }
  }

  const combined = validateCleanText(pageTexts.join("\n\n"));
  if (!combined) {
    return { status: "needs_ocr", text: "", skippedOcrPages };
  }
  return { status: "done", text: combined, skippedOcrPages };
}

async function extractDocx(file: File): Promise<ExtractResult> {
  const mammoth = await import("mammoth");
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return { status: "done", text: (result.value || "").trim() };
}

function extractXmlTextRuns(xml: string): string {
  const matches = xml.match(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g) ?? [];
  return matches
    .map((m) =>
      m
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
    )
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

async function extractPptx(file: File): Promise<ExtractResult> {
  const JSZip = (await import("jszip")).default;
  const arrayBuffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(arrayBuffer);

  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const numA = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] ?? "0", 10);
      const numB = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] ?? "0", 10);
      return numA - numB;
    });

  const notesFiles = Object.keys(zip.files).filter((name) =>
    /^ppt\/notesSlides\/notesSlide\d+\.xml$/i.test(name)
  );

  const parts: string[] = [];
  for (const slidePath of slideFiles) {
    const slideNum = slidePath.match(/slide(\d+)\.xml/i)?.[1] ?? "?";
    const xml = await zip.files[slidePath].async("string");
    const slideText = extractXmlTextRuns(xml);
    if (slideText) parts.push(`Slide ${slideNum}: ${slideText}`);
  }
  for (const notePath of notesFiles) {
    const noteNum = notePath.match(/notesSlide(\d+)\.xml/i)?.[1] ?? "?";
    const xml = await zip.files[notePath].async("string");
    const noteText = extractXmlTextRuns(xml);
    if (noteText) parts.push(`Slide ${noteNum} Notes: ${noteText}`);
  }

  return { status: "done", text: parts.join("\n") };
}

async function extractSpreadsheet(file: File): Promise<ExtractResult> {
  const XLSX = await import("xlsx");
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: "array" });

  const sheetTexts: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false }).trim();
    if (csv) sheetTexts.push(`[${sheetName}]\n${csv}`);
  }
  return { status: "done", text: sheetTexts.join("\n\n") };
}

export async function extractFileClientSide(
  file: File,
  ocrBudget?: OcrBudget,
  onProgress?: (label: string) => void
): Promise<ExtractResult> {
  const ext = getExtension(file.name);

  if (!isSupportedExtension(ext)) {
    throw new Error(`Unsupported file type "${file.name}".`);
  }

  if (isLegacyExtension(ext)) {
    throw new Error(
      "Old .doc/.ppt files aren't supported. Please save as .docx/.pptx or PDF."
    );
  }

  if (isImageExtension(ext)) {
    if (ocrBudget && ocrBudget.used >= ocrBudget.max) {
      ocrBudget.skipped++;
      return { status: "needs_ocr", text: "", skippedOcrPages: 1 };
    }
    if (ocrBudget) ocrBudget.used++;
    onProgress?.("Running OCR…");
    const dataUrl = await fileToResizedJpegDataUrl(file);
    const text = await enqueueOcr(dataUrl);
    return { status: "done", text };
  }

  if (ext === ".txt" || ext === ".md") {
    return { status: "done", text: (await file.text()).trim() };
  }

  if (ext === ".pdf") {
    return extractPdf(file, ocrBudget, onProgress);
  }

  if (ext === ".docx") {
    return extractDocx(file);
  }

  if (ext === ".pptx") {
    return extractPptx(file);
  }

  if (ext === ".xlsx" || ext === ".csv") {
    return extractSpreadsheet(file);
  }

  throw new Error(`Unsupported file type "${file.name}".`);
}
