"use client";

import { useSyncExternalStore } from "react";

import {
  type AuthSession,
  getSession,
  subscribeSession,
} from "@/lib/auth-storage";

let cachedRaw: string | null = null;
let cachedSession: AuthSession | null = null;

function getClientSnapshot(): AuthSession | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem("chat_client_session");
  if (raw === cachedRaw) {
    return cachedSession;
  }
  cachedRaw = raw;
  cachedSession = getSession();
  return cachedSession;
}

function getServerSnapshot(): AuthSession | null {
  return null;
}

export function useSession(): AuthSession | null {
  return useSyncExternalStore(
    subscribeSession,
    getClientSnapshot,
    getServerSnapshot,
  );
}
