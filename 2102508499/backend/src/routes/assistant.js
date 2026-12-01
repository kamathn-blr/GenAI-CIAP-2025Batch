
import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { askGemini } from "../services/gemini.js";

const router = Router();

// AI Tutor endpoint
router.post("/ask", requireAuth, async (req, res) => {
  try {
    const { question, subject = "General studies" } = req.body;

    // Validate question
    if (!question || typeof question !== "string" || !question.trim()) {
      return res.status(400).json({
        error: "Please enter a valid question."
      });
    }

    // Validate subject
    const safeSubject =
      typeof subject === "string" && subject.trim()
        ? subject.trim().slice(0, 100)
        : "General studies";

    const safeQuestion = question.trim().slice(0, 5000);

    console.log("AI Tutor request received");
    console.log("Subject:", safeSubject);

    // Create tutor prompt
    const prompt = `
You are AI StudyMate, a friendly and knowledgeable AI tutor.

Your job is to help college students understand their subjects.

SUBJECT: ${safeSubject}

STUDENT QUESTION:
${safeQuestion}

INSTRUCTIONS:

1. Explain concepts using simple English.
2. Assume the student is a beginner.
3. Break complicated concepts into small steps.
4. Give practical examples wherever possible.
5. Use headings and bullet points when useful.
6. Explain technical terms clearly.
7. Include important exam points.
8. Include a short summary at the end.
9. Do not give unnecessarily complicated explanations.
10. Be friendly, patient and encouraging.

Provide a clear and useful answer.
`;

    // Get response from Gemini
    const answer = await askGemini(prompt);

    console.log("AI Tutor response generated successfully");

    return res.status(200).json({
      success: true,
      answer
    });

  } catch (error) {
    console.error("AI TUTOR ERROR:", error);

    const errorMessage = error.message || "";

    let statusCode = 500;
    let message = "AI Tutor is temporarily unavailable. Please try again.";

    if (
      error.status === 503 ||
      /UNAVAILABLE|high demand|overloaded/i.test(errorMessage)
    ) {
      statusCode = 503;
      message = "Gemini is experiencing high demand. Please try again shortly.";
    } else if (
      error.status === 429 ||
      /RESOURCE_EXHAUSTED|quota exceeded/i.test(errorMessage)
    ) {
      statusCode = 429;
      message = "Gemini API quota exceeded. Please check your API usage.";
    } else if (
      /timed out|timeout/i.test(errorMessage)
    ) {
      statusCode = 504;
      message = "AI Tutor took too long to respond. Please try again.";
    } else if (
      /API key is missing|API_KEY_INVALID|invalid api key/i.test(errorMessage)
    ) {
      statusCode = 500;
      message = "Gemini API configuration error. Please check your backend API key.";
    }

    return res.status(statusCode).json({
      success: false,
      error: message
    });
  }
});

export default router;
