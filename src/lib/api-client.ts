import { clearSession, getSession, saveSession } from "@/lib/auth-storage";
import type { ApiErrorPayload, TokenResponse } from "@/types/api";

const API_BASE = "/api/backend";

export class ApiError extends Error {
  readonly status: number;
  readonly details: string[];

  constructor(status: number, details: string[]) {
    super(details[0] ?? `Request failed with status ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

function normalizeErrorMessages(payload: unknown, fallbackStatus: number): string[] {
  if (payload && typeof payload === "object" && "message" in payload) {
    const message = (payload as ApiErrorPayload).message;
    if (Array.isArray(message)) {
      return message.map((item) => String(item));
    }
    if (typeof message === "string" && message.trim().length > 0) {
      return [message];
    }
  }
  return [`Request failed with status ${fallbackStatus}`];
}

async function parseError(response: Response): Promise<ApiError> {
  try {
    const payload: unknown = await response.json();
    return new ApiError(
      response.status,
      normalizeErrorMessages(payload, response.status),
    );
  } catch {
    return new ApiError(response.status, [
      response.statusText || `Request failed with status ${response.status}`,
    ]);
  }
}

// Single-flight refresh lock so concurrent 401s never reuse a rotated refresh token.
let refreshPromise: Promise<TokenResponse> | null = null;

export async function refreshSessionSingleFlight(): Promise<TokenResponse> {
  if (refreshPromise) {
    return refreshPromise;
  }

  const current = getSession();
  if (!current?.refreshToken) {
    clearSession();
    throw new ApiError(401, ["Session expired. Please sign in again."]);
  }

  refreshPromise = (async () => {
    const response = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: current.refreshToken }),
    });

    if (!response.ok) {
      clearSession();
      throw await parseError(response);
    }

    const tokens = (await response.json()) as TokenResponse;
    saveSession(tokens);
    return tokens;
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

export interface RequestOptions {
  method?: "GET" | "POST" | "DELETE";
  body?: unknown;
  auth?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = "GET", body, auth = true } = options;

  const execute = async (accessToken?: string): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (auth && accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    return fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  };

  const session = auth ? getSession() : null;
  if (auth && !session?.accessToken) {
    throw new ApiError(401, ["Not authenticated."]);
  }

  let response = await execute(session?.accessToken);

  if (response.status === 401 && auth) {
    const refreshed = await refreshSessionSingleFlight();
    response = await execute(refreshed.accessToken);
  }

  if (!response.ok) {
    throw await parseError(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
