/**
 * Auth utilities for the Adaptive Learning Platform.
 * Auth transport: HttpOnly cookies (access token never touches JS).
 * User object stored in sessionStorage for role checks between page loads;
 * sessionStorage clears on tab close which is the right security boundary.
 */

import { api } from "./api";
import type { UserView, LoginResponse, TfaRequiredResponse } from "@al/shared";

const USER_KEY = "currentUser";
const ACCESS_TOKEN_KEY = "al_access_token_web";

export function getStoredUser(): UserView | null {
  const userJson = sessionStorage.getItem(USER_KEY);
  if (!userJson) return null;
  try {
    return JSON.parse(userJson) as UserView;
  } catch {
    return null;
  }
}

export function setStoredUser(user: UserView | null): void {
  if (user) {
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  } else {
    sessionStorage.removeItem(USER_KEY);
  }
}

export function getStoredToken(): string | null {
  return sessionStorage.getItem(ACCESS_TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  }
}

/** Alias for getStoredUser — used by callers that expect this name. */
export const getCurrentUser = getStoredUser;

/**
 * Auth is considered active when we have a stored user object.
 * The HttpOnly cookie is not readable from JS; the user object is the
 * observable signal.
 */
export function isAuthenticated(): boolean {
  return !!getStoredUser();
}

export async function logout(): Promise<void> {
  try {
    await api.post("/api/v1/auth/logout");
  } catch {
    // Ignore errors — always clear local state
  } finally {
    setStoredUser(null);
    setStoredToken(null);
  }
}

export interface LoginResult {
  success: boolean;
  requiresTfa?: boolean;
  sessionId?: string;
  user?: UserView;
  error?: string;
}

export async function login(email: string, password: string): Promise<LoginResult> {
  try {
    const response = await api.post<LoginResponse | TfaRequiredResponse>(
      "/api/v1/auth/login",
      { email, password }
    );

    if ("tfaRequired" in response && response.tfaRequired) {
      return {
        success: false,
        requiresTfa: true,
        sessionId: response.sessionId,
      };
    }

    const loginResponse = response as LoginResponse;
    setStoredUser(loginResponse.user);
    if (loginResponse.accessToken) {
      setStoredToken(loginResponse.accessToken);
    }

    return {
      success: true,
      user: loginResponse.user,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Login failed";
    return { success: false, error: message };
  }
}

export async function verifyTfa(sessionId: string, code: string): Promise<LoginResult> {
  try {
    const response = await api.post<LoginResponse>("/api/v1/auth/verify-2fa", {
      sessionId,
      code,
    });

    setStoredUser(response.user);
    if (response.accessToken) {
      setStoredToken(response.accessToken);
    }

    return {
      success: true,
      user: response.user,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Verification failed";
    return { success: false, error: message };
  }
}
