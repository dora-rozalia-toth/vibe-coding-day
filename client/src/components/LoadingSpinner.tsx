import styles from "./LoadingSpinner.module.css";

interface Props {
  size?: "sm" | "md";
}

export default function LoadingSpinner({ size = "md" }: Props) {
  return (
    <div
      className={[styles.spinner, size === "sm" ? styles.sm : styles.md].join(" ")}
      aria-label="Loading"
    />
  );
}
