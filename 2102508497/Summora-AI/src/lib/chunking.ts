/**
 * Chunking module for large documents.
 * Splits documents cleanly by paragraphs and sentences with overlap,
 * ensuring context is preserved across chunk boundaries for Gemini AI processing.
 */

export interface ChunkOptions {
  maxChunkSize?: number; // Characters per chunk (default: 6000 chars ~ 1200-1500 tokens)
  overlapSize?: number;  // Overlap characters between chunks (default: 400 chars)
}

export function chunkText(text: string, options: ChunkOptions = {}): string[] {
  const maxChunkSize = options.maxChunkSize || 6000;
  const overlapSize = options.overlapSize || 400;

  if (!text || text.trim().length === 0) {
    return [];
  }

  // If text is smaller than max chunk size, return single chunk
  if (text.length <= maxChunkSize) {
    return [text.trim()];
  }

  const chunks: string[] = [];
  let startIndex = 0;

  while (startIndex < text.length) {
    let endIndex = startIndex + maxChunkSize;

    if (endIndex >= text.length) {
      chunks.push(text.substring(startIndex).trim());
      break;
    }

    // Try to break at a paragraph boundary (\n\n)
    let breakPoint = text.lastIndexOf('\n\n', endIndex);

    // If no paragraph boundary in range, try sentence boundary (. or ? or !)
    if (breakPoint <= startIndex + (maxChunkSize / 2)) {
      breakPoint = text.lastIndexOf('. ', endIndex);
      if (breakPoint !== -1) {
        breakPoint += 1; // Include the period
      }
    }

    // If still no sentence boundary, try newline or space
    if (breakPoint <= startIndex + (maxChunkSize / 2)) {
      breakPoint = text.lastIndexOf('\n', endIndex);
    }
    if (breakPoint <= startIndex + (maxChunkSize / 2)) {
      breakPoint = text.lastIndexOf(' ', endIndex);
    }

    // Fallback if no clean break found
    if (breakPoint <= startIndex) {
      breakPoint = endIndex;
    }

    const chunk = text.substring(startIndex, breakPoint).trim();
    if (chunk.length > 0) {
      chunks.push(chunk);
    }

    // Move start index, considering overlap
    startIndex = Math.max(startIndex + 1, breakPoint - overlapSize);
  }

  return chunks;
}
