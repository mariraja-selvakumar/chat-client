import type { TokenResponse } from "@/types/api";

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  userId: string;
  expiresIn: number;
  refreshExpiresIn: number;
  email?: string;
  displayName?: string;
}

const STORAGE_KEY = "chat_client_session";
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSession(): AuthSession | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (
      typeof parsed.accessToken === "string" &&
      typeof parsed.refreshToken === "string" &&
      typeof parsed.userId === "string"
    ) {
      return parsed as AuthSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSession(
  tokens: TokenResponse,
  meta?: { email?: string; displayName?: string },
): AuthSession {
  const existing = getSession();
  const sameUser = existing?.userId === tokens.userId;
  const session: AuthSession = {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    userId: tokens.userId,
    expiresIn: tokens.expiresIn,
    refreshExpiresIn: tokens.refreshExpiresIn,
    email: meta?.email ?? (sameUser ? existing?.email : undefined),
    displayName:
      meta?.displayName ?? (sameUser ? existing?.displayName : undefined),
  };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    notify();
  }
  return session;
}

export function updateSessionProfile(meta: {
  email?: string;
  displayName?: string;
}): void {
  const existing = getSession();
  if (!existing) return;
  const nextEmail = meta.email ?? existing.email;
  const nextName = meta.displayName ?? existing.displayName;
  if (nextEmail === existing.email && nextName === existing.displayName) {
    return;
  }
  const updated: AuthSession = {
    ...existing,
    email: nextEmail,
    displayName: nextName,
  };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    notify();
  }
}

export function clearSession(): void {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(STORAGE_KEY);
    notify();
  }
}
