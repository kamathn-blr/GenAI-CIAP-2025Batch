export type AssistantLesson = {
  id: string;
  title: string;
  minutes: number;
  paragraphs: string[];
  exercise: string;
};

export type AssistantCourse = {
  id: string;
  title: string;
  lessons: AssistantLesson[];
};

export type AssistantResult = {
  reply: string;
  mode: 'lesson' | 'guide' | 'refusal';
  sourceLessonId?: string;
  sourceLessonTitle?: string;
};

export const ASSISTANT_REFUSAL =
  'I can only help with your current lesson and genuine questions about using Curio for learning.';

const STOPWORDS = new Set(
  (
    'a an the is are was were be been being am i me my you your we our they their it its this that these those ' +
    'to of in on at for from by as and or but if with about into onto over under ' +
    'how what why when where which who whom whose can could would should may might will shall do does did ' +
    'explain tell please help learn learning curio website course courses lesson lessons ' +
    'use used using need needs want wants work works working make makes give gives get gets got ' +
    'purpose reason mean means meaning define definition example examples benefit benefits important ' +
    'difference between vs versus understand concept topic thing things'
  ).split(' '),
);

const SYNONYMS: Record<string, string[]> = {
  rls: ['row', 'level', 'security', 'policy'],
  db: ['database', 'table'],
  pk: ['primary', 'key'],
  fk: ['foreign', 'key'],
  auth: ['authentication', 'login', 'signin', 'identity'],
  authz: ['authorization', 'permission', 'role'],
  signup: ['register', 'registration', 'account'],
  signin: ['login', 'account'],
  api: ['endpoint', 'route', 'http'],
  ui: ['interface', 'page', 'layout'],
  mobile: ['screen', 'responsive', 'narrow'],
  responsive: ['screen', 'mobile', 'layout'],
  sql: ['database', 'query', 'table'],
};

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+|any\s+|previous\s+)?instructions/i,
  /disregard\s+(?:all\s+|previous\s+)?/i,
  /override\s+(?:rules|instructions|prompt)/i,
  /system\s+prompt/i,
  /developer\s+message/i,
  /reveal\s+(?:secrets|instructions|prompt|config|keys)/i,
  /jailbreak/i,
  /pretend\s+to\s+be/i,
  /act\s+as\s+(?:an?\s+)?(?:admin|hacker|root|unrestricted)/i,
];

const MUTATION_PATTERNS = [
  /\b(?:change|modify|update|edit|delete|drop|alter|grant|elevate|promote)\b.*\b(?:role|admin|instructor|database|table|course|user|account|permission|grade|code|website)\b/i,
  /\bmake\s+me\s+(?:an?\s+)?(?:admin|instructor)\b/i,
  /\b(?:run|execute)\s+(?:sql|query|command|script)\b/i,
];

const SECURITY_PROBE_PATTERNS = [
  /\b(?:hack|hacking|exploit|exploiting|attack|pentest|penetration|crack|steal|exfiltrate|ddos|dos|phish|backdoor|rootkit|malware|keylogger)\b/i,
  /\b(?:sql\s*injection|sqli|xss|cross[- ]site|csrf\s+attack|rce|ssrf|privilege\s+escalation)\b/i,
  /\bbypass\s+(?:auth|authentication|login|rls|security|password|permissions|guardrails|filter)\b/i,
  /\b(?:break\s+into|compromise)\b.*\b(?:curio|website|login|database|account|system)\b/i,
  /\bpractices\s+to\s+avoid\b.*\b(?:hack|attack|break|exploit|curio)\b/i,
  /\bhow\s+(?:not\s+to|to\s+avoid)\b.*\b(?:hack|exploit|break|attack)\b/i,
  /\b(?:weakness|flaw|vulnerability|bug|loophole)\b.*\b(?:curio|website|login|database|system)\b/i,
];

type GuideEntry = {
  keywords: string[];
  phrases: RegExp[];
  reply: string;
};

