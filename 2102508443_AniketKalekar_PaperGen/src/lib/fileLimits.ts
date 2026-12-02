export const MAX_FILES = 20;
export const MAX_TOTAL_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_TOTAL_MB = 50;
export const EXTRACTION_CONCURRENCY = 3;

export const TEXT_EXTENSIONS = [".txt", ".md"] as const;
export const DOC_EXTENSIONS = [".pdf", ".docx", ".pptx", ".xlsx", ".csv"] as const;
export const IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"] as const;
export const LEGACY_EXTENSIONS = [".doc", ".ppt"] as const;

export const SUPPORTED_EXTENSIONS = [
  ...DOC_EXTENSIONS,
  ...TEXT_EXTENSIONS,
  ...IMAGE_EXTENSIONS,
] as const;

export const ACCEPT_ATTRIBUTE = [
  ...SUPPORTED_EXTENSIONS,
  ...LEGACY_EXTENSIONS,
].join(",");

export function getExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx >= 0 ? filename.slice(idx).toLowerCase() : "";
}

export function isSupportedExtension(ext: string): boolean {
  return (
    (SUPPORTED_EXTENSIONS as readonly string[]).includes(ext) ||
    (LEGACY_EXTENSIONS as readonly string[]).includes(ext)
  );
}

export function isImageExtension(ext: string): boolean {
  return (IMAGE_EXTENSIONS as readonly string[]).includes(ext);
}

export function isLegacyExtension(ext: string): boolean {
  return (LEGACY_EXTENSIONS as readonly string[]).includes(ext);
}
