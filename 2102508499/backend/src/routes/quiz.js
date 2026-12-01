
import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { askGeminiJSON } from "../services/gemini.js";

const router = Router();

// Offline fallback quiz.
// Used when Gemini is unavailable.
function createFallbackQuiz(subject, topic, count) {
  const questions = [
    {
      question: `What is the main purpose of studying ${topic}?`,
      options: [
        "To understand the concept and its applications",
        "To change computer hardware",
        "To create an operating system",
        "To replace programming languages"
      ],
      correctIndex: 0,
      explanation: `${topic} is a topic in ${subject}. Focus on its definition, purpose and applications.`
    },
    {
      question: `Which is the best first step when learning ${topic}?`,
      options: [
        "Understand its basic concepts",
        "Skip the theory",
        "Memorise unrelated information",
        "Avoid practical examples"
      ],
      correctIndex: 0,
      explanation: "Understanding the fundamentals makes advanced concepts easier."
    },
    {
      question: `Why are practical examples important when learning ${topic}?`,
      options: [
        "They help apply theoretical knowledge",
        "They eliminate the need to study",
        "They replace all definitions",
        "They are unrelated to learning"
      ],
      correctIndex: 0,
      explanation: "Examples help you understand how concepts work in practice."
    },
    {
      question: `What should you do after making a mistake in a ${topic} question?`,
      options: [
        "Understand the mistake and review the concept",
        "Ignore the mistake",
        "Stop studying",
        "Select answers randomly"
      ],
      correctIndex: 0,
      explanation: "Reviewing mistakes helps improve your understanding."
    },
    {
      question: `Which revision method is useful for ${topic}?`,
      options: [
        "Revise key concepts and practise questions",
        "Only read the topic heading",
        "Avoid solving problems",
        "Skip difficult concepts"
      ],
      correctIndex: 0,
      explanation: "Combining revision with practice improves understanding."
    }
  ];

  return {
    title: `${topic} Practice Quiz`,
    subject,
    topic,
    questions: questions.slice(0, count).map((q, index) => ({
      ...q,
      questionNumber: index + 1
    }))
  };
}

// Validate and standardise questions returned by Gemini.
function validateQuestions(questions, count) {
  if (!Array.isArray(questions) || questions.length < count) {
    throw new Error("Invalid or incomplete quiz returned by AI.");
  }

  return questions.slice(0, count).map((q, index) => {
    if (
      !q ||
      typeof q.question !== "string" ||
      !Array.isArray(q.options) ||
      q.options.length !== 4
    ) {
      throw new Error(`Invalid format in question ${index + 1}.`);
    }

    const correctIndex = Number(q.correctIndex);

    if (
      !Number.isInteger(correctIndex) ||
      correctIndex < 0 ||
      correctIndex > 3
    ) {
      throw new Error(`Invalid answer in question ${index + 1}.`);
    }

    return {
      question: q.question,
      options: q.options.map(String),
      correctIndex,
      explanation: String(
        q.explanation || "Review this topic in your study notes."
      ),
      questionNumber: index + 1
    };
  });
}

// POST /api/quiz/generate
router.post("/generate", requireAuth, async (req, res) => {
  try {
    const subject = String(
      req.body.subject || "General Studies"
    ).trim();

    const topic = String(req.body.topic || "").trim();

    const difficulty = String(
      req.body.difficulty || "beginner"
    ).toLowerCase();

    const requestedCount = Number(req.body.numberOfQuestions || 5);

    if (!topic) {
      return res.status(400).json({
        error: "Please enter a quiz topic."
      });
    }

    if (
      !Number.isInteger(requestedCount) ||
      requestedCount < 1 ||
      requestedCount > 10
    ) {
      return res.status(400).json({
        error: "Choose between 1 and 10 questions."
      });
    }

    const allowedDifficulties = [
      "beginner",
      "intermediate",
      "advanced",
      "easy",
      "medium",
      "hard"
    ];

    if (!allowedDifficulties.includes(difficulty)) {
      return res.status(400).json({
        error: "Invalid quiz difficulty."
      });
    }

    const prompt = `
Create exactly ${requestedCount} multiple-choice questions.

Subject: ${subject}
Topic: ${topic}
Difficulty: ${difficulty}

Questions must test actual knowledge of the subject and topic.
Do not create generic study-skills questions.

Return ONLY valid JSON in this format:

{
  "title": "Quiz title",
  "questions": [
    {
      "question": "Question text",
      "options": [
        "Option A",
        "Option B",
        "Option C",
        "Option D"
      ],
      "correctIndex": 0,
      "explanation": "Explanation"
    }
  ]
}

Rules:
- Exactly four options per question.
- correctIndex must be 0, 1, 2 or 3.
- Exactly ${requestedCount} questions.
- No Markdown code fences.
- Return JSON only.
`;

    let quiz;
    let generationMode = "gemini";

    try {
      const aiResult = await askGeminiJSON(prompt);

      const questions = validateQuestions(
        aiResult.questions,
        requestedCount
      );

      quiz = {
        title: aiResult.title || `${topic} Quiz`,
        subject,
        topic,
        questions
      };

    } catch (aiError) {
      console.error(
        "Gemini quiz error:",
        aiError.message
      );

      // Use offline fallback if Gemini fails.
      quiz = createFallbackQuiz(
        subject,
        topic,
        Math.min(requestedCount, 5)
      );

      generationMode = "fallback";
    }

    return res.status(200).json({
      message: "Quiz generated successfully.",
      quiz,
      generationMode
    });

  } catch (error) {
    console.error("Quiz generation error:", error);

    return res.status(500).json({
      error: "Could not generate the quiz."
    });
  }
});


// POST /api/quiz/submit
router.post("/submit", requireAuth, (req, res) => {
  try {
    const { questions, answers } = req.body;

    if (
      !Array.isArray(questions) ||
      !Array.isArray(answers) ||
      questions.length === 0 ||
      questions.length !== answers.length
    ) {
      return res.status(400).json({
        error: "Invalid quiz submission."
      });
    }

    let score = 0;

    const results = questions.map((question, index) => {
      const correctIndex = Number(question.correctIndex);

      const selectedIndex = Number(answers[index]);

      const isCorrect =
        Number.isInteger(correctIndex) &&
        correctIndex >= 0 &&
        correctIndex < 4 &&
        selectedIndex === correctIndex;

      if (isCorrect) {
        score++;
      }

      return {
        questionNumber: index + 1,
        selectedIndex: answers[index],
        correctIndex,
        isCorrect,
        explanation: question.explanation || ""
      };
    });

    const total = questions.length;

    return res.status(200).json({
      score,
      total,
      percentage: Math.round((score / total) * 100),
      results
    });

  } catch (error) {
    console.error("Quiz submission error:", error);

    return res.status(500).json({
      error: "Could not submit quiz."
    });
  }
});

export default router;
