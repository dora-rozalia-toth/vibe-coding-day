import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { Session } from "@vibe/shared";
import { api } from "../api/client";
import QuizPanel from "../components/QuizPanel";
import MaterialPanel from "../components/MaterialPanel";
import TopicSelector from "../components/TopicSelector";
import LoadingSpinner from "../components/LoadingSpinner";
import styles from "./SessionPage.module.css";

type PageState = "loading" | "error" | "topic_selection" | "quiz" | "material";

function resolvePageState(s: Session): PageState {
  if (s.status === "material_ready" || s.status === "quiz_done") return "material";
  if (s.status === "created") return "topic_selection";
  return "quiz";
}

export default function SessionPage() {
  const { id } = useParams<{ id: string }>();
  const [session, setSession] = useState<Session | null>(null);
  const [pageState, setPageState] = useState<PageState>("loading");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!id) return;
    api
      .getSession(id)
      .then(({ session: s }) => {
        setSession(s);
        setPageState(resolvePageState(s));
      })
      .catch((err: unknown) => {
        setErrorMsg(err instanceof Error ? err.message : "Failed to load session");
        setPageState("error");
      });
  }, [id]);

  const handleTopicsConfirmed = (updatedSession: Session) => {
    setSession(updatedSession);
    setPageState("quiz");
  };

  const handleQuizComplete = (updatedSession: Session) => {
    setSession(updatedSession);
    setPageState("material");
  };

  if (pageState === "loading") {
    return (
      <div className={styles.centered}>
        <LoadingSpinner />
        <p className={styles.loadingText}>Loading session…</p>
      </div>
    );
  }

  if (pageState === "error") {
    return (
      <div className={styles.centered}>
        <div className={styles.errorCard}>
          <h2 className={styles.errorTitle}>Session not found</h2>
          <p className={styles.errorMsg}>{errorMsg}</p>
        </div>
      </div>
    );
  }

  if (!session) return null;

  return (
    <div className={styles.layout}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <span className={styles.logo}>Vibe Learning</span>
          <div className={styles.repoInfo}>
            <span className={styles.repoName}>{session.payload.repo_name}</span>
            <span className={styles.badge}>branch diff</span>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        {pageState === "topic_selection" && (
          <TopicSelector session={session} onConfirm={handleTopicsConfirmed} />
        )}
        {pageState === "quiz" && (
          <QuizPanel session={session} onComplete={handleQuizComplete} />
        )}
        {pageState === "material" && (
          <MaterialPanel session={session} />
        )}
      </main>
    </div>
  );
}
