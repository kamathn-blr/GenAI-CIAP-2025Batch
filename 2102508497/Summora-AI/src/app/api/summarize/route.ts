import { NextRequest, NextResponse } from 'next/server';
import { createSummaryStream, formatGroqError, resolveModel } from '@/lib/groq';
import { SummaryType, SummaryLength } from '@/types';
// Removed unused imports for multipart handling

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let model = resolveModel();
  try {
    const contentType = request.headers.get('content-type') || '';
    let textToSummarize = '';
    let type: SummaryType = 'detailed';
    let length: SummaryLength = 'medium';
    let language = 'English';
    let fileName: string | undefined = undefined;

    // Expect JSON body with extracted text; ignore multipart/form-data
    const body = await request.json().catch(() => ({}));
    textToSummarize = body.text || '';
    type = body.type || 'detailed';
    length = body.length || 'medium';
    language = body.language || 'English';
    model = resolveModel(body.model);
    // optional fileName for client‑side identification (if provided)
    fileName = body.fileName;

    if (!textToSummarize || textToSummarize.trim().length === 0) {
      return NextResponse.json(
        { error: 'No text content available to summarize. Please enter text or upload a valid document.' },
        { status: 400 }
      );
    }

    // Create streaming response from Groq using the resolved valid model
    const stream = await createSummaryStream(textToSummarize, {
      type,
      length,
      language,
      model,
    });

    const headers = new Headers({
      'Content-Type': 'text/plain; charset=utf-8',
      'Transfer-Encoding': 'chunked',
      'X-Content-Type-Options': 'nosniff',
      'X-Groq-Model': encodeURIComponent(model),
    });

    if (fileName) {
      headers.set('X-File-Name', encodeURIComponent(fileName));
    }

    return new Response(stream, { headers });
  } catch (err: any) {
    console.error('Groq summarization error:', err);
    const { status, message } = formatGroqError(err, model);
    return NextResponse.json({ error: message }, { status });
  }
}
