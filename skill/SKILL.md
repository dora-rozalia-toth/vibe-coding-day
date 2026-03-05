---
name: vibe-topic-detection
description: Detect the core technical topics from this Cursor chat session and start a Vibe learning session via MCP. Use when the developer asks to "learn from my changes", "start a learning session", "quiz me on this code", or wants educational material about what was just built. Requires the vibe-learning MCP server to be configured in Cursor settings.
---

# Vibe Topic Detection

Derives focused learning topics from the **current chat session** — what the developer asked for, what was explained, and what was built — and starts a personalized adaptive quiz session.

The chat is the primary signal. The git diff is a secondary check. This prevents topic bloat from noisy diffs.

## Steps

### 1. Extract intent and topics from the chat

Review the conversation so far in this session and answer:

- **What was the developer trying to build or fix?** (the stated goal from their prompts)
- **What concepts did the AI explain or implement?** (libraries, patterns, APIs, algorithms used)
- **What problem was being solved?** (not the tools — the underlying problem)

From this, produce a focused list of **3–5 topics**. Quality over quantity.

Rules for topic selection:
- Prefer concepts the developer **encountered for the first time** or that were **central to the solution** — these are what they most need to learn.
- Avoid generic topics already well-understood (e.g. "JavaScript", "functions", "variables").
- Avoid listing every technology in the diff; only include those that were **meaningfully discussed or introduced**.
- A topic should answer: "If I quizzed someone on this after reading this chat, would they need to know it to have built this?" If no, drop it.

### 2. Cross-check with the git diff (optional but recommended)

Run `git diff main...HEAD` (or `git diff $(git merge-base HEAD main)...HEAD`) to confirm topics are grounded in actual changes. Use this to:
- Validate that a chat-derived topic has real evidence in the code.
- Catch any important concept present in the code that was not explicitly discussed.
- Add `evidence` file paths for each topic.

If the diff is empty or unavailable, skip this step and rely on the chat alone.

### 3. Score each topic

For each topic set:
- `confidence`: `"high"` if the concept was central to the session (the main thing built or debugged), `"medium"` if it was an important supporting concept, `"low"` if it was mentioned briefly or implied.
- `evidence`: 1–3 file paths from the diff, or short code snippet identifiers.

Discard any topic with `confidence: "low"` that also has no code evidence.

### 4. Write the summary

Write 1–2 sentences that describe **what the developer built or fixed in this session** — not what technologies they used. Focus on the outcome.

Good: "Built an adaptive quiz system that generates questions from detected code topics and adjusts difficulty based on correctness."

Bad: "Used React, Hono, SQLite, and OpenAI to create a learning app."

### 5. Call the MCP tool

Call `start_learning_session` with:
- `repo_name`: from `git remote get-url origin` or the current directory name
- `repo_path_or_url`: the remote URL or local path
- `topics`: a **JSON string** (not a raw object) of the topics array
- `summary`: the 1–2 sentence outcome summary
- `scope`: `"branch_diff"`

### 6. Present the link

Show the returned URL and tell the developer to open it in their browser.

The web app will open on a **topic selection screen** — a multiple-choice picker showing all the detected topics. The developer picks which ones they want to be quizzed on, then submits. The quiz and the generated learning material will be focused on exactly those topics.

---

## Example — good vs bad topic detection

**Scenario**: Chat session where the developer built JWT authentication with refresh tokens and asked why access tokens are short-lived.

**Bad (too many, too generic):**
```json
[
  { "name": "Node.js", "confidence": "high", "evidence": ["server/index.ts"] },
  { "name": "TypeScript", "confidence": "high", "evidence": ["src/auth.ts"] },
  { "name": "HTTP", "confidence": "medium", "evidence": [] },
  { "name": "JWT authentication", "confidence": "high", "evidence": ["src/auth.ts"] },
  { "name": "Cookies", "confidence": "medium", "evidence": ["src/auth.ts"] },
  { "name": "Databases", "confidence": "low", "evidence": [] },
  { "name": "Refresh tokens", "confidence": "high", "evidence": ["src/auth.ts"] }
]
```

**Good (focused on what was actually learned):**
```json
[
  { "name": "JWT authentication", "confidence": "high", "evidence": ["src/auth.ts", "src/middleware/guard.ts"] },
  { "name": "Refresh token rotation", "confidence": "high", "evidence": ["src/auth.ts"] },
  { "name": "Token expiry and security trade-offs", "confidence": "medium", "evidence": [] }
]
```

---

## Notes

- Always pass `topics` as a **JSON string** (stringify the array), not a raw array — the MCP tool parameter is typed as string.
- If `git diff` fails (not a git repo), rely entirely on the chat session for topic detection.
- The MCP server must be running locally (`npm run dev:server` in the vibe-coding-day repo) and configured in Cursor settings via `.cursor/mcp.json`.