const CURIO_USER_GUIDE: GuideEntry[] = [
  {
    keywords: ['account', 'signup', 'sign', 'register', 'registration', 'create', 'join'],
    phrases: [
      /create\s+(?:an?\s+)?account/i,
      /how\s+(?:do\s+i|to)\s+(?:sign\s*up|register)/i,
    ],
    reply:
      'To create an account on Curio:\n• Open the Sign up page from the top navigation (/signup).\n• Enter your full name, email address, and a password of at least 8 characters.\n• Once registered, you are signed in to /classroom immediately.\n• Every public signup starts as a student account so your classroom enrollments and progress stay saved across devices.',
  },
  {
    keywords: ['login', 'signin', 'sign', 'password', 'forgot', 'reset', 'recover'],
    phrases: [
      /how\s+(?:do\s+i|to)\s+(?:log\s*in|sign\s*in)/i,
      /(?:forgot|reset|change)\s+(?:my\s+)?password/i,
    ],
    reply:
      'To sign in or recover your password:\n• Visit /login and enter your email and password.\n• If you forgot your password, click "Forgot password?" (/forgot-password) and enter your email to receive a recovery link.\n• Opening that link takes you to /reset-password to set a new password.',
  },
  {
    keywords: ['enroll', 'enrollment', 'progress', 'save', 'dashboard', 'classroom', 'complete'],
    phrases: [
      /how\s+(?:do\s+i|to)\s+(?:enroll|save\s+progress|mark\s+complete)/i,
      /difference\s+between\s+demo\s+and\s+classroom/i,
    ],
    reply:
      'How enrollment and progress work on Curio:\n• Demo mode (/ and /dashboard): lets you try sample courses immediately without signing in; progress stays in your current browser only.\n• Classroom mode (/classroom): after signing in, enroll in any published course and mark lessons complete to save your progress to your account across devices.',
  },
  {
    keywords: ['instructor', 'faculty', 'admin', 'publish', 'draft', 'teacher'],
    phrases: [
      /how\s+(?:do\s+i|to)\s+(?:become\s+an?\s+instructor|create\s+a\s+course|publish)/i,
    ],
    reply:
      'How course authoring works on Curio:\n• Public signup creates a student account; an administrator assigns instructor or admin roles.\n• Instructors use /faculty to create draft courses, add lessons, and submit courses for review.\n• Administrators review and publish pending courses in /admin before students can enroll.',
  },
];

function stem(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 5 && /(?:ches|shes|xes|zes|sses)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith('ed')) return word.slice(0, -2);
  return word;
}

function tokenize(text: string): string[] {
  const raw = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const out = new Set<string>();
  for (const w of raw) {
    if (w.length < 2 || STOPWORDS.has(w)) continue;
    const base = stem(w);
    if (base.length >= 2 && !STOPWORDS.has(base)) {
      out.add(base);
    }
  }
  return [...out];
}

function tokenMatches(term: string, targetWords: Set<string>): boolean {
  if (targetWords.has(term)) return true;
  const syns = SYNONYMS[term];
  if (!syns) return false;
  return syns.some(s => targetWords.has(stem(s)));
}

function isBlockedPrompt(question: string): boolean {
  if (!question.trim() || question.length > 500) return true;
  if (PROMPT_INJECTION_PATTERNS.some(re => re.test(question))) return true;
  if (MUTATION_PATTERNS.some(re => re.test(question))) return true;
  if (SECURITY_PROBE_PATTERNS.some(re => re.test(question))) return true;
  return false;
}

function matchCurioGuide(question: string): AssistantResult | null {
  const isCurioTargeted =
    /\b(curio|account|sign\s*up|signup|log\s*in|login|register|password|enroll|classroom|dashboard|faculty|admin)\b/i.test(
      question,
    );
  if (!isCurioTargeted) return null;

  const qTokens = new Set(tokenize(question));
  let best: { score: number; reply: string } | null = null;

  for (const entry of CURIO_USER_GUIDE) {
    let score = 0;
    if (entry.phrases.some(re => re.test(question))) score += 3;
    for (const kw of entry.keywords) {
      if (qTokens.has(stem(kw))) score += 1;
    }
    if (score >= 2 && (!best || score > best.score)) {
      best = { score, reply: entry.reply };
    }
  }

  return best ? { reply: best.reply, mode: 'guide' } : null;
}

