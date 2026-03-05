import { Hono } from "hono";
import type { SkillPayload } from "@vibe/shared";
import { createSession, getSession, setSessionSelectedTopics } from "../db/sessions.js";
import { createLogger } from "../logger.js";

const log = createLogger("route:sessions");
const app = new Hono();

const WEB_APP_URL = process.env.WEB_APP_URL ?? "http://localhost:5173";

app.post("/", async (c) => {
  log.debug("POST /api/sessions — parsing body");
  let payload: SkillPayload;
  try {
    payload = await c.req.json<SkillPayload>();
  } catch (err) {
    log.error("Failed to parse request body:", err);
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  log.debug("Payload received — repo:", payload.repo_name, "topics:", payload.topics?.length ?? 0);

  if (!payload.topics || !Array.isArray(payload.topics) || payload.topics.length === 0) {
    log.warn("Rejected: payload has no topics");
    return c.json({ error: "Payload must include at least one topic" }, 400);
  }

  const session = createSession(payload);
  const webUrl = `${WEB_APP_URL}/sessions/${session.id}`;

  log.info(`Session created id=${session.id} repo=${payload.repo_name} topics=${payload.topics.length} url=${webUrl}`);

  return c.json({
    session_id: session.id,
    web_app_url: webUrl,
  });
});

app.get("/:id", (c) => {
  const id = c.req.param("id");
  log.debug("GET /api/sessions/:id id=", id);

  const session = getSession(id);
  if (!session) {
    log.warn("Session not found id=", id);
    return c.json({ error: "Session not found" }, 404);
  }

  log.debug("Session found id=", id, "status=", session.status);
  return c.json({ session });
});

// POST /sessions/:id/topics — save the user's topic selection
app.post("/:id/topics", async (c) => {
  const id = c.req.param("id");
  log.debug("POST /api/sessions/:id/topics id=", id);

  const session = getSession(id);
  if (!session) {
    log.warn("Session not found id=", id);
    return c.json({ error: "Session not found" }, 404);
  }

  if (session.status !== "created") {
    log.warn("Topic selection attempted on non-created session id=", id, "status=", session.status);
    return c.json({ error: "Topic selection only valid for new sessions" }, 400);
  }

  let body: { selected_topic_names: string[] };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  const { selected_topic_names } = body;
  if (!Array.isArray(selected_topic_names) || selected_topic_names.length === 0) {
    log.warn("No topics selected id=", id);
    return c.json({ error: "At least one topic must be selected" }, 400);
  }

  const nameSet = new Set(selected_topic_names);
  const selectedTopics = session.payload.topics.filter((t) => nameSet.has(t.name));

  if (selectedTopics.length === 0) {
    log.warn("None of the selected topic names matched id=", id, "names=", selected_topic_names);
    return c.json({ error: "None of the provided topic names matched this session" }, 400);
  }

  setSessionSelectedTopics(id, selectedTopics);
  const updated = getSession(id)!;

  log.info(`Topics selected id=${id} selected=${selectedTopics.length}/${session.payload.topics.length}`);
  return c.json({ session: updated });
});

export default app;
