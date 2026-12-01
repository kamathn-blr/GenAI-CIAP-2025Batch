import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { Response, SubmissionTracker } from './models/index.js';
import { requireAuth, requireRole } from './middleware/auth.js';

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
