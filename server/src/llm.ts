import OpenAI from "openai";
import type { Difficulty, SkillPayload } from "@vibe/shared";
import { DIFFICULTY_ORDER } from "@vibe/shared";
import { createLogger } from "./logger.js";

const log = createLogger("llm");

// Lazy client — created on first use so dotenv has already loaded by then
let _openai: OpenAI | null = null;
function getOpenAI(): OpenAI {
  if (!_openai) {
    const key = process.env.OPENAI_API_KEY;
    if (!key) {
      log.error("OPENAI_API_KEY is not set — cannot make LLM call");
      throw new Error("OPENAI_API_KEY environment variable is not set");
    }
    log.info("Initialising OpenAI client");
    _openai = new OpenAI({ apiKey: key });
  }
  return _openai;
}

export interface GeneratedQuestion {
  difficulty: Difficulty;
  question: string;
  options: string[];
  correct_index: number;
}

const DIFFICULTY_DESCRIPTIONS: Record<Difficulty, string> = {
  beginner: "very basic conceptual question requiring no prior experience",
  advanced_beginner: "foundational question assuming some familiarity with the concept",
  intermediate: "practical question requiring solid understanding and usage experience",
  advanced: "nuanced question requiring deep knowledge of edge cases and internals",
  expert: "expert-level question requiring mastery, architectural insight, or uncommon knowledge",
};

export async function generateQuestionPool(payload: SkillPayload): Promise<GeneratedQuestion[]> {
  const topicList = payload.topics
    .map((t) => `- ${t.name} (confidence: ${t.confidence})`)
    .join("\n");

  log.info(`Calling gpt-4.1 for question pool repo=${payload.repo_name} topics=${payload.topics.length}`);
  log.debug("Topics:", topicList);

  const systemMessage = `You are a technical quiz generator. Your output is consumed by an automated system that checks answer-length distributions.

HARD CONSTRAINTS — violating any of these causes the quiz to be rejected:
1. All 4 options for every question must be within ±3 words of each other. Count the words before finalising.
2. The correct answer must NEVER be the longest option. If it is, shorten it to match the others.
3. Every wrong answer must be a specific, plausible technical statement — not a vague one-liner.
4. All 4 options must share the same grammatical form (all noun phrases, all verb phrases, all short sentences, or all code snippets).
5. The correct_index must be distributed across 0, 1, 2, 3 — not concentrated on any single position.
6. Never use "None of the above", "All of the above", or placeholder text.

GENERATION ORDER (follow this for every question):
  a. Write the question.
  b. Write 3 wrong answers. Choose their length target (e.g. "~10 words").
  c. Write the correct answer to EXACTLY match that length target.
  d. Arrange all 4 in a random order and record correct_index.`;

  const prompt = `A developer has been working on a repository called "${payload.repo_name}".

Topics covered:
${topicList}

Summary of changes: ${payload.summary}

Generate exactly 10 multiple-choice questions, 2 per difficulty level:
${DIFFICULTY_ORDER.map((d) => `- ${d}: ${DIFFICULTY_DESCRIPTIONS[d]}`).join("\n")}

Additional rules:
- Do NOT prefix options with "A.", "B.", "C.", "D." — the UI adds letters automatically
- Each question must be directly relevant to the topics above
- Do not repeat the same concept twice

Respond ONLY with a valid JSON array (no markdown fences):
[
  {
    "difficulty": "beginner",
    "question": "What is X?",
    "options": ["Option text", "Option text", "Option text", "Option text"],
    "correct_index": 2
  },
  ...
]`;

  let rawText = "";
  try {
    const response = await getOpenAI().chat.completions.create({
      model: "gpt-4.1",
      messages: [
        { role: "system", content: systemMessage },
        { role: "user", content: prompt },
      ],
      max_tokens: 3000,
      temperature: 0.7,
    });

    rawText = response.choices[0]?.message?.content ?? "[]";
    log.debug("Raw LLM response (first 200 chars):", rawText.slice(0, 200));
    log.debug("Token usage:", response.usage);
  } catch (err) {
    log.error("OpenAI API call failed (generateQuestionPool):", err);
    throw err;
  }

  let parsed: GeneratedQuestion[];
  try {
    // Strip markdown fences if the model ignores our instruction
    const clean = rawText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    parsed = JSON.parse(clean) as GeneratedQuestion[];
  } catch (err) {
    log.error("Failed to parse LLM JSON response:", err);
    log.error("Raw text was:", rawText);
    throw new Error("LLM returned invalid JSON for question pool");
  }

  log.info(`Question pool parsed successfully count=${parsed.length}`);
  const byDifficulty = parsed.reduce<Record<string, number>>((acc, q) => {
    acc[q.difficulty] = (acc[q.difficulty] ?? 0) + 1;
    return acc;
  }, {});
  log.debug("Questions by difficulty:", byDifficulty);

  // Post-process: trim any option that is more than 40% longer than the median
  // option length for that question. This is a hard backstop against the model
  // ignoring the length-balance instructions.
  const balanced = parsed.map((q) => {
    const wordCounts = q.options.map((o) => o.trim().split(/\s+/).length);
    const sorted = [...wordCounts].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const cap = Math.ceil(median * 1.4);

    let trimmed = false;
    const options = q.options.map((opt, i) => {
      if (wordCounts[i] <= cap) return opt;
      // Truncate at the last word boundary within the cap
      const words = opt.trim().split(/\s+/);
      const shortened = words.slice(0, cap).join(" ");
      trimmed = true;
      log.debug(`Trimmed option ${i} of question "${q.question.slice(0, 40)}…" from ${wordCounts[i]} to ${cap} words`);
      return shortened;
    });

    if (trimmed) log.debug(`Length-balanced question: "${q.question.slice(0, 60)}…"`);
    return { ...q, options };
  });

  return balanced;
}

