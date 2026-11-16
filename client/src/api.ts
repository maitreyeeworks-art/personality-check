import type { AssessmentResult, Question } from "./types";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(`/api${path}`, {
    ...init,
    headers,
    credentials: "include"
  });
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new ApiError(
      response.ok ? "The server returned an unreadable response." : text || "The request failed.",
      response.status
    );
  }
  if (!response.ok) {
    const message = typeof payload === "object" && payload !== null && "error" in payload
      ? String(payload.error)
      : "The request failed.";
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

export const getQuestions = () => apiRequest<Question[]>("/questions");
export const submitAssessment = (body: { name: string; answers: Record<string, string | number> }) =>
  apiRequest<AssessmentResult>("/submit", { method: "POST", body: JSON.stringify(body) });
export const requestDeletion = (id: string) =>
  apiRequest<{ message: string }>(`/respondents/${encodeURIComponent(id)}/deletion-request`, { method: "POST" });
export const adminLogin = (email: string, password: string) =>
  apiRequest<{ email: string }>("/admin/login", {
    method: "POST", body: JSON.stringify({ email, password })
  });
export const adminLogout = () => apiRequest<void>("/admin/logout", { method: "POST" });
export const adminSession = () => apiRequest<{ email: string }>("/admin/session");
export const adminResults = (search = "", sort = "created_at", order = "desc") => {
  const query = new URLSearchParams({ sort, order });
  if (search.trim()) query.set("search", search.trim());
  return apiRequest<AssessmentResult[]>(`/admin/results?${query}`);
};
export const adminResult = (id: string) =>
  apiRequest<AssessmentResult>(`/admin/results/${encodeURIComponent(id)}`);
export const deleteResult = (id: string) =>
  apiRequest<void>(`/admin/results/${encodeURIComponent(id)}`, { method: "DELETE" });
export const changePassword = (currentPassword: string, newPassword: string) =>
  apiRequest<{ message: string }>("/admin/password", {
    method: "POST", body: JSON.stringify({ currentPassword, newPassword })
  });
