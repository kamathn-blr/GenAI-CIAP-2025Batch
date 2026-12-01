import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScopedTranspilationCacheKey,
  getTranspilationAccessPolicy,
} from '../lib/server-action-security.js';

test('Server actions: anonymous conversions cannot use client or server Gemini credentials', () => {
  const policy = getTranspilationAccessPolicy({
    authenticated: false,
    clientGeminiKey: 'user-supplied-key',
    serverGeminiKey: 'server-managed-key',
  });

  assert.equal(policy.forceDeterministic, true);
  assert.equal(policy.clientGeminiKey, '');
  assert.equal(policy.serverGeminiKey, '');
});

test('Server actions: authenticated users may use a scoped credential policy', () => {
  const clientKeyPolicy = getTranspilationAccessPolicy({
    authenticated: true,
    clientGeminiKey: 'user-supplied-key',
    serverGeminiKey: 'server-managed-key',
  });
  assert.equal(clientKeyPolicy.forceDeterministic, false);
  assert.equal(clientKeyPolicy.clientGeminiKey, 'user-supplied-key');
  assert.equal(clientKeyPolicy.serverGeminiKey, '');

  const serverKeyPolicy = getTranspilationAccessPolicy({
    authenticated: true,
    serverGeminiKey: 'server-managed-key',
  });
  assert.equal(serverKeyPolicy.forceDeterministic, false);
  assert.equal(serverKeyPolicy.clientGeminiKey, '');
  assert.equal(serverKeyPolicy.serverGeminiKey, 'server-managed-key');
});

test('Server actions: conversion cache keys are isolated by owner scope', () => {
  const sharedInput = {
    configTag: '{"m":"strict"}',
    pythonCode: 'print("private source")',
    javaVersion: '21',
  };

  const userA = buildScopedTranspilationCacheKey({ ...sharedInput, scope: 'user:a' });
  const userB = buildScopedTranspilationCacheKey({ ...sharedInput, scope: 'user:b' });
  const userARepeat = buildScopedTranspilationCacheKey({ ...sharedInput, scope: 'user:a' });

  assert.notEqual(userA, userB);
  assert.equal(userA, userARepeat);
});
