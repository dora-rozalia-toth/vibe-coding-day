import { useEffect, useRef, useState } from "react";
import type { Difficulty, Session } from "@vibe/shared";
import Markdown from "react-markdown";
import type { Components } from "react-markdown";
import { api } from "../api/client";
import LoadingSpinner from "./LoadingSpinner";
import styles from "./MaterialPanel.module.css";

function extractYouTubeId(url: string): string | null {
  const match = url.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/
  );
  return match ? match[1] : null;
}

const markdownComponents: Components = {
  a({ href, children }) {
    const videoId = href ? extractYouTubeId(href) : null;
    if (videoId) {
      return (
        <span className={styles.videoWrapper}>
          <iframe
            className={styles.videoIframe}
            src={`https://www.youtube.com/embed/${videoId}`}
            title={typeof children === "string" ? children : "YouTube video"}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
          />
          <a
            className={styles.videoCaption}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
          >
            {children}
          </a>
        </span>
      );
    }
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
};

interface Props {
  session: Session;
}

const LEVEL_LABELS: Record<Difficulty, string> = {
  beginner: "Beginner",
  advanced_beginner: "Advanced Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
  expert: "Expert",
};

const LEVEL_EMOJI: Record<Difficulty, string> = {
  beginner: "🌱",
  advanced_beginner: "📗",
  intermediate: "🔵",
  advanced: "🔥",
  expert: "⚡",
};

export default function MaterialPanel({ session }: Props) {
  const [material, setMaterial] = useState<string | null>(session.material ?? null);
  const [loading, setLoading] = useState(!session.material);
  const [error, setError] = useState("");
  const fetchGen = useRef(0);

  useEffect(() => {
    if (session.material) {
      setMaterial(session.material);
      setLoading(false);
      return;
    }

    // Stamp this fetch so any stale concurrent response (e.g. from React Strict
    // Mode double-invocation) is discarded instead of overwriting good material.
    const gen = ++fetchGen.current;
    setLoading(true);
    api
      .getMaterial(session.id)
      .then(({ material: m }) => {
        if (gen !== fetchGen.current) return; // superseded — discard
        setMaterial(m);
      })
      .catch((err: unknown) => {
        if (gen !== fetchGen.current) return;
        setError(err instanceof Error ? err.message : "Failed to load material");
      })
      .finally(() => {
        if (gen === fetchGen.current) setLoading(false);
      });
  }, [session.id, session.material]);

  const finalLevel = session.final_level;

  return (
    <div className={styles.container}>
      {/* Result header */}
      {finalLevel && (
        <div className={styles.resultCard}>
          <div className={styles.resultEmoji}>{LEVEL_EMOJI[finalLevel]}</div>
          <div>
            <p className={styles.resultLabel}>Your knowledge level</p>
            <h2 className={styles.resultLevel}>{LEVEL_LABELS[finalLevel]}</h2>
          </div>
          <div className={styles.topicCount}>
            <span className={styles.topicCountNum}>{(session.selected_topics ?? session.payload.topics).length}</span>
            <span className={styles.topicCountLabel}>topics covered</span>
          </div>
        </div>
      )}

      {/* Topics */}
      <div className={styles.topicsBar}>
        {(session.selected_topics ?? session.payload.topics).map((t) => (
          <span key={t.name} className={[styles.topicChip, styles[`chip_${t.confidence}`]].join(" ")}>
            {t.name}
          </span>
        ))}
      </div>

      {/* Material */}
      <div className={styles.materialCard}>
        <div className={styles.materialHeader}>
          <h3 className={styles.materialTitle}>Educational Material</h3>
          <span className={styles.materialBadge}>AI-generated</span>
        </div>

        {loading && (
          <div className={styles.loadingBlock}>
            <LoadingSpinner />
            <p className={styles.loadingText}>Generating educational material for your level…</p>
          </div>
        )}

        {error && (
          <div className={styles.errorBlock}>
            <p>{error}</p>
            <button
              className={styles.retryBtn}
              onClick={() => {
                const gen = ++fetchGen.current;
                setError("");
                setLoading(true);
                api
                  .getMaterial(session.id)
                  .then(({ material: m }) => {
                    if (gen !== fetchGen.current) return;
                    setMaterial(m);
                  })
                  .catch((err: unknown) => {
                    if (gen !== fetchGen.current) return;
                    setError(err instanceof Error ? err.message : "Failed");
                  })
                  .finally(() => {
                    if (gen === fetchGen.current) setLoading(false);
                  });
              }}
            >
              Retry
            </button>
          </div>
        )}

        {material && !loading && (
          <div className={styles.markdown}>
            <Markdown components={markdownComponents}>{material}</Markdown>
          </div>
        )}
      </div>
    </div>
  );
}
