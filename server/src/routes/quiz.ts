import { Hono } from "hono";
import { getSession, updateSessionStatus, setSessionFinalLevel } from "../db/sessions.js";
import { saveQuestions, getQuestionsBySession, getQuestionById } from "../db/questions.js";
import { saveAnswer, getAnswersBySession, countAnswers } from "../db/answers.js";
import { generateQuestionPool } from "../llm.js";
import { nextDifficulty, pickQuestion, computeFinalLevel } from "../quiz.js";
import { createLogger } from "../logger.js";

const log = createLogger("route:quiz");
const app = new Hono();

const QUIZ_LENGTH = 5;

// GET /sessions/:id/quiz/next — get the next question
app.get("/:id/quiz/next", async (c) => {
  const id = c.req.param("id");
  log.debug("GET /quiz/next session_id=", id);

  const session = getSession(id);
  if (!session) {
    log.warn("Session not found id=", id);
    return c.json({ error: "Session not found" }, 404);
  }

  if (session.status === "quiz_done" || session.status === "material_ready") {
    log.info("Quiz already complete session_id=", id, "status=", session.status);
    return c.json({ error: "Quiz already completed", quiz_complete: true }, 400);
  }

  if (session.status === "created") {
    log.warn("Quiz requested before topic selection session_id=", id);
    return c.json({ error: "Select topics before starting the quiz" }, 400);
  }

  const answeredCount = countAnswers(id);
  log.debug("Answers so far session_id=", id, "count=", answeredCount);

  if (answeredCount >= QUIZ_LENGTH) {
    log.info("All questions answered session_id=", id);
    return c.json({ error: "Quiz already completed", quiz_complete: true }, 400);
  }

  // Generate question pool if not yet done
  let pool = getQuestionsBySession(id);
  log.debug("Pool size in DB session_id=", id, "pool=", pool.length);

  if (pool.length === 0) {
    const topicsToUse = session.selected_topics && session.selected_topics.length > 0
      ? session.selected_topics
      : session.payload.topics;
    log.info("No pool yet — generating questions session_id=", id, "topics=", topicsToUse.length, "selected=", !!session.selected_topics);
    try {
      const start = Date.now();
      const generated = await generateQuestionPool({ ...session.payload, topics: topicsToUse });
      log.info(`LLM generated ${generated.length} questions session_id=${id} ms=${Date.now() - start}`);

      pool = saveQuestions(
        id,
        generated.map((q) => ({
          difficulty: q.difficulty,
          question: q.question,
          options: q.options,
          correct_index: q.correct_index,
        }))
      );
      log.debug("Pool saved to DB session_id=", id, "saved=", pool.length);
    } catch (err) {
      log.error("Failed to generate questions session_id=", id, err);
      return c.json({ error: "Failed to generate quiz questions. Check OPENAI_API_KEY." }, 500);
    }
    updateSessionStatus(id, "quiz_in_progress");
    log.info("Session status → quiz_in_progress session_id=", id);
  }

  const answers = getAnswersBySession(id);
  const answeredIds = new Set(answers.map((a) => a.question_id));
  const targetDifficulty = nextDifficulty(answers);
  log.debug("Adaptive selection session_id=", id, "targetDifficulty=", targetDifficulty, "answeredIds=", answeredIds.size);

  const question = pickQuestion(pool, answeredIds, targetDifficulty);
  if (!question) {
    log.error("No matching question found session_id=", id, "pool=", pool.length, "answered=", answeredIds.size);
    return c.json({ error: "No more questions available" }, 500);
  }

  log.info(`Serving question session_id=${id} q=${question.id} difficulty=${question.difficulty} number=${answeredCount + 1}`);

  const { correct_index: _, ...safeQuestion } = question;
  return c.json({
    question: safeQuestion,
    question_number: answeredCount + 1,
    total: QUIZ_LENGTH,
  });
});

// POST /sessions/:id/quiz/answer — submit an answer
app.post("/:id/quiz/answer", async (c) => {
  const id = c.req.param("id");
  log.debug("POST /quiz/answer session_id=", id);

  const session = getSession(id);
  if (!session) {
    log.warn("Session not found id=", id);
    return c.json({ error: "Session not found" }, 404);
  }

  if (session.status === "created" || session.status === "topic_selected") {
    log.warn("Answer submitted before quiz started session_id=", id, "status=", session.status);
    return c.json({ error: "Quiz has not started yet" }, 400);
  }

  if (session.status === "quiz_done" || session.status === "material_ready") {
    log.warn("Quiz already completed session_id=", id);
    return c.json({ error: "Quiz already completed" }, 400);
  }

  let body: { question_id: string; selected_index: number };
  try {
    body = await c.req.json();
  } catch (err) {
    log.error("Failed to parse answer body session_id=", id, err);
    return c.json({ error: "Invalid JSON" }, 400);
  }

  const { question_id, selected_index } = body;
  log.debug("Answer received session_id=", id, "question_id=", question_id, "selected_index=", selected_index);

  if (typeof question_id !== "string" || typeof selected_index !== "number") {
    log.warn("Invalid answer payload session_id=", id, "body=", body);
    return c.json({ error: "question_id (string) and selected_index (number) required" }, 400);
  }

  const question = getQuestionById(question_id);
  if (!question || question.session_id !== id) {
    log.warn("Question not found or wrong session question_id=", question_id, "session_id=", id);
    return c.json({ error: "Question not found for this session" }, 404);
  }

  const isCorrect = selected_index === question.correct_index;
  const answeredCount = countAnswers(id);
  const questionNumber = answeredCount + 1;

  log.info(`Answer session_id=${id} q=${question_id} difficulty=${question.difficulty} selected=${selected_index} correct=${question.correct_index} isCorrect=${isCorrect} questionNumber=${questionNumber}`);

  saveAnswer(id, question.id, questionNumber, selected_index, isCorrect, question.difficulty);

  const quizComplete = questionNumber >= QUIZ_LENGTH;
  let finalLevel = undefined;

  if (quizComplete) {
    const allAnswers = getAnswersBySession(id);
    finalLevel = computeFinalLevel(allAnswers);
    setSessionFinalLevel(id, finalLevel);
    log.info(`Quiz complete session_id=${id} final_level=${finalLevel}`);
  }

  return c.json({
    is_correct: isCorrect,
    correct_index: question.correct_index,
    quiz_complete: quizComplete,
    final_level: finalLevel,
  });
});

export default app;
