import test from 'node:test';
import assert from 'node:assert/strict';
import { extractTextFromBuffer } from '../src/lib/document-parser.ts';
import { validateFileUpload } from '../src/lib/validation.ts';

test('File Upload Validation: accepts valid PDF, DOCX, TXT within size limit', () => {
  assert.equal(
    validateFileUpload({ name: 'lecture.pdf', size: 1024 * 1024, type: 'application/pdf' }).valid,
    true
  );
  assert.equal(
    validateFileUpload({ name: 'notes.txt', size: 500, type: 'text/plain' }).valid,
    true
  );
  assert.equal(
    validateFileUpload({
      name: 'paper.docx',
      size: 2 * 1024 * 1024,
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    }).valid,
    true
  );
});

test('File Upload Validation: rejects oversized or disallowed formats', () => {
  assert.equal(
    validateFileUpload({ name: 'huge.pdf', size: 20 * 1024 * 1024, type: 'application/pdf' }).valid,
    false
  );
  assert.equal(
    validateFileUpload({ name: 'script.exe', size: 1024, type: 'application/x-msdownload' }).valid,
    false
  );
});

test('Text Extraction: extracts plain text and counts words and characters accurately', async () => {
  const sampleContent = 'Summora AI turns raw documents into intelligent academic knowledge.';
  const buffer = Buffer.from(sampleContent, 'utf-8');

  const result = await extractTextFromBuffer(buffer, 'test.txt', 'text/plain');

  assert.equal(result.text, sampleContent);
  assert.equal(result.wordCount, 9);
  assert.equal(result.characterCount, sampleContent.length);
});

test('Text Extraction: handles empty files with meaningful error', async () => {
  const emptyBuffer = Buffer.from('', 'utf-8');
  await assert.rejects(
    async () => {
      await extractTextFromBuffer(emptyBuffer, 'empty.txt', 'text/plain');
    },
    /empty/i
  );
});