export async function generateMaterial(
  payload: SkillPayload,
  finalLevel: Difficulty
): Promise<string> {
  const topicList = payload.topics
    .map((t) => `- **${t.name}** (confidence: ${t.confidence})${t.evidence.length > 0 ? ` — related files: ${t.evidence.slice(0, 3).join(", ")}` : ""}`)
    .join("\n");

  const levelDescriptions: Record<Difficulty, string> = {
    beginner: "the developer is a beginner and needs fundamental explanations with simple analogies and examples",
    advanced_beginner: "the developer has basic familiarity but needs clear explanations with practical examples",
    intermediate: "the developer has solid foundational knowledge and can handle practical depth with real-world patterns",
    advanced: "the developer is advanced and wants deep-dive content covering internals, edge cases, and best practices",
    expert: "the developer is an expert and wants cutting-edge insights, architectural trade-offs, and advanced patterns",
  };

  log.info(`Calling gpt-5.2 (web_search) for material repo=${payload.repo_name} level=${finalLevel}`);

  const mainTopics = payload.topics.slice(0, 3).map((t) => t.name);
  const youtubeQueries = mainTopics.map((t) => `"${t} tutorial" site:youtube.com`);
  log.info(`YouTube search queries: ${youtubeQueries.map((q) => `[${q}]`).join(", ")}`);

  const prompt = `You are an expert technical educator creating personalized learning material. You have live web search — you MUST use it multiple times before writing.

A developer has been working on a repository called "${payload.repo_name}" covering these topics:
${topicList}

Summary of what they built: ${payload.summary}

Based on their quiz results, ${levelDescriptions[finalLevel]}.

MANDATORY SEARCHES — perform all of these before writing a single word of the material:

1. YouTube videos (REQUIRED — do this first):
   Search specifically for YouTube videos using these queries one at a time:
   ${youtubeQueries.map((q) => `- ${q}`).join("\n   ")}
   From the results, pick the 2–3 most relevant videos. A youtube.com/watch?v= URL is a real video — include it.

2. Official documentation:
   Search for the official docs homepage for each key technology in the topics list.

3. Blog post or article:
   Search for a recent, high-quality article or blog post about the main topic.

STEP 2 — Write the material using EXACTLY this structure. Every section is required. Keep sections 1–4 concise (150–200 words each) so section 5 always fits.

## 1. Overview
Brief summary of the topics and why they matter.

## 2. Core Concepts
Explain each topic at the right depth for a ${finalLevel.replace("_", " ")} developer.

## 3. Practical Examples
Code examples or real-world scenarios relevant to their changes.

## 4. Key Takeaways
Bullet list of the most important things to remember.

## 5. Further Learning
REQUIRED — this section MUST appear and MUST include all three of the following:
- **YouTube videos** (2–3): each as a clickable markdown link [Video Title](https://www.youtube.com/watch?v=...) with a one-sentence description. If the search returned youtube.com/watch URLs, include them. This subsection is non-negotiable.
- **Official documentation** links
- **Article or blog post** link

Rules:
- Use markdown with clickable links
- YouTube queries to use: ${youtubeQueries.join(" | ")}
- Add this disclaimer at the very end: *This material is AI-generated for educational purposes based on the repository changes.*

Write all 5 sections now:`;

  let content: string;
  try {
    // Use the Responses API so the model can perform live web searches
    const response = await getOpenAI().responses.create({
      model: "gpt-5.2",
      tools: [{ type: "web_search_preview" }],
      input: prompt,
      max_output_tokens: 4000,
    });

    content = response.output_text ?? "Educational material could not be generated.";
    log.debug("Token usage:", response.usage);
    log.info(`Material received chars=${content.length}`);
  } catch (err) {
    log.error("OpenAI API call failed (generateMaterial):", err);
    throw err;
  }

  return content;
}
