# 02. Architecture & UI Specification — `chat-client`

Technical design and screen specification for building `chat-client` with **Next.js (App Router) + TypeScript**.

> **Scope:** Design specification only. No application code is implemented yet.

---

## 1. Tech Stack

- **Framework:** Next.js (App Router) + React + TypeScript (`strict: true`)
- **Styling:** Tailwind CSS (or CSS Modules) — minimal, clean layout
- **Backend Proxy:** Next.js `rewrites` in `next.config.ts` forwarding `/api/backend/:path*` → `${process.env.BACKEND_URL ?? 'http://localhost:3000'}/:path*`

---

## 2. Proposed Project Structure

```text
chat-client/
├── docs/
│   ├── 01-requirements.md
│   └── 02-architecture-and-ui-spec.md
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx                 # Redirects to /chats (if signed in) or /login
│   │   ├── login/page.tsx           # Login + Register tabs
│   │   └── chats/
│   │       ├── page.tsx             # Chat workspace (empty state)
│   │       └── [chatId]/page.tsx    # Active chat view
│   ├── components/
│   │   ├── auth/                    # LoginForm, RegisterForm
│   │   ├── chats/                   # ChatSidebar, NewChatModal, MembersDrawer
│   │   └── messages/                # MessageList, MessageComposer, LastSeenBar
│   ├── lib/
│   │   ├── api-client.ts            # Fetch wrapper + single-flight refresh queue
│   │   ├── auth-storage.ts          # Token & userId storage helpers
│   │   └── endpoints.ts             # Typed functions for all 13 endpoints
│   └── types/
│       └── api.ts                   # Request/response TypeScript interfaces
├── .env.local.example               # BACKEND_URL=http://localhost:3000
├── next.config.ts
└── package.json
```

---

## 3. API Client & Auth Flow (`src/lib/api-client.ts`)

1. **Base URL:** `/api/backend` (proxied by Next.js to `http://localhost:3000`).
2. **Headers:**
   - Attach `Authorization: Bearer <accessToken>` when `requiresAuth` is true.
   - Only set `Content-Type: application/json` and `body` when the endpoint accepts a JSON payload. **Never send a body** on `GET`, `DELETE`, `POST /chat/:chatId/message/:messageId/read`, or `POST /chat/:chatId/lastseen`.
3. **Single-Flight Refresh Queue:**
   - Maintain a module-level `refreshPromise: Promise<TokenResponse> | null`.
   - On `401` for an authenticated request:
     - If `refreshPromise` is `null`, start `POST /auth/refresh` with `{ refreshToken }`, store the new tokens, and clear `refreshPromise` in `finally`.
     - Await `refreshPromise`, then retry the original request once with the new `accessToken`.
     - If `POST /auth/refresh` fails (`401`), clear stored tokens and redirect to `/login`.

---

## 4. Screen Specifications

### 4.1 `/login` (Unauthenticated)
- **Login Tab:** `email`, `password` → `POST /auth/login` → save tokens → navigate to `/chats`.
- **Register Tab:** `email`, `password`, `displayName` → `POST /auth/register` → show created `id` with Copy button → switch to Login tab with `email` prefilled.

### 4.2 `/chats` and `/chats/[chatId]` (Authenticated Workspace)
- **Top Header:**
  - Signed-in `userId` + **Copy ID** button
  - **Refresh Session** button (`POST /auth/refresh`)
  - **Logout** button (`POST /auth/logout` → redirect `/login`)
- **Left Sidebar (`ChatSidebar`):**
  - **+ New Chat** button → opens `NewChatModal` (Direct / Self / Group) → `POST /chat/create`
  - **Refresh** button → `GET /user/:userId/chats`
  - Chat items showing title, type/member count badge, `lastMessage.preview` & timestamp, and `participantLastSeenAt` (for direct/self).
- **Main Pane (`/chats/[chatId]`):**
  - **Chat Header:** Chat title, **Update Last Seen** (`POST /chat/:chatId/lastseen`), **Members** drawer toggle, **Refresh Messages** (`GET /chat/:chatId/messages?limit=50`).
  - **Last Seen Bar:** Lists `lastSeen[]` (`displayName` or `userId` + `lastSeenAt`).
  - **Message List:**
    - **Load older messages** button when `nextCursor !== null` (`?limit=50&before=<nextCursor>`).
    - Messages rendered chronologically (reverse of API `items[]`).
    - Per-message `readBy` badge/tooltip + **Mark Read** button (`POST /chat/:chatId/message/:messageId/read`) hidden/disabled when `senderId === currentUserId` or already read by current user.
  - **Message Composer:** Textarea (1–4000 chars) + **Send** (`POST /chat/:chatId/message/send`).
- **Members Drawer (`MembersDrawer`):**
  - Fetches `GET /chat/:chatId/members`.
  - Lists members (`displayName`, `userId` + Copy ID, `role`, `joinedAt`).
  - **Group Admin Controls:** Add member input (`POST /chat/:chatId/members`) and **Remove** button per other member (`DELETE /chat/:chatId/members/:userId`).
  - **Leave Group:** Available to any group member for their own `userId` (`DELETE /chat/:chatId/members/:currentUserId`).

---

## 5. Manual Verification Checklist (After Implementation)

1. Register User A and User B; log in with both (e.g., normal + incognito window).
2. Create a self chat, a direct chat (A ↔ B), and a group chat.
3. Send messages, test `before` pagination, mark messages as read from User B, and verify `readBy`.
4. Trigger `POST /chat/:chatId/lastseen` and verify `lastSeen` in `GET /chat/:chatId/messages` and `participantLastSeenAt` in `GET /user/:userId/chats`.
5. Add User C to the group, verify history visibility, remove a member / leave as admin (verify admin promotion), and verify manual Refresh + Logout.
