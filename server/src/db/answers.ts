import type { Difficulty, QuizAnswer } from "@vibe/shared";
import { db } from "./schema.js";

interface AnswerRow {
  id: number;
  session_id: string;
  question_id: string;
  question_number: number;
  selected_index: number;
  is_correct: number;
  difficulty: string;
  answered_at: string;
}

export function saveAnswer(
  sessionId: string,
  questionId: string,
  questionNumber: number,
  selectedIndex: number,
  isCorrect: boolean,
  difficulty: Difficulty
): void {
  db.prepare(
    `INSERT INTO answers (session_id, question_id, question_number, selected_index, is_correct, difficulty, answered_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(sessionId, questionId, questionNumber, selectedIndex, isCorrect ? 1 : 0, difficulty, new Date().toISOString());
}

export function getAnswersBySession(sessionId: string): QuizAnswer[] {
  const rows = db
    .prepare(`SELECT * FROM answers WHERE session_id = ? ORDER BY question_number ASC`)
    .all(sessionId) as AnswerRow[];
  return rows.map((r) => ({
    question_id: r.question_id,
    selected_index: r.selected_index,
    is_correct: r.is_correct === 1,
    difficulty: r.difficulty as Difficulty,
  }));
}

export function countAnswers(sessionId: string): number {
  const row = db
    .prepare(`SELECT COUNT(*) as cnt FROM answers WHERE session_id = ?`)
    .get(sessionId) as { cnt: number };
  return row.cnt;
}
