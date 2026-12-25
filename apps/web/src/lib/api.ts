/**
 * API client for the Adaptive Learning Platform.
 * Uses HttpOnly cookies for auth — no localStorage token storage.
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || "";

function getAuthHeaders(): HeadersInit {
  // Try Bearer token first (stored after login — works even when Vite proxy
  // doesn't forward Set-Cookie reliably in dev mode).
  const token = sessionStorage.getItem("al_access_token_web");
  if (token) return { Authorization: `Bearer ${token}` };
  return {};
}

export interface ApiError {
  message: string;
  status: number;
  details?: unknown;
}

export class AppError extends Error {
  public readonly status: number;
  public readonly details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.details = details;
  }
}

type RequestOptions = RequestInit;

async function parseErrorResponse(response: Response): Promise<ApiError> {
  let message = "An error occurred";
  let details: unknown;

  try {
    const data = await response.json();
    message = data.message || data.error || message;
    details = data.details || data.issues;
  } catch {
    // Response is not JSON
    message = response.statusText || message;
  }

  return {
    message,
    status: response.status,
    details,
  };
}

export async function apiFetch<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...getAuthHeaders(),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
    credentials: "include", // Always send cookies — auth is HttpOnly cookie only
  });

  if (!response.ok) {
    const error = await parseErrorResponse(response);
    throw new AppError(error.message, error.status, error.details);
  }

  return response.json();
}

// Convenience methods
export const api = {
  get: <T>(endpoint: string, options?: RequestOptions) =>
    apiFetch<T>(endpoint, { ...options, method: "GET" }),

  post: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    apiFetch<T>(endpoint, {
      ...options,
      method: "POST",
      body: body ? JSON.stringify(body) : undefined,
    }),

  put: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    apiFetch<T>(endpoint, {
      ...options,
      method: "PUT",
      body: body ? JSON.stringify(body) : undefined,
    }),

  delete: <T>(endpoint: string, options?: RequestOptions) =>
    apiFetch<T>(endpoint, { ...options, method: "DELETE" }),

  patch: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    apiFetch<T>(endpoint, {
      ...options,
      method: "PATCH",
      body: body ? JSON.stringify(body) : undefined,
    }),
};
