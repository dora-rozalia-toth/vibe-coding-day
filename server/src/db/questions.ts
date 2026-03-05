import { v4 as uuidv4 } from "uuid";
import type { Difficulty, QuizQuestion } from "@vibe/shared";
import { db } from "./schema.js";

interface QuestionRow {
  id: string;
  session_id: string;
  difficulty: string;
  question: string;
  options: string;
  correct_index: number;
  pool_index: number;
}

function rowToQuestion(row: QuestionRow): QuizQuestion {
  return {
    id: row.id,
    session_id: row.session_id,
    difficulty: row.difficulty as Difficulty,
    question: row.question,
    options: JSON.parse(row.options) as string[],
    correct_index: row.correct_index,
  };
}

export function saveQuestions(
  sessionId: string,
  questions: Array<{ difficulty: Difficulty; question: string; options: string[]; correct_index: number }>
): QuizQuestion[] {
  const saved: QuizQuestion[] = [];
  const insert = db.prepare(
    `INSERT INTO questions (id, session_id, difficulty, question, options, correct_index, pool_index)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insertMany = db.transaction(() => {
    questions.forEach((q, i) => {
      const id = uuidv4();
      insert.run(id, sessionId, q.difficulty, q.question, JSON.stringify(q.options), q.correct_index, i);
      saved.push({ id, session_id: sessionId, ...q });
    });
  });
  insertMany();
  return saved;
}

export function getQuestionsBySession(sessionId: string): QuizQuestion[] {
  const rows = db
    .prepare(`SELECT * FROM questions WHERE session_id = ? ORDER BY pool_index ASC`)
    .all(sessionId) as QuestionRow[];
  return rows.map(rowToQuestion);
}

export function getQuestionById(id: string): QuizQuestion | null {
  const row = db.prepare(`SELECT * FROM questions WHERE id = ?`).get(id) as QuestionRow | undefined;
  return row ? rowToQuestion(row) : null;
}
