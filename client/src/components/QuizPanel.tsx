import { useCallback, useEffect, useRef, useState } from "react";
import type { Difficulty, Session } from "@vibe/shared";
import { api } from "../api/client";
import LoadingSpinner from "./LoadingSpinner";
import styles from "./QuizPanel.module.css";

interface Question {
  id: string;
  session_id: string;
  difficulty: Difficulty;
  question: string;
  options: string[];
}

type AnswerState = "unanswered" | "correct" | "incorrect" | "skipped";

interface Props {
  session: Session;
  onComplete: (updatedSession: Session) => void;
}

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  beginner: "Beginner",
  advanced_beginner: "Advanced Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
  expert: "Expert",
};

const DIFFICULTY_COLOR: Record<Difficulty, string> = {
  beginner: "#22c55e",
  advanced_beginner: "#84cc16",
  intermediate: "#f59e0b",
  advanced: "#f97316",
  expert: "#ef4444",
};

export default function QuizPanel({ session, onComplete }: Props) {
  const [question, setQuestion] = useState<Question | null>(null);
  const [questionNumber, setQuestionNumber] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [answerState, setAnswerState] = useState<AnswerState>("unanswered");
  const [correctIdx, setCorrectIdx] = useState<number | null>(null);
  const [finalLevel, setFinalLevel] = useState<Difficulty | null>(null);

  // Generation counter: incremented every time a new fetch is started.
  // Any response whose generation doesn't match the current value is stale and discarded.
  const fetchGen = useRef(0);

  const loadNextQuestion = useCallback(async () => {
    const gen = ++fetchGen.current;
    setLoading(true);
    setError("");
    setSelectedIdx(null);
    setAnswerState("unanswered");
    setCorrectIdx(null);
    try {
      const res = await api.getNextQuestion(session.id);
      if (gen !== fetchGen.current) return; // superseded by a newer request
      setQuestion(res.question as Question);
      setQuestionNumber(res.question_number);
    } catch (err) {
      if (gen !== fetchGen.current) return;
      setError(err instanceof Error ? err.message : "Failed to load question");
    } finally {
      if (gen === fetchGen.current) setLoading(false);
    }
  }, [session.id]);

  useEffect(() => {
    loadNextQuestion();
  }, [loadNextQuestion]);

  const handleSelect = (idx: number) => {
    if (answerState !== "unanswered" || submitting) return;
    setSelectedIdx(idx);
  };

  const handleIDontKnow = async () => {
    if (!question || submitting || answerState !== "unanswered") return;
    setSubmitting(true);
    try {
      const res = await api.submitAnswer(session.id, question.id, -1);
      setAnswerState("skipped");
      setCorrectIdx(res.correct_index);

      if (res.quiz_complete && res.final_level) {
        setFinalLevel(res.final_level);
        setTimeout(() => {
          onComplete({ ...session, status: "quiz_done", final_level: res.final_level });
        }, 2000);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit answer");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    if (selectedIdx === null || !question || submitting) return;
    setSubmitting(true);
    try {
      const res = await api.submitAnswer(session.id, question.id, selectedIdx);
      setAnswerState(res.is_correct ? "correct" : "incorrect");
      setCorrectIdx(res.correct_index);

      if (res.quiz_complete && res.final_level) {
        setFinalLevel(res.final_level);
        // Brief pause to let the user see the result before transitioning
        setTimeout(() => {
          onComplete({ ...session, status: "quiz_done", final_level: res.final_level });
        }, 2000);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit answer");
    } finally {
      setSubmitting(false);
    }
  };

  const handleNext = () => {
    if (loading) return;
    loadNextQuestion();
  };

  if (loading) {
    return (
      <div className={styles.centered}>
        <LoadingSpinner />
        <p className={styles.hint}>
          {questionNumber === 0
            ? "Generating your personalised quiz…"
            : "Loading next question…"}
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.centered}>
        <div className={styles.errorCard}>
          <p className={styles.errorText}>{error}</p>
          <button className={styles.btn} onClick={loadNextQuestion}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!question) return null;

  const isAnswered = answerState !== "unanswered";
  const isSkipped = answerState === "skipped";
  const isLastQuestion = questionNumber === 5;

  return (
    <div className={styles.container}>
      {/* Progress */}
      <div className={styles.progress}>
        <div className={styles.progressBar}>
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className={[
                styles.progressDot,
                i < questionNumber - (isAnswered ? 0 : 0)
                  ? styles.progressDotDone
                  : i === questionNumber - 1
                  ? styles.progressDotActive
                  : "",
              ].join(" ")}
            />
          ))}
        </div>
        <span className={styles.progressLabel}>
          Question {questionNumber} of 5
        </span>
      </div>

      {/* Difficulty badge */}
      <div
        className={styles.difficultyBadge}
        style={{ "--dot-color": DIFFICULTY_COLOR[question.difficulty] } as React.CSSProperties}
      >
        <span className={styles.difficultyDot} />
        {DIFFICULTY_LABELS[question.difficulty]}
      </div>

      {/* Question card */}
      <div className={styles.card}>
        <h2 className={styles.questionText}>{question.question}</h2>

        <div className={styles.options}>
          {question.options.map((opt, i) => {
            const optText = opt.replace(/^[A-Da-d][.)]\s*/, "");
            let optClass = styles.option;
            if (isAnswered) {
              if (i === correctIdx) optClass = [styles.option, styles.optionCorrect].join(" ");
              else if (!isSkipped && i === selectedIdx) optClass = [styles.option, styles.optionWrong].join(" ");
              else optClass = [styles.option, styles.optionDimmed].join(" ");
            } else if (i === selectedIdx) {
              optClass = [styles.option, styles.optionSelected].join(" ");
            }

            return (
              <button
                key={i}
                className={optClass}
                onClick={() => handleSelect(i)}
                disabled={isAnswered}
              >
                <span className={styles.optionLetter}>
                  {["A", "B", "C", "D"][i]}
                </span>
                <span className={styles.optionText}>{optText}</span>
              </button>
            );
          })}
        </div>

        {/* Feedback */}
        {isAnswered && (
          <div
            className={[
              styles.feedback,
              answerState === "correct"
                ? styles.feedbackCorrect
                : answerState === "skipped"
                ? styles.feedbackSkipped
                : styles.feedbackWrong,
            ].join(" ")}
          >
            {answerState === "correct"
              ? "✓ Correct!"
              : answerState === "skipped"
              ? "The correct answer is highlighted above"
              : "✗ Incorrect"}
          </div>
        )}

        {/* Actions */}
        <div className={styles.actions}>
          {!isAnswered && (
            <button
              className={styles.btnSecondary}
              onClick={handleIDontKnow}
              disabled={submitting}
            >
              I don't know
            </button>
          )}
          {!isAnswered ? (
            <button
              className={styles.btnPrimary}
              onClick={handleSubmit}
              disabled={selectedIdx === null || submitting}
            >
              {submitting ? "Submitting…" : "Submit answer"}
            </button>
          ) : isLastQuestion ? (
            finalLevel ? (
              <div className={styles.completing}>
                <LoadingSpinner size="sm" />
                <span>Loading your results…</span>
              </div>
            ) : (
              <div className={styles.completing}>
                <LoadingSpinner size="sm" />
                <span>Computing your level…</span>
              </div>
            )
          ) : (
            <button className={styles.btnPrimary} onClick={handleNext}>
              Next question →
            </button>
          )}
        </div>
      </div>

      {/* Topics sidebar hint */}
      <div className={styles.topicsHint}>
        <span className={styles.topicsLabel}>Topics in this quiz:</span>
        <div className={styles.topicsList}>
          {(session.selected_topics ?? session.payload.topics).slice(0, 5).map((t) => (
            <span key={t.name} className={styles.topicTag}>{t.name}</span>
          ))}
          {(session.selected_topics ?? session.payload.topics).length > 5 && (
            <span className={styles.topicTagMore}>
              +{(session.selected_topics ?? session.payload.topics).length - 5} more
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
