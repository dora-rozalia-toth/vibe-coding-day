#!/usr/bin/env node
import "dotenv/config";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import path from "path";
import fs from "fs";
import Database from "better-sqlite3";
import { v4 as uuidv4 } from "uuid";
import type { SkillPayload, TopicEntry } from "@vibe/shared";

const WEB_APP_URL = process.env.WEB_APP_URL ?? "http://localhost:5173";

// Resolve data dir relative to this file's package root
const PACKAGE_ROOT = path.resolve(__dirname, "..", "..");
const DATA_DIR = path.join(PACKAGE_ROOT, "data");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
const DB_PATH = path.join(DATA_DIR, "app.sqlite");
const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'created',
    final_level TEXT,
    material TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    question TEXT NOT NULL,
    options TEXT NOT NULL,
    correct_index INTEGER NOT NULL,
    pool_index INTEGER NOT NULL,
    FOREIGN KEY (session_id) REFERENCES sessions(id)
  );
  CREATE TABLE IF NOT EXISTS answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    question_number INTEGER NOT NULL,
    selected_index INTEGER NOT NULL,
    is_correct INTEGER NOT NULL,
    difficulty TEXT NOT NULL,
    answered_at TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES sessions(id)
  );
`);

const server = new McpServer({
  name: "vibe-learning",
  version: "1.0.0",
});

// start_learning_session tool
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — TS2589 from Zod ↔ MCP SDK type depth; runtime works fine
server.tool(
  "start_learning_session",
  "Start a learning session for a developer based on topics detected from recent code changes. Returns a session ID and a URL to open in the browser to take an adaptive quiz and receive personalised educational material.",
  {
    repo_name: z.string().describe("Name of the repository"),
    repo_path_or_url: z.string().describe("Path or URL to the repository"),
    topics: z
      .string()
      .describe(
        'JSON array of topic objects. Each: { "name": string, "confidence": "low"|"medium"|"high", "evidence": string[] }'
      ),
    summary: z.string().describe("Short summary of the code changes"),
    scope: z.string().describe('Scope of analysis, e.g. "branch_diff"'),
  },
  async (args) => {
    let topicsArray: TopicEntry[];
    try {
      topicsArray = JSON.parse(args.topics) as TopicEntry[];
      if (!Array.isArray(topicsArray) || topicsArray.length === 0) {
        throw new Error("topics must be a non-empty JSON array");
      }
    } catch (e) {
      return {
        content: [{ type: "text" as const, text: `Invalid topics JSON: ${(e as Error).message}` }],
        isError: true,
      };
    }

    const payload: SkillPayload = {
      version: "1",
      repo_name: args.repo_name,
      repo_path_or_url: args.repo_path_or_url,
      topics: topicsArray,
      summary: args.summary,
      scope: "branch_diff",
    };

    const id = uuidv4();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO sessions (id, payload, status, created_at) VALUES (?, ?, 'created', ?)`
    ).run(id, JSON.stringify(payload), now);

    const webUrl = `${WEB_APP_URL}/sessions/${id}`;
    const topicNames = payload.topics.map((t: TopicEntry) => `• ${t.name}`).join("\n");

    return {
      content: [
        {
          type: "text" as const,
          text: [
            `Learning session created for **${payload.repo_name}**!`,
            "",
            `**Topics detected:**`,
            topicNames,
            "",
            `**Open this URL in your browser to start the quiz:**`,
            webUrl,
            "",
            `Session ID: ${id}`,
            "",
            `You will be quizzed with 5 adaptive questions (beginner → expert) on these topics.`,
            `After completing the quiz, personalised educational material will be generated for you.`,
          ].join("\n"),
        },
      ],
    };
  }
);

// get_session_status tool
server.tool(
  "get_session_status",
  "Check the status of a learning session (quiz progress, computed level, material availability).",
  {
    session_id: z.string().describe("The session ID returned by start_learning_session"),
  },
  async ({ session_id }) => {
    const row = db
      .prepare(`SELECT id, status, final_level, created_at FROM sessions WHERE id = ?`)
      .get(session_id) as
      | { id: string; status: string; final_level: string | null; created_at: string }
      | undefined;

    if (!row) {
      return {
        content: [{ type: "text" as const, text: `Session ${session_id} not found.` }],
        isError: true,
      };
    }

    const { cnt: answerCount } = db
      .prepare(`SELECT COUNT(*) as cnt FROM answers WHERE session_id = ?`)
      .get(session_id) as { cnt: number };

    const lines = [
      `**Session ID**: ${row.id}`,
      `**Status**: ${row.status}`,
      `**Questions answered**: ${answerCount}/5`,
    ];

    if (row.final_level) {
      lines.push(`**Final level**: ${row.final_level.replace(/_/g, " ")}`);
    }

    const webUrl = `${WEB_APP_URL}/sessions/${row.id}`;
    if (row.status === "material_ready") {
      lines.push(`**Educational material**: ready — open ${webUrl} to view`);
    } else {
      lines.push(`**Open in browser**: ${webUrl}`);
    }

    return {
      content: [{ type: "text" as const, text: lines.join("\n") }],
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Vibe learning MCP server running on stdio");
}

main().catch((err) => {
  console.error("MCP server error:", err);
  process.exit(1);
});
