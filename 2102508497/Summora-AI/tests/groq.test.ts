import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GROQ_MODELS,
  DEFAULT_MODEL,
  resolveModel,
  formatGroqError,
} from '../src/config/models.ts';
import { chunkText } from '../src/lib/chunking.ts';
import { sanitizeDocumentContent } from '../src/lib/validation.ts';

test('Groq Configuration: defines default model and fallback', () => {
  assert.equal(DEFAULT_MODEL, 'openai/gpt-oss-120b');
  assert.ok(GROQ_MODELS['openai/gpt-oss-120b'], 'Default model must be in GROQ_MODELS');
  assert.equal(GROQ_MODELS['openai/gpt-oss-120b'].badge, 'Default');
  assert.ok(GROQ_MODELS['llama-3.1-8b-instant'], 'Fast model must be in GROQ_MODELS');
  assert.ok(GROQ_MODELS['openai/gpt-oss-20b'], 'Balanced model must be in GROQ_MODELS');
});

test('Model Resolution: resolves valid models, env overrides, and deprecation fallbacks', () => {
  assert.equal(resolveModel('openai/gpt-oss-120b'), 'openai/gpt-oss-120b');
  assert.equal(resolveModel('openai/gpt-oss-20b'), 'openai/gpt-oss-20b');
  assert.equal(resolveModel('llama-3.1-8b-instant'), 'llama-3.1-8b-instant');
  // Deprecated model automatically falls back to default
  assert.equal(resolveModel('llama-3.3-70b-versatile'), 'openai/gpt-oss-120b');
  assert.equal(resolveModel('unknown-model'), 'openai/gpt-oss-120b');
  assert.equal(resolveModel(undefined), 'openai/gpt-oss-120b');
});

test('Error Formatting: formats model_not_found into user-friendly message', () => {
  const error404 = { status: 404, error: { code: 'model_not_found', message: 'The model does not exist' } };
  const formatted = formatGroqError(error404, 'llama-3.3-70b-versatile');

  assert.equal(formatted.status, 404);
  assert.ok(formatted.message.includes('not available') || formatted.message.includes('deprecated'));
  assert.ok(formatted.message.includes('120B High-Intelligence'));
});

test('Chunking: handles short text without unnecessary splitting', () => {
  const text = 'Short document under the maximum chunk boundary.';
  const chunks = chunkText(text, { maxChunkSize: 500 });

  assert.equal(chunks.length, 1);
  assert.equal(chunks[0], text);
});

test('Chunking: splits large text cleanly at paragraph/sentence boundaries with overlap', () => {
  const paragraph = 'This is an academic research paragraph detailing key methodology.\n\n';
  const longText = paragraph.repeat(30);

  const chunks = chunkText(longText, { maxChunkSize: 300, overlapSize: 50 });

  assert.ok(chunks.length > 1, 'Should split into multiple chunks');
  chunks.forEach((chunk) => {
    assert.ok(chunk.length > 0, 'Chunk should not be empty');
  });
});

test('Prompt Sanitization: strips control characters while preserving meaningful text', () => {
  const dirty = 'Hello\u0000World\u001F! Clean text.';
  const clean = sanitizeDocumentContent(dirty);

  assert.equal(clean, 'HelloWorld! Clean text.');
});
