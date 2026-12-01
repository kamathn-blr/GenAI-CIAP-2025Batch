import mammoth from 'mammoth';
import pdfParse from 'pdf-parse';

export interface ExtractedDocumentData {
  text: string;
  pageCount?: number;
  wordCount: number;
  characterCount: number;
  metadata?: Record<string, any>;
}

export async function extractTextFromBuffer(
  buffer: Buffer,
  fileName: string,
  mimeType: string
): Promise<ExtractedDocumentData> {
  const extension = fileName.split('.').pop()?.toLowerCase();

  if (extension === 'pdf' || mimeType === 'application/pdf') {
    return extractFromPdf(buffer);
  } else if (
    extension === 'docx' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return extractFromDocx(buffer);
  } else if (extension === 'txt' || mimeType.startsWith('text/')) {
    return extractFromTxt(buffer);
  } else {
    throw new Error(`Unsupported file type: .${extension} (${mimeType})`);
  }
}

async function extractFromPdf(buffer: Buffer): Promise<ExtractedDocumentData> {
  try {
    const data = await pdfParse(buffer);
    const text = data.text ? data.text.trim() : '';

    if (!text || text.length === 0) {
      throw new Error(
        'Scanned or image-only PDF detected. OCR is currently not supported for image-based PDFs. Please provide a text-based PDF or copy-paste text.'
      );
    }

    const words = text.split(/\s+/).filter(Boolean);

    return {
      text,
      pageCount: data.numpages || 1,
      wordCount: words.length,
      characterCount: text.length,
      metadata: {
        info: data.info || {},
        pages: data.numpages,
      },
    };
  } catch (err: any) {
    if (err.message && err.message.includes('password')) {
      throw new Error('This PDF is password-protected. Please remove the password and try again.');
    }
    if (err.message && err.message.includes('Scanned or image-only')) {
      throw err;
    }
    throw new Error(`Failed to read PDF document: ${err.message || 'Corrupted or unreadable PDF'}`);
  }
}

async function extractFromDocx(buffer: Buffer): Promise<ExtractedDocumentData> {
  try {
    const result = await mammoth.extractRawText({ buffer });
    const text = result.value ? result.value.trim() : '';

    if (!text || text.length === 0) {
      throw new Error('The DOCX file appears to be empty or contains no extractable text.');
    }

    const words = text.split(/\s+/).filter(Boolean);

    return {
      text,
      wordCount: words.length,
      characterCount: text.length,
      metadata: {
        messages: result.messages,
      },
    };
  } catch (err: any) {
    if (err.message && err.message.includes('empty')) {
      throw err;
    }
    throw new Error(`Failed to parse DOCX file: ${err.message || 'Corrupted document'}`);
  }
}

function extractFromTxt(buffer: Buffer): ExtractedDocumentData {
  try {
    const text = buffer.toString('utf-8').trim();
    if (!text || text.length === 0) {
      throw new Error('The text file is empty.');
    }
    const words = text.split(/\s+/).filter(Boolean);

    return {
      text,
      wordCount: words.length,
      characterCount: text.length,
    };
  } catch (err: any) {
    throw new Error(`Failed to parse text file: ${err.message}`);
  }
}
