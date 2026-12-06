# 01. Requirements — `chat-client`

Next.js frontend application for the [`chat-services`](file:///C:/Files/projects/nodejs/chat-services) backend API (`http://localhost:3000`).

> **Scope:** Requirements documentation only. No application code is implemented yet.

---

## 1. Objective

Build a clean, responsive Next.js web UI that exercises **all 13 endpoints** of `chat-services` so users can register, sign in, manage direct/self/group chats, send and paginate messages, mark messages as read, and update/view last-seen timestamps.

---

## 2. Backend Integration Constraints

1. **Same-Origin Proxy (No Backend CORS):** `chat-services` does not enable CORS. Next.js must proxy API requests (e.g., `/api/proxy/*` or direct route rewrites in `next.config`) to `BACKEND_URL` (default `http://localhost:3000`).
2. **Bearer Authentication:** All endpoints except `/auth/register`, `/auth/login`, `/auth/refresh`, and `/auth/logout` require `Authorization: Bearer <accessToken>`.
3. **Single-Flight Refresh Token Rotation:** `POST /auth/refresh` rotates the refresh token and revokes the entire session if an already-used refresh token is sent again. Concurrent `401` responses must share a single in-flight refresh request and never retry `POST /auth/refresh` blindly.
4. **Strict Request Validation:**
   - Unknown properties are rejected with `400`.
   - `POST /chat/:chatId/message/:messageId/read` and `POST /chat/:chatId/lastseen` must send **no body** (not even `{}`).
   - `POST /chat/create` rejects fields belonging to the other chat type (`participantId` vs `name` + `participantIds`).
5. **No User Search API (`D-026`):** There is no endpoint to look up users by email or display name. The UI must display the signed-in user's `userId` with a one-click Copy button and allow copying `userId` values from chat member lists.
6. **No WebSockets:** Updates are driven by user actions (send, select chat, manual refresh) or optional lightweight polling.
7. **No Auto-Retry on Message Send (`D-033`):** Retrying `POST /chat/:chatId/message/send` after a timeout or `503` may create duplicate messages. Surface the error and let the user decide.

---

## 3. Functional Requirements (All 13 Endpoints)

### 3.1 Authentication (4 endpoints)

| ID | Requirement | Endpoint | Notes |
| --- | --- | --- | --- |
| FR-01 | Register a new user (`email`, `password` 8–128 chars, `displayName` 1–100 chars) | `POST /auth/register` | `201 Created`; show created `id` (copyable); handle `400`, `409`, `429` (5 req/min) |
| FR-02 | Sign in (`email`, `password`) | `POST /auth/login` | `200 OK`; store `accessToken`, `refreshToken`, `userId`, `expiresIn`, `refreshExpiresIn`; handle `401`, `429` (5 req/min) |
| FR-03 | Refresh access & refresh tokens | `POST /auth/refresh` | `200 OK`; automatic single-flight on `401` + manual "Refresh Session" button; handle `401` (logout), `429` (20 req/min) |
| FR-04 | Sign out and revoke session | `POST /auth/logout` | `204 No Content`; send `{ refreshToken }`, clear local session state |

### 3.2 Chats (2 endpoints)

| ID | Requirement | Endpoint | Notes |
| --- | --- | --- | --- |
| FR-05 | List current user's chats | `GET /user/:userId/chats` | `200 OK`; `userId` must match signed-in user; show `participant.displayName` (direct/self) or `name` (group), `lastMessage`, `memberCount`, `participantLastSeenAt` |
| FR-06 | Create direct, self, or group chat | `POST /chat/create` | `201 Created` (new) or `200 OK` (existing direct/self). Direct/Self: `{ type: "direct", participantId }`; Group: `{ type: "group", name, participantIds }` (1–99 unique UUIDs excluding caller) |

### 3.3 Group Members (3 endpoints)

| ID | Requirement | Endpoint | Notes |
| --- | --- | --- | --- |
| FR-07 | List chat members | `GET /chat/:chatId/members` | `200 OK`; works for all chat types; show `userId`, `displayName`, `role`, `joinedAt` |
| FR-08 | Add member to group (admin only) | `POST /chat/:chatId/members` | `201 Created`; body `{ userId }`; handle `403` (not admin), `404` (user not found), `409` (already member / 100-member limit) |
| FR-09 | Remove member (admin) or leave group (self) | `DELETE /chat/:chatId/members/:userId` | `204 No Content`; if caller leaves, clear active chat and refresh chat list |

### 3.4 Messaging, Read Receipts & Last Seen (4 endpoints)

| ID | Requirement | Endpoint | Notes |
| --- | --- | --- | --- |
| FR-10 | List messages with cursor pagination | `GET /chat/:chatId/messages?limit=50&before=<id>` | `200 OK`; `limit` 1–100 (default 50); display oldest-to-newest in UI; show "Load older" when `nextCursor` is non-null; render `lastSeen[]` |
| FR-11 | Send a message | `POST /chat/:chatId/message/send` | `201 Created`; body `{ content }` (1–4000 chars, non-whitespace); append message and update chat preview |
| FR-12 | Mark a message as read | `POST /chat/:chatId/message/:messageId/read` | `200 OK`; **no body**; disabled for messages sent by the caller (`400`) or already marked by caller |
| FR-13 | Update caller's last-seen timestamp | `POST /chat/:chatId/lastseen` | `200 OK`; **no body**; trigger on chat open (optional) and via explicit "Update Last Seen" button |

---

## 4. Error Handling Requirements

- Parse NestJS error responses (`{ statusCode, message, error }`) where `message` may be a `string` or `string[]`.
- Display clear inline/toast feedback for:
  - `400` validation errors
  - `401` expired/invalid session (attempt single-flight refresh; if refresh fails, clear session and redirect to `/login`)
  - `403` forbidden (e.g., non-admin group action)
  - `404` not found (chat/user/message)
  - `409` conflict (duplicate email, already a member, group full)
  - `429` rate limit (`Too many requests`)
  - `503` service unavailable (`Service temporarily unavailable`, e.g., PostgreSQL or Firestore timeout)
