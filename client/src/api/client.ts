import type {
  SessionResponse,
  NextQuestionResponse,
  SubmitAnswerResponse,
  MaterialResponse,
  SelectTopicsResponse,
} from "@vibe/shared";

const BASE = "/api";

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(BASE + url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error((err as { error?: string }).error ?? res.statusText);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getSession: (id: string) =>
    request<SessionResponse>(`/sessions/${id}`),

  getNextQuestion: (sessionId: string) =>
    request<NextQuestionResponse>(`/sessions/${sessionId}/quiz/next`),

  submitAnswer: (sessionId: string, questionId: string, selectedIndex: number) =>
    request<SubmitAnswerResponse>(`/sessions/${sessionId}/quiz/answer`, {
      method: "POST",
      body: JSON.stringify({ question_id: questionId, selected_index: selectedIndex }),
    }),

  selectTopics: (sessionId: string, selectedTopicNames: string[]) =>
    request<SelectTopicsResponse>(`/sessions/${sessionId}/topics`, {
      method: "POST",
      body: JSON.stringify({ selected_topic_names: selectedTopicNames }),
    }),

  getMaterial: (sessionId: string) =>
    request<MaterialResponse>(`/sessions/${sessionId}/material`),
};
