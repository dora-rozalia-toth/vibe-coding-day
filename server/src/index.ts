import { config as dotenvConfig } from "dotenv";
import path from "path";
// Load .env from the repo root regardless of which directory npm ran from
dotenvConfig({ path: path.resolve(__dirname, "../../.env") });

import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger as honoLogger } from "hono/logger";
import { serveStatic } from "@hono/node-server/serve-static";
import { createLogger } from "./logger.js";

const log = createLogger("server");

// Initialize DB schema on startup
import "./db/schema.js";

import sessionsRouter from "./routes/sessions.js";
import quizRouter from "./routes/quiz.js";
import materialRouter from "./routes/material.js";

const app = new Hono();

const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS?.split(",") ?? [
  "http://localhost:5173",
  "http://localhost:3000",
];

log.info("CORS allowed origins:", ALLOWED_ORIGINS);
log.info("OpenAI API key present:", !!process.env.OPENAI_API_KEY);
log.info("WEB_APP_URL:", process.env.WEB_APP_URL ?? "http://localhost:5173 (default)");

// HTTP request/response logging
app.use("*", honoLogger((msg, ...rest) => log.info(msg, ...rest)));

app.use(
  "/api/*",
  cors({
    origin: ALLOWED_ORIGINS,
    allowHeaders: ["Content-Type"],
    allowMethods: ["GET", "POST", "OPTIONS"],
  })
);

app.route("/api/sessions", sessionsRouter);
app.route("/api/sessions", quizRouter);
app.route("/api/sessions", materialRouter);

// Serve the built React app for all non-API routes
app.use("/*", serveStatic({ root: "../client/dist" }));
app.get("*", serveStatic({ path: "../client/dist/index.html" }));

const PORT = Number(process.env.PORT ?? 3000);

serve({ fetch: app.fetch, port: PORT }, (info) => {
  log.info(`Server running at http://localhost:${info.port}`);
});
