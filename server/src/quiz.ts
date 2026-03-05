import type { Difficulty, QuizAnswer, QuizQuestion } from "@vibe/shared";
import { DIFFICULTY_ORDER } from "@vibe/shared";

// Returns the next difficulty to serve based on the history of answers
export function nextDifficulty(answers: QuizAnswer[]): Difficulty {
  if (answers.length === 0) {
    // Start at intermediate
    return "intermediate";
  }
  const last = answers[answers.length - 1];
  const currentIdx = DIFFICULTY_ORDER.indexOf(last.difficulty);
  if (last.is_correct) {
    // Move harder
    return DIFFICULTY_ORDER[Math.min(currentIdx + 1, DIFFICULTY_ORDER.length - 1)];
  } else {
    // Move easier
    return DIFFICULTY_ORDER[Math.max(currentIdx - 1, 0)];
  }
}

// Pick the next question from the pool that matches the target difficulty
// Avoids questions that have already been answered
export function pickQuestion(
  pool: QuizQuestion[],
  answeredIds: Set<string>,
  targetDifficulty: Difficulty
): QuizQuestion | null {
  // First try to find one matching target difficulty not yet answered
  const match = pool.find(
    (q) => q.difficulty === targetDifficulty && !answeredIds.has(q.id)
  );
  if (match) return match;

  // Fall back: nearest difficulty available (search outward from target)
  const targetIdx = DIFFICULTY_ORDER.indexOf(targetDifficulty);
  for (let delta = 1; delta < DIFFICULTY_ORDER.length; delta++) {
    for (const offset of [delta, -delta]) {
      const idx = targetIdx + offset;
      if (idx < 0 || idx >= DIFFICULTY_ORDER.length) continue;
      const fallback = pool.find(
        (q) => q.difficulty === DIFFICULTY_ORDER[idx] && !answeredIds.has(q.id)
      );
      if (fallback) return fallback;
    }
  }
  return null;
}

// Compute the final knowledge level from a completed quiz
export function computeFinalLevel(answers: QuizAnswer[]): Difficulty {
  if (answers.length === 0) return "beginner";

  // Score = sum of difficulty_index for correct answers, normalized
  let score = 0;
  let maxScore = 0;
  for (const a of answers) {
    const idx = DIFFICULTY_ORDER.indexOf(a.difficulty);
    maxScore += idx;
    if (a.is_correct) score += idx;
  }

  // Also weight number of correct answers
  const correctCount = answers.filter((a) => a.is_correct).length;
  const accuracy = correctCount / answers.length;

  // Combined metric: 60% accuracy, 40% difficulty score
  const difficultyScore = maxScore > 0 ? score / maxScore : 0;
  const combined = accuracy * 0.6 + difficultyScore * 0.4;

  if (combined >= 0.85) return "expert";
  if (combined >= 0.65) return "advanced";
  if (combined >= 0.45) return "intermediate";
  if (combined >= 0.25) return "advanced_beginner";
  return "beginner";
}
