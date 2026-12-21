import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSentiment, summarizeComments } from './sentiment.js';
import { toCsv } from './csv.js';
import { parseCsv } from './importCsv.js';

test('sentiment classifies common feedback and summary has useful fallback', () => {
  assert.equal(analyzeSentiment('clear and helpful').sentiment, 'Positive');
  assert.equal(analyzeSentiment('confusing and boring').sentiment, 'Negative');
  assert.equal(analyzeSentiment('The lecture was on Tuesday').sentiment, 'Neutral');
  assert.match(summarizeComments([]).improvements[0], /More responses/);
});

test('CSV quotes delimiters and neutralizes formula injection', () => {
  const csv = toCsv([{course:'=2+2',comment:'great, "thanks"'}]);
  assert.equal(csv, '"course","comment"\r\n"\'=2+2","great, ""thanks"""');
  assert.match(toCsv([{formula:'\t=IMPORTXML("x")'}]), /^"formula"\r\n"'\t=/);
});

test('CSV parser keeps quoted commas and embedded line breaks',()=>{
  const rows=parseCsv('\uFEFFname,email\r\n"Student, One",s@example.edu\r\n"Student\nTwo",t@example.edu');
  assert.deepEqual(rows,[{name:'Student, One',email:'s@example.edu'},{name:'Student\nTwo',email:'t@example.edu'}]);
});
