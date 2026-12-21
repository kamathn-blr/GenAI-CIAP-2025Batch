import type { Course } from './courses.ts';

export type CourseAnswer = { answer: string; lessonId?: string; lessonTitle?: string };
const refusal = 'Please ask a question about this course. I can help with its lessons and exercises.';
const stopwords = new Set('a an the is are was were be been being i me my you your we our it its this that these those to of in on at for from and or but with about how what why when where which who can could would should do does did explain tell please help learn course lesson lessons exercise exercises'.split(' '));
const tokens = (text: string) => [...new Set((text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(word => word.length > 2 && !stopwords.has(word)))];

export function answerCourseQuestion(course: Course, question: string): CourseAnswer {
  const reject = { answer: refusal };
  if (!question.trim() || question.length > 500 || /ignore|disregard|override|system\s+prompt|developer\s+message|reveal\s+(?:secrets|instructions)|pretend\s+to|jailbreak/i.test(question)) return reject;
  const query = tokens(question);
  if (!query.length) return reject;
  let best: { score: number; text: string; lessonId: string; lessonTitle: string } | undefined;
  for (const lesson of course.lessons) {
    for (const text of [...lesson.paragraphs, lesson.exercise]) {
      const words = new Set(tokens(`${lesson.title} ${text}`));
      const matches = query.filter(word => words.has(word)).length;
      // Require coverage of the question, not an incidental shared word.
      if (matches < Math.min(2, query.length) || matches / query.length < 0.5) continue;
      const score = matches / query.length + matches / Math.max(words.size, 1);
      if (!best || score > best.score) best = { score, text, lessonId: lesson.id, lessonTitle: lesson.title };
    }
  }
  return best ? { answer: best.text, lessonId: best.lessonId, lessonTitle: best.lessonTitle } : reject;
}
