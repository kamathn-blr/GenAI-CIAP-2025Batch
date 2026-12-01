// src/lib/chunker.ts
// Split a long string into smaller chunks respecting a max byte size (default ~150KB).
// Tries to split on double line breaks (paragraphs) first, then single line breaks.

export function chunkText(text: string, maxBytes: number = 150 * 1024): string[] {
  const encoder = new TextEncoder();
  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > 0) {
    if (encoder.encode(remaining).byteLength <= maxBytes) {
      chunks.push(remaining.trim());
      break;
    }
    // Take a slice within maxBytes
    let slice = remaining.slice(0, maxBytes);
    // Prefer paragraph break
    const paraIdx = slice.lastIndexOf('\n\n');
    let splitIdx = paraIdx !== -1 ? paraIdx + 2 : slice.lastIndexOf('\n');
    if (splitIdx <= 0) splitIdx = maxBytes; // fallback
    const chunk = remaining.slice(0, splitIdx).trim();
    chunks.push(chunk);
    remaining = remaining.slice(splitIdx);
  }
  return chunks;
}
