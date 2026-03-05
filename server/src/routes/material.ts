import { Hono } from "hono";
import { getSession, setSessionMaterial } from "../db/sessions.js";
import { generateMaterial } from "../llm.js";
import { createLogger } from "../logger.js";

const log = createLogger("route:material");
const app = new Hono();

// GET /sessions/:id/material — get (or generate) educational material
app.get("/:id/material", async (c) => {
  const id = c.req.param("id");
  log.debug("GET /material session_id=", id);

  const session = getSession(id);
  if (!session) {
    log.warn("Session not found id=", id);
    return c.json({ error: "Session not found" }, 404);
  }

  log.debug("Session status=", session.status, "has_material=", !!session.material, "final_level=", session.final_level);

  if (["created", "topic_selected", "quiz_in_progress"].includes(session.status)) {
    log.warn("Material requested before quiz complete session_id=", id, "status=", session.status);
    return c.json({ error: "Complete the quiz first" }, 400);
  }

  if (session.material) {
    log.info("Returning cached material session_id=", id);
    return c.json({ material: session.material });
  }

  if (!session.final_level) {
    log.error("No final_level for session session_id=", id);
    return c.json({ error: "Quiz result not found" }, 500);
  }

  const topicsToUse = session.selected_topics && session.selected_topics.length > 0
    ? session.selected_topics
    : session.payload.topics;
  log.info(`Generating material session_id=${id} level=${session.final_level} topics=${topicsToUse.length}`);
  const start = Date.now();

  try {
    const material = await generateMaterial(
      { ...session.payload, topics: topicsToUse },
      session.final_level
    );
    log.info(`Material generated session_id=${id} chars=${material.length} ms=${Date.now() - start}`);
    setSessionMaterial(id, material);
    return c.json({ material });
  } catch (err) {
    log.error(`Material generation failed session_id=${id} ms=${Date.now() - start}`, err);
    return c.json({ error: "Failed to generate educational material. Check OPENAI_API_KEY." }, 500);
  }
});

export default app;
