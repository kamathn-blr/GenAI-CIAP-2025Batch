import { explainAcademicConcept, summarizeStudyNotes, generatePracticeQuiz } from '../services/geminiService.js';

export const explain = async (req, res, next) => {
  try {
    const { question, subject, context } = req.body;
    if (!question || question.trim() === '') {
      return res.status(400).json({
        success: false,
        error: 'Please provide a valid question or concept to explain.',
      });
    }

    const result = await explainAcademicConcept({
      question: question.trim(),
      subject: subject?.trim(),
      context: context?.trim(),
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const summarize = async (req, res, next) => {
  try {
    const { text, title, subject, target_length } = req.body;
    if (!text || text.trim().length < 20) {
      return res.status(400).json({
        success: false,
        error: 'Please provide study notes text (at least 20 characters) to summarize.',
      });
    }

    const result = await summarizeStudyNotes({
      text: text.trim(),
      title: title?.trim(),
      subject: subject?.trim(),
      target_length,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const generateQuiz = async (req, res, next) => {
  try {
    const { topic, subject, count } = req.body;
    if (!topic || topic.trim() === '') {
      return res.status(400).json({
        success: false,
        error: 'Please provide a topic to generate practice quiz questions.',
      });
    }

    const result = await generatePracticeQuiz({
      topic: topic.trim(),
      subject: subject?.trim(),
      count: count || 3,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export default {
  explain,
  summarize,
  generateQuiz,
};
