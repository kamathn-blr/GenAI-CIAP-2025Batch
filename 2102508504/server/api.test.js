import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { Response, SubmissionTracker } from './models/index.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import { ratingValues } from './services/analytics.js';

test('anonymous response schema has no identity field and tracker blocks duplicates', () => {
  assert.equal(Response.schema.path('student'), undefined);
  assert.equal(Response.schema.path('student_id'), undefined);
  const compound=SubmissionTracker.schema.indexes().find(([keys])=>keys.student===1&&keys.survey===1);
  assert.equal(compound?.[1]?.unique,true);
});

test('role middleware rejects access outside the verified role', () => {
  let nextCalled=false;let statusCode;
  requireRole('admin')({user:{role:'student'}},{status(code){statusCode=code;return this},json(){}},()=>{nextCalled=true});
  assert.equal(statusCode,403);assert.equal(nextCalled,false);
  requireRole('student')({user:{role:'student'}},{},()=>{nextCalled=true});
  assert.equal(nextCalled,true);
});

test('auth middleware rejects a missing session cookie', async () => {
  let statusCode;
  await requireAuth({cookies:{}},{status(code){statusCode=code;return this},json(){}},()=>assert.fail('must not continue'));
  assert.equal(statusCode,401);
});

test('demo seeder refuses production mode', () => {
  const result=spawnSync(process.execPath,['server/seedDemo.js'],{env:{...process.env,NODE_ENV:'production'},encoding:'utf8'});
  assert.notEqual(result.status,0);
  assert.match(result.stderr,/Demo seeding is disabled in production/);
});


test('analytics averages only answers to rating questions', () => {
  const survey = { questions: [
    { _id: 'rating-1', type: 'rating' },
    { _id: 'choice-1', type: 'multiple_choice' },
    { _id: 'text-1', type: 'open_text' }
  ] };
  const responses = [{ answers: [
    { questionId: 'rating-1', value: 4 },
    { questionId: 'choice-1', value: '5' },
    { questionId: 'text-1', value: '3' }
  ] }];
  assert.deepEqual(ratingValues(survey, responses), [4]);
});
