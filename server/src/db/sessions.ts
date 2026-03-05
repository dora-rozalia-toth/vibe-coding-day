import { v4 as uuidv4 } from "uuid";
import type { Difficulty, Session, SessionStatus, SkillPayload, TopicEntry } from "@vibe/shared";
import { db } from "./schema.js";

interface SessionRow {
  id: string;
  payload: string;
  status: string;
  selected_topics: string | null;
  final_level: string | null;
  material: string | null;
  created_at: string;
}

function rowToSession(row: SessionRow): Session {
  return {
    id: row.id,
    payload: JSON.parse(row.payload) as SkillPayload,
    status: row.status as SessionStatus,
    selected_topics: row.selected_topics ? (JSON.parse(row.selected_topics) as TopicEntry[]) : undefined,
    created_at: row.created_at,
    final_level: row.final_level as Difficulty | undefined,
    material: row.material ?? undefined,
  };
}

export function createSession(payload: SkillPayload): Session {
  const id = uuidv4();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO sessions (id, payload, status, created_at) VALUES (?, ?, 'created', ?)`
  ).run(id, JSON.stringify(payload), now);
  return getSession(id)!;
}

export function getSession(id: string): Session | null {
  const row = db.prepare(`SELECT * FROM sessions WHERE id = ?`).get(id) as SessionRow | undefined;
  return row ? rowToSession(row) : null;
}

export function updateSessionStatus(id: string, status: SessionStatus): void {
  db.prepare(`UPDATE sessions SET status = ? WHERE id = ?`).run(status, id);
}

export function setSessionFinalLevel(id: string, level: Difficulty): void {
  db.prepare(`UPDATE sessions SET final_level = ?, status = 'quiz_done' WHERE id = ?`).run(level, id);
}

export function setSessionSelectedTopics(id: string, topics: TopicEntry[]): void {
  db.prepare(
    `UPDATE sessions SET selected_topics = ?, status = 'topic_selected' WHERE id = ?`
  ).run(JSON.stringify(topics), id);
}

export function setSessionMaterial(id: string, material: string): void {
  db.prepare(`UPDATE sessions SET material = ?, status = 'material_ready' WHERE id = ?`).run(material, id);
}
