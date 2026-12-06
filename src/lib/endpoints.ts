import { apiRequest, refreshSessionSingleFlight } from "@/lib/api-client";
import { clearSession, getSession, saveSession } from "@/lib/auth-storage";
import type {
  ChatListResponse,
  ChatMember,
  ChatMembersResponse,
  ChatResponse,
  CreateChatRequest,
  LastSeenResponse,
  LoginRequest,
  MessageItem,
  MessagesListResponse,
  ReadReceiptResponse,
  RegisterRequest,
  RegisterResponse,
  TokenResponse,
} from "@/types/api";

// --- Auth (4 endpoints) ---

export async function registerUser(
  payload: RegisterRequest,
): Promise<RegisterResponse> {
  return apiRequest<RegisterResponse>("/auth/register", {
    method: "POST",
    body: payload,
    auth: false,
  });
}

export async function loginUser(payload: LoginRequest): Promise<TokenResponse> {
  const tokens = await apiRequest<TokenResponse>("/auth/login", {
    method: "POST",
    body: payload,
    auth: false,
  });
  saveSession(tokens, { email: payload.email });
  return tokens;
}

export async function refreshSession(): Promise<TokenResponse> {
  return refreshSessionSingleFlight();
}

export async function logoutUser(): Promise<void> {
  const session = getSession();
  try {
    if (session?.refreshToken) {
      await apiRequest<void>("/auth/logout", {
        method: "POST",
        body: { refreshToken: session.refreshToken },
        auth: false,
      });
    }
  } finally {
    clearSession();
  }
}

// --- Chats & User Chats (2 endpoints) ---

export async function listUserChats(userId: string): Promise<ChatListResponse> {
  return apiRequest<ChatListResponse>(`/user/${userId}/chats`);
}

export async function createChat(
  payload: CreateChatRequest,
): Promise<ChatResponse> {
  return apiRequest<ChatResponse>("/chat/create", {
    method: "POST",
    body: payload,
  });
}

// --- Group Members (3 endpoints) ---

export async function listChatMembers(
  chatId: string,
): Promise<ChatMembersResponse> {
  return apiRequest<ChatMembersResponse>(`/chat/${chatId}/members`);
}

export async function addChatMember(
  chatId: string,
  userId: string,
): Promise<ChatMember> {
  return apiRequest<ChatMember>(`/chat/${chatId}/members`, {
    method: "POST",
    body: { userId },
  });
}

export async function removeChatMember(
  chatId: string,
  userId: string,
): Promise<void> {
  return apiRequest<void>(`/chat/${chatId}/members/${userId}`, {
    method: "DELETE",
  });
}

// --- Messaging, Read Receipts & Last Seen (4 endpoints) ---

export async function listMessages(
  chatId: string,
  options: { limit?: number; before?: string } = {},
): Promise<MessagesListResponse> {
  const params = new URLSearchParams();
  params.set("limit", String(options.limit ?? 50));
  if (options.before) {
    params.set("before", options.before);
  }
  return apiRequest<MessagesListResponse>(
    `/chat/${chatId}/messages?${params.toString()}`,
  );
}

export async function sendMessage(
  chatId: string,
  content: string,
): Promise<MessageItem> {
  return apiRequest<MessageItem>(`/chat/${chatId}/message/send`, {
    method: "POST",
    body: { content },
  });
}

export async function markMessageRead(
  chatId: string,
  messageId: string,
): Promise<ReadReceiptResponse> {
  // Backend rejects any body property on this route.
  return apiRequest<ReadReceiptResponse>(
    `/chat/${chatId}/message/${messageId}/read`,
    { method: "POST" },
  );
}

export async function updateLastSeen(chatId: string): Promise<LastSeenResponse> {
  // Backend rejects any body property on this route.
  return apiRequest<LastSeenResponse>(`/chat/${chatId}/lastseen`, {
    method: "POST",
  });
}