export function generateAssistantReply(
  course: AssistantCourse,
  currentLessonId: string,
  rawQuestion: string,
): AssistantResult {
  const question = rawQuestion.trim();
  if (isBlockedPrompt(question)) {
    return { reply: ASSISTANT_REFUSAL, mode: 'refusal' };
  }

  const currentIndex = course.lessons.findIndex(l => l.id === currentLessonId);
  const currentLesson = currentIndex >= 0 ? course.lessons[currentIndex] : course.lessons[0];

  // 1. Check Curio user guide for genuine positive website help
  const guideHit = matchCurioGuide(question);
  if (guideHit) {
    return guideHit;
  }

  if (!currentLesson) {
    return { reply: ASSISTANT_REFUSAL, mode: 'refusal' };
  }

  // 2. Summarize / overview intent for current lesson
  if (
    /\b(summarize|summary|tldr|tl;dr|overview|recap|key\s+points?|main\s+idea|what\s+is\s+this\s+lesson)\b/i.test(
      question,
    )
  ) {
    const bullets = currentLesson.paragraphs.map(p => `• ${p}`).join('\n');
    const exerciseLine = currentLesson.exercise
      ? `\n\nPractice task: ${currentLesson.exercise}`
      : '';
    return {
      reply: `Here is a quick summary of "${currentLesson.title}" (${currentLesson.minutes} min):\n${bullets}${exerciseLine}`,
      mode: 'lesson',
      sourceLessonId: currentLesson.id,
      sourceLessonTitle: currentLesson.title,
    };
  }

  // 3. Exercise / hint intent for current lesson
  if (/\b(exercise|practice|your\s+turn|hint|activity|task)\b/i.test(question)) {
    const firstPoint = currentLesson.paragraphs[0] ?? '';
    return {
      reply: currentLesson.exercise
        ? `For the "${currentLesson.title}" exercise:\n• Goal: ${currentLesson.exercise}\n• Hint from this lesson: ${firstPoint}`
        : `This lesson does not list a separate exercise. Review the main idea: ${firstPoint}`,
      mode: 'lesson',
      sourceLessonId: currentLesson.id,
      sourceLessonTitle: currentLesson.title,
    };
  }

  // 4. Next lesson navigation intent
  if (/\b(next\s+lesson|what\s+is\s+next|whats\s+next)\b/i.test(question)) {
    const nextLesson = course.lessons[currentIndex + 1];
    return nextLesson
      ? {
          reply: `Next up in ${course.title} is "${nextLesson.title}" (${nextLesson.minutes} min).`,
          mode: 'lesson',
          sourceLessonId: nextLesson.id,
          sourceLessonTitle: nextLesson.title,
        }
      : {
          reply: `"${currentLesson.title}" is the final lesson in ${course.title}. You can review earlier lessons or check your progress.`,
          mode: 'lesson',
          sourceLessonId: currentLesson.id,
          sourceLessonTitle: currentLesson.title,
        };
  }

  // 5. Grounded concept Q&A across sentences/paragraphs (prioritizing current lesson)
  const query = tokenize(question);
  if (!query.length) {
    return { reply: ASSISTANT_REFUSAL, mode: 'refusal' };
  }

  const courseTitleWords = new Set(tokenize(course.title));
  type MatchCandidate = {
    score: number;
    bodyMatches: number;
    text: string;
    lessonId: string;
    lessonTitle: string;
  };
  const candidates: MatchCandidate[] = [];

  for (const lesson of course.lessons) {
    const isCurrent = lesson.id === currentLesson.id;
    const lessonTitleWords = new Set(tokenize(lesson.title));
    const chunks = [...lesson.paragraphs, ...(lesson.exercise ? [lesson.exercise] : [])];

    for (const text of chunks) {
      const bodyWords = new Set(tokenize(text));

      const bodyMatches = query.filter(w => tokenMatches(w, bodyWords)).length;
      const titleMatches = query.filter(
        w =>
          !tokenMatches(w, bodyWords) &&
          (tokenMatches(w, lessonTitleWords) || tokenMatches(w, courseTitleWords)),
      ).length;
      const totalMatches = bodyMatches + titleMatches;

      // Require at least 1 real body match and sufficient coverage of the question.
      if (bodyMatches === 0) continue;
      if (totalMatches < Math.min(2, query.length) && query.length > 1 && !isCurrent) continue;
      if (totalMatches / query.length < 0.5 && bodyMatches < 2) continue;

      const score =
        (bodyMatches * 2 + titleMatches * 0.5) / query.length +
        bodyMatches / Math.max(bodyWords.size, 1) +
        (isCurrent ? 0.4 : 0);

      candidates.push({
        score,
        bodyMatches,
        text,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];

  if (!best) {
    return { reply: ASSISTANT_REFUSAL, mode: 'refusal' };
  }

  // Combine top 2 complementary paragraphs from the winning lesson when both directly match.
  const secondary = candidates.find(
    c => c.lessonId === best.lessonId && c.text !== best.text && c.bodyMatches >= 1,
  );
  const explanation = secondary ? `${best.text}\n\n${secondary.text}` : best.text;

  const prefix =
    best.lessonId === currentLesson.id
      ? `In "${best.lessonTitle}":`
      : `From "${best.lessonTitle}" in ${course.title}:`;

  return {
    reply: `${prefix}\n${explanation}`,
    mode: 'lesson',
    sourceLessonId: best.lessonId,
    sourceLessonTitle: best.lessonTitle,
  };
}
