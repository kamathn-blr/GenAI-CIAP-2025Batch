import assert from 'node:assert/strict';
import test from 'node:test';
import { courses } from '../src/lib/courses.ts';
import { parseProgress } from '../src/lib/progress.ts';
import { getPublicQuizQuestions, gradeLessonQuiz } from '../src/lib/quizzes.ts';
import { getSafeRedirectPath, resolvePostLoginPath, webhookTestSchema } from '../src/lib/validation.ts';
import { sendCatalogWebhook, verifyWebhook, webhookDestination } from '../src/lib/webhook.ts';

test('webhookDestination blocks non-HTTPS, non-443 ports, IPs, credentials, fragments, and internal suffixes', () => {
  const blocked = [
    'http://example.com/hook',
    'https://example.com:8443/hook',
    'https://127.0.0.1/hook',
    'https://[::1]/hook',
    'https://user:pass@example.com/hook',
    'https://example.com/hook#frag',
    'https://curio.local./hook',
    'https://router.home/hook',
    'https://1.0.0.127.in-addr.arpa/hook',
    'https://service.internal/hook',
  ];
  for (const url of blocked) {
    assert.throws(() => webhookDestination(url), /public HTTPS hostname/i);
  }
  assert.equal(webhookDestination('https://example.com/hook').hostname, 'example.com');
  assert.equal(webhookDestination('https://example.com:443/hook').port, '');
});

test('sendCatalogWebhook rejects DNS-to-private IP resolution and verifies HMAC + replay window', async () => {
  const secret = 'curio-test-secret-with-entropy-1234567890';
  await assert.rejects(
    () => sendCatalogWebhook({ url: 'https://127.0.0.1.nip.io/hook', secret, courses: [] }),
    /public IP address/i,
  );

  let headers: Record<string, string> = {};
  let body = '';
  const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    headers = (init?.headers ?? {}) as Record<string, string>;
    body = String(init?.body ?? '');
    return new Response(null, { status: 200 });
  }) as typeof fetch;

  const res = await sendCatalogWebhook({
    url: 'https://example.com/hook',
    secret,
    courses: [{ id: 'c1' }],
    fetchImpl: mockFetch,
  });

  const ts = headers['x-curio-timestamp'];
  const id = headers['x-curio-id'];
  const sig = headers['x-curio-signature'];
  assert.ok(res.eventId);
  assert.equal(verifyWebhook(secret, ts, id, body, sig, Number(ts) * 1000), true);
  assert.equal(verifyWebhook(secret, ts, id, `${body} `, sig, Number(ts) * 1000), false);
  assert.equal(verifyWebhook(secret, ts, id, body, sig, (Number(ts) + 301) * 1000), false);
  assert.equal(webhookTestSchema.safeParse({ url: 'https://example.com/hook', secret: 'a'.repeat(32) }).success, false);
});

test('redirect validation blocks open redirects, control characters, and unauthorized role paths', () => {
  const bad = ['https://evil.com', '//evil.com', '/\\evil.com', '/\tevil.com', '/\nevil.com', '///evil.com', 'javascript:alert(1)'];
  for (const raw of bad) {
    assert.equal(getSafeRedirectPath(raw), '/classroom');
  }
  assert.equal(getSafeRedirectPath('/classroom?tab=1#top'), '/classroom?tab=1#top');
  assert.equal(resolvePostLoginPath('/admin', 'student'), '/forbidden?from=admin');
  assert.equal(resolvePostLoginPath('/faculty', 'student'), '/forbidden?from=faculty');
  assert.equal(resolvePostLoginPath('/admin', 'admin'), '/admin');
});

test('quizzes keep answer keys private and grade safely', () => {
  for (const course of courses) {
    for (const lesson of course.lessons) {
      const questions = getPublicQuizQuestions(lesson.id);
      assert.equal(questions.length, 2);
      for (const q of questions) {
        assert.equal('correctIndex' in q, false);
        assert.equal('explanation' in q, false);
      }
      const graded = gradeLessonQuiz(lesson.id, { q1: 99, q2: -1 });
      assert.ok(graded);
      assert.equal(graded.score, 0);
      assert.equal(graded.total, 2);
    }
  }
});

test('parseProgress handles corrupted JSON and prototype keys safely', () => {
  assert.deepEqual(parseProgress(null), {});
  assert.deepEqual(parseProgress(''), {});
  assert.deepEqual(parseProgress('{invalid'), {});
  assert.deepEqual(parseProgress('[1,2,3]'), {});
  assert.deepEqual(parseProgress('{"__proto__":{"polluted":true}}'), {});
});
