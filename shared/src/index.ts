// Topic detection payload sent from the skill in another repo to the MCP
export interface TopicEntry {
  name: string;
  confidence: "low" | "medium" | "high";
  evidence: string[];
}

export interface SkillPayload {
  version: "1";
  repo_name: string;
  repo_path_or_url: string;
  topics: TopicEntry[];
  summary: string;
  scope: "branch_diff";
}

// Difficulty levels for quiz questions
export type Difficulty =
  | "beginner"
  | "advanced_beginner"
  | "intermediate"
  | "advanced"
  | "expert";

export const DIFFICULTY_ORDER: Difficulty[] = [
  "beginner",
  "advanced_beginner",
  "intermediate",
  "advanced",
  "expert",
];

// A single quiz question (multiple-choice)
export interface QuizQuestion {
  id: string;
  session_id: string;
  difficulty: Difficulty;
  question: string;
  options: string[]; // 4 options
  correct_index: number; // 0-3
}

// Answer submitted by the user for a single question
export interface QuizAnswer {
  question_id: string;
  selected_index: number;
  is_correct: boolean;
  difficulty: Difficulty;
}

// Session state
export type SessionStatus = "created" | "topic_selected" | "quiz_in_progress" | "quiz_done" | "material_ready";

export interface Session {
  id: string;
  payload: SkillPayload;
  status: SessionStatus;
  selected_topics?: TopicEntry[]; // subset chosen by the user at the topic-selection step
  created_at: string;
  final_level?: Difficulty;
  material?: string; // markdown
}

// API response shapes
export interface StartSessionResponse {
  session_id: string;
  web_app_url: string;
}

export interface SessionResponse {
  session: Session;
}

export interface NextQuestionResponse {
  question: Omit<QuizQuestion, "correct_index">;
  question_number: number; // 1-5
  total: number;
}

export interface SubmitAnswerResponse {
  is_correct: boolean;
  correct_index: number;
  quiz_complete: boolean;
  final_level?: Difficulty;
}

export interface MaterialResponse {
  material: string;
}

export interface SelectTopicsResponse {
  session: Session;
}
