import styles from "./HomePage.module.css";

export default function HomePage() {
  return (
    <div className={styles.container}>
      <div className={styles.hero}>
        <div className={styles.badge}>AI-powered learning</div>
        <h1 className={styles.title}>Vibe Learning</h1>
        <p className={styles.subtitle}>
          Understand what you just built. A Cursor skill detects the topics in
          your code changes and opens a personalized learning session — an
          adaptive quiz followed by educational material tuned to your level.
        </p>
        <div className={styles.steps}>
          <div className={styles.step}>
            <span className={styles.stepNum}>1</span>
            <div>
              <strong>Run the Cursor skill</strong>
              <p>In the other repo, run the topic-detection skill. It analyzes your branch diff.</p>
            </div>
          </div>
          <div className={styles.step}>
            <span className={styles.stepNum}>2</span>
            <div>
              <strong>Take the adaptive quiz</strong>
              <p>5 questions, beginner to expert. Each question adapts to your previous answer.</p>
            </div>
          </div>
          <div className={styles.step}>
            <span className={styles.stepNum}>3</span>
            <div>
              <strong>Get your material</strong>
              <p>Educational content generated at your exact knowledge level.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
