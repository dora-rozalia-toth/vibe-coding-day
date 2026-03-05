import { useState } from "react";
import type { Session, TopicEntry } from "@vibe/shared";
import { api } from "../api/client";
import LoadingSpinner from "./LoadingSpinner";
import styles from "./TopicSelector.module.css";

interface Props {
  session: Session;
  onConfirm: (updatedSession: Session) => void;
}

const CONFIDENCE_LABEL: Record<TopicEntry["confidence"], string> = {
  high: "Core topic",
  medium: "Supporting topic",
  low: "Briefly mentioned",
};

const CONFIDENCE_ORDER: Record<TopicEntry["confidence"], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export default function TopicSelector({ session, onConfirm }: Props) {
  const topics = [...session.payload.topics].sort(
    (a, b) => CONFIDENCE_ORDER[a.confidence] - CONFIDENCE_ORDER[b.confidence]
  );

  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(topics.filter((t) => t.confidence !== "low").map((t) => t.name))
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const toggle = (name: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(name) ? next.delete(name) : next.add(name);
      return next;
    });
  };

  const handleStart = async () => {
    if (selected.size === 0 || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const { session: updated } = await api.selectTopics(session.id, Array.from(selected));
      onConfirm(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save selection");
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.intro}>
        <h1 className={styles.title}>What do you want to learn?</h1>
        <p className={styles.subtitle}>
          We detected these topics from your session in{" "}
          <strong>{session.payload.repo_name}</strong>. Pick the ones you want
          to be quizzed on — the quiz and learning material will focus on your
          selection.
        </p>
        {session.payload.summary && (
          <blockquote className={styles.summary}>{session.payload.summary}</blockquote>
        )}
      </div>

      <div className={styles.topicGrid}>
        {topics.map((topic) => {
          const isSelected = selected.has(topic.name);
          return (
            <button
              key={topic.name}
              className={[styles.topicCard, isSelected ? styles.topicCardSelected : ""].join(" ")}
              onClick={() => toggle(topic.name)}
              aria-pressed={isSelected}
            >
              <div className={styles.checkmark} aria-hidden>
                {isSelected ? "✓" : ""}
              </div>

              <div className={styles.topicCardBody}>
                <div className={styles.topicCardHeader}>
                  <span className={styles.topicName}>{topic.name}</span>
                  <span
                    className={[
                      styles.confidenceBadge,
                      styles[`confidence_${topic.confidence}`],
                    ].join(" ")}
                  >
                    {CONFIDENCE_LABEL[topic.confidence]}
                  </span>
                </div>

                {topic.evidence.length > 0 && (
                  <div className={styles.evidence}>
                    {topic.evidence.slice(0, 2).map((e) => (
                      <code key={e} className={styles.evidenceFile}>
                        {e.split("/").pop()}
                      </code>
                    ))}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className={styles.footer}>
        <span className={styles.selectionCount}>
          {selected.size} of {topics.length} topic{topics.length !== 1 ? "s" : ""} selected
        </span>

        {error && <p className={styles.errorText}>{error}</p>}

        <button
          className={styles.startBtn}
          onClick={handleStart}
          disabled={selected.size === 0 || submitting}
        >
          {submitting ? (
            <>
              <LoadingSpinner size="sm" />
              <span>Saving…</span>
            </>
          ) : (
            `Start quiz →`
          )}
        </button>
      </div>
    </div>
  );
}
