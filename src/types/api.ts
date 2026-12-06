export type ChatType = "direct" | "group";
export type MemberRole = "admin" | "member";

export interface RegisterRequest {
  email: string;
  password: string;
  displayName: string;
}

export interface RegisterResponse {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface TokenResponse {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  refreshToken: string;
  refreshExpiresIn: number;
  userId: string;
}

export interface ParticipantSummary {
  id: string;
  displayName: string;
}

export interface LastMessageSummary {
  id: string;
  senderId: string;
  preview: string;
  createdAt: string;
}

export interface ChatResponse {
  id: string;
  type: ChatType;
  name: string | null;
  participant: ParticipantSummary | null;
  memberCount: number;
  createdAt: string;
}

export interface ChatListItem extends ChatResponse {
  lastMessage: LastMessageSummary | null;
  participantLastSeenAt: string | null;
}

export interface ChatListResponse {
  items: ChatListItem[];
}

export type CreateChatRequest =
  | { type: "direct"; participantId: string }
  | { type: "group"; name: string; participantIds: string[] };

export interface ChatMember {
  userId: string;
  displayName: string;
  role: MemberRole;
  joinedAt: string;
}

export interface ChatMembersResponse {
  items: ChatMember[];
}

export interface MessageItem {
  id: string;
  chatId: string;
  senderId: string;
  content: string;
  createdAt: string;
  readBy: Record<string, string>;
}

export interface LastSeenEntry {
  userId: string;
  lastSeenAt: string;
}

export interface MessagesListResponse {
  items: MessageItem[];
  nextCursor: string | null;
  lastSeen: LastSeenEntry[];
}

export interface ReadReceiptResponse {
  messageId: string;
  userId: string;
  readAt: string;
}

export interface LastSeenResponse {
  chatId: string;
  userId: string;
  lastSeenAt: string;
}

export interface ApiErrorPayload {
  statusCode: number;
  message: string | string[];
  error?: string;
}
