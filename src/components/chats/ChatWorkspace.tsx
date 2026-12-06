"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useState } from "react";

import { MembersDrawer } from "@/components/chats/MembersDrawer";
import { NewChatModal } from "@/components/chats/NewChatModal";
import { ApiError } from "@/lib/api-client";
import { clearSession, updateSessionProfile } from "@/lib/auth-storage";
import {
  listChatMembers,
  listMessages,
  listUserChats,
  logoutUser,
  markMessageRead,
  refreshSession,
  sendMessage,
  updateLastSeen,
} from "@/lib/endpoints";
import { formatError, formatTimestamp, shortId } from "@/lib/format";
import { useSession } from "@/lib/use-session";
import type {
  ChatListItem,
  ChatMember,
  ChatResponse,
  LastSeenEntry,
  MessageItem,
} from "@/types/api";

interface ChatWorkspaceProps {
  activeChatId?: string;
}

export function ChatWorkspace({ activeChatId }: ChatWorkspaceProps) {
  const router = useRouter();
  const session = useSession();

  const [chats, setChats] = useState<ChatListItem[]>([]);
  const [chatsLoading, setChatsLoading] = useState(false);

  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [lastSeen, setLastSeen] = useState<LastSeenEntry[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [members, setMembers] = useState<ChatMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [composerText, setComposerText] = useState("");
  const [sending, setSending] = useState(false);

  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerInfo, setBannerInfo] = useState<string | null>(null);
  const [copiedUserId, setCopiedUserId] = useState(false);

  const handleAuthOrError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        clearSession();
        router.replace("/login");
        return;
      }
      setBannerError(formatError(err));
    },
    [router],
  );

  const loadChats = useCallback(async () => {
    if (!session) return;
    setChatsLoading(true);
    try {
      const res = await listUserChats(session.userId);
      setChats(res.items);
    } catch (err) {
      handleAuthOrError(err);
    } finally {
      setChatsLoading(false);
    }
  }, [session, handleAuthOrError]);

  const loadActiveChatData = useCallback(
    async (chatId: string) => {
      setMessagesLoading(true);
      setMembersLoading(true);
      setBannerError(null);
      try {
        const [msgRes, memRes] = await Promise.all([
          listMessages(chatId, { limit: 50 }),
          listChatMembers(chatId),
        ]);
        setMessages([...msgRes.items].reverse());
        setNextCursor(msgRes.nextCursor);
        setLastSeen(msgRes.lastSeen);
        setMembers(memRes.items);
      } catch (err) {
        handleAuthOrError(err);
      } finally {
        setMessagesLoading(false);
        setMembersLoading(false);
      }
    },
    [handleAuthOrError],
  );

  useEffect(() => {
    if (session === null) {
      router.replace("/login");
    }
  }, [session, router]);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await listUserChats(session.userId);
        if (!cancelled) {
          setChats(res.items);
          if (!session.displayName && res.items.length > 0) {
            const selfChat = res.items.find(
              (c) => c.type === "direct" && c.memberCount === 1,
            );
            if (selfChat?.participant?.displayName) {
              updateSessionProfile({
                displayName: selfChat.participant.displayName,
              });
            } else {
              const firstMembers = await listChatMembers(res.items[0].id);
              const me = firstMembers.items.find(
                (m) => m.userId === session.userId,
              );
              if (!cancelled && me?.displayName) {
                updateSessionProfile({ displayName: me.displayName });
              }
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          handleAuthOrError(err);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, handleAuthOrError]);

  useEffect(() => {
    if (!session || !activeChatId) return;
    let cancelled = false;
    void (async () => {
      try {
        const [msgRes, memRes] = await Promise.all([
          listMessages(activeChatId, { limit: 50 }),
          listChatMembers(activeChatId),
        ]);
        if (!cancelled) {
          setMessages([...msgRes.items].reverse());
          setNextCursor(msgRes.nextCursor);
          setLastSeen(msgRes.lastSeen);
          setMembers(memRes.items);
          const me = memRes.items.find((m) => m.userId === session.userId);
          if (me?.displayName) {
            updateSessionProfile({ displayName: me.displayName });
          }
        }
      } catch (err) {
        if (!cancelled) {
          handleAuthOrError(err);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, activeChatId, handleAuthOrError]);

  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        <p className="text-sm">Checking session…</p>
      </main>
    );
  }

  const activeChat = chats.find((c) => c.id === activeChatId);
  const memberNameById = new Map(members.map((m) => [m.userId, m.displayName]));

  function resolveUserLabel(userId: string): string {
    return memberNameById.get(userId) ?? shortId(userId);
  }

  function getChatTitle(chat: ChatListItem): string {
    if (chat.type === "group") return chat.name ?? "Unnamed Group";
    if (chat.memberCount === 1) {
      return `${chat.participant?.displayName ?? "You"} (Self)`;
    }
    return chat.participant?.displayName ?? "Direct Chat";
  }

  async function handleLoadOlder() {
    if (!activeChatId || !nextCursor) return;
    setLoadingOlder(true);
    setBannerError(null);
    try {
      const res = await listMessages(activeChatId, {
        limit: 50,
        before: nextCursor,
      });
      setMessages((prev) => [...[...res.items].reverse(), ...prev]);
      setNextCursor(res.nextCursor);
      setLastSeen(res.lastSeen);
    } catch (err) {
      handleAuthOrError(err);
    } finally {
      setLoadingOlder(false);
    }
  }

  async function handleSend(event: FormEvent) {
    event.preventDefault();
    if (!activeChatId) return;
    const content = composerText;
    if (!content.trim()) return;

    setSending(true);
    setBannerError(null);
    try {
      const created = await sendMessage(activeChatId, content);
      setComposerText("");
      setMessages((prev) => [...prev, created]);
      void loadChats();
    } catch (err) {
      handleAuthOrError(err);
    } finally {
      setSending(false);
    }
  }

  async function handleMarkRead(messageId: string) {
    if (!activeChatId) return;
    setBannerError(null);
    try {
      const receipt = await markMessageRead(activeChatId, messageId);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                readBy: { ...m.readBy, [receipt.userId]: receipt.readAt },
              }
            : m,
        ),
      );
    } catch (err) {
      handleAuthOrError(err);
    }
  }

  async function handleUpdateLastSeen() {
    if (!activeChatId) return;
    setBannerError(null);
    try {
      const res = await updateLastSeen(activeChatId);
      setLastSeen((prev) => {
        const without = prev.filter((item) => item.userId !== res.userId);
        return [...without, { userId: res.userId, lastSeenAt: res.lastSeenAt }];
      });
      setBannerInfo(`Last seen updated at ${formatTimestamp(res.lastSeenAt)}`);
      setTimeout(() => setBannerInfo(null), 3000);
    } catch (err) {
      handleAuthOrError(err);
    }
  }

  async function handleManualRefreshToken() {
    setBannerError(null);
    try {
      await refreshSession();
      setBannerInfo("Session refreshed (new access & refresh tokens issued).");
      setTimeout(() => setBannerInfo(null), 3000);
    } catch (err) {
      handleAuthOrError(err);
    }
  }

  async function handleLogout() {
    await logoutUser();
    router.replace("/login");
  }

  async function handleCopyMyId() {
    if (!session) return;
    await navigator.clipboard.writeText(session.userId);
    setCopiedUserId(true);
    setTimeout(() => setCopiedUserId(false), 1500);
  }

  async function handleChatCreated(chat: ChatResponse) {
    await loadChats();
    router.push(`/chats/${chat.id}`);
  }

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <Link href="/chats" className="text-sm font-semibold tracking-tight">
            chat-client
          </Link>
          <div className="flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span className="font-medium text-slate-100">
              {session.displayName ?? session.email ?? shortId(session.userId)}
            </span>
          </div>
          <div className="hidden items-center gap-1.5 rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-xs sm:flex">
            <span className="text-slate-400">My ID:</span>
            <code className="font-mono text-indigo-300">
              {shortId(session.userId)}
            </code>
            <button
              type="button"
              onClick={handleCopyMyId}
              className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
            >
              {copiedUserId ? "Copied" : "Copy"}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleManualRefreshToken}
            className="rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
          >
            Refresh Session
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-md border border-rose-800/70 bg-rose-950/40 px-2.5 py-1 text-xs text-rose-200 hover:bg-rose-900/50"
          >
            Logout
          </button>
        </div>
      </header>

      {/* Banners */}
      {bannerError && (
        <div className="flex items-center justify-between border-b border-rose-800/70 bg-rose-950/60 px-4 py-2 text-xs text-rose-200">
          <span>{bannerError}</span>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            className="ml-4 text-rose-300 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}
      {bannerInfo && (
        <div className="border-b border-emerald-800/70 bg-emerald-950/60 px-4 py-2 text-xs text-emerald-200">
          {bannerInfo}
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-h-0 flex-1">
        {/* Left Sidebar: Chat List */}
        <aside className="flex w-72 shrink-0 flex-col border-r border-slate-800 bg-slate-900/60">
          <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Chats ({chats.length})
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => void loadChats()}
                disabled={chatsLoading}
                className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800 disabled:opacity-50"
              >
                Refresh
              </button>
              <button
                type="button"
                onClick={() => setNewChatOpen(true)}
                className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
              >
                + New
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {chatsLoading && chats.length === 0 ? (
              <p className="p-2 text-xs text-slate-400">Loading chats…</p>
            ) : chats.length === 0 ? (
              <p className="p-2 text-xs text-slate-400">
                No chats yet. Click <strong>+ New</strong> to start one.
              </p>
            ) : (
              <ul className="space-y-1">
                {chats.map((chat) => {
                  const isActive = chat.id === activeChatId;
                  return (
                    <li key={chat.id}>
                      <Link
                        href={`/chats/${chat.id}`}
                        className={`block rounded-lg border px-3 py-2 transition ${
                          isActive
                            ? "border-indigo-500/70 bg-indigo-950/50"
                            : "border-transparent hover:border-slate-800 hover:bg-slate-900"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium text-slate-100">
                            {getChatTitle(chat)}
                          </span>
                          <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                            {chat.type === "group"
                              ? `group · ${chat.memberCount}`
                              : chat.memberCount === 1
                                ? "self"
                                : "direct"}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-400">
                          {chat.lastMessage
                            ? chat.lastMessage.preview
                            : "No messages yet"}
                        </p>
                        {chat.participantLastSeenAt && (
                          <p className="mt-0.5 text-[10px] text-slate-500">
                            Seen {formatTimestamp(chat.participantLastSeenAt)}
                          </p>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Center: Messages */}
        <main className="flex min-w-0 flex-1 flex-col">
          {!activeChatId ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center text-slate-400">
              <p className="text-sm font-medium text-slate-300">
                Select a chat or create a new one
              </p>
              <p className="mt-1 text-xs">
                Supports direct, self, and group chats with read receipts and
                last-seen tracking.
              </p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/40 px-4 py-2.5">
                <div>
                  <h2 className="text-sm font-semibold">
                    {activeChat ? getChatTitle(activeChat) : shortId(activeChatId)}
                  </h2>
                  <p className="font-mono text-[11px] text-slate-500">
                    {activeChatId}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleUpdateLastSeen}
                    className="rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
                  >
                    Update Last Seen
                  </button>
                  <button
                    type="button"
                    onClick={() => void loadActiveChatData(activeChatId)}
                    disabled={messagesLoading}
                    className="rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                  >
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={() => setMembersOpen((prev) => !prev)}
                    className={`rounded-md border px-2.5 py-1 text-xs transition ${
                      membersOpen
                        ? "border-indigo-500 bg-indigo-600/20 text-indigo-200"
                        : "border-slate-700 text-slate-200 hover:bg-slate-800"
                    }`}
                  >
                    Members ({members.length})
                  </button>
                </div>
              </div>

              {/* Last Seen Bar */}
              {lastSeen.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-800/80 bg-slate-950/80 px-4 py-1.5 text-[11px] text-slate-400">
                  <span className="font-medium text-slate-300">Last seen:</span>
                  {lastSeen.map((entry) => (
                    <span
                      key={entry.userId}
                      className="rounded bg-slate-900 px-2 py-0.5"
                    >
                      {resolveUserLabel(entry.userId)}:{" "}
                      {formatTimestamp(entry.lastSeenAt)}
                    </span>
                  ))}
                </div>
              )}

              {/* Message List */}
              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {nextCursor && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={handleLoadOlder}
                      disabled={loadingOlder}
                      className="rounded-md border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                    >
                      {loadingOlder ? "Loading…" : "Load older messages"}
                    </button>
                  </div>
                )}

                {messagesLoading && messages.length === 0 ? (
                  <p className="text-xs text-slate-400">Loading messages…</p>
                ) : messages.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No visible messages in this chat yet.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderId === session.userId;
                    const readEntries = Object.entries(msg.readBy ?? {});
                    const alreadyReadByMe = Boolean(
                      msg.readBy?.[session.userId],
                    );

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          isMine ? "items-end" : "items-start"
                        }`}
                      >
                        <div
                          className={`max-w-xl rounded-xl border px-3.5 py-2 text-sm ${
                            isMine
                              ? "border-indigo-700/60 bg-indigo-950/60 text-slate-100"
                              : "border-slate-800 bg-slate-900 text-slate-100"
                          }`}
                        >
                          <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-400">
                            <span className="font-medium text-slate-300">
                              {isMine ? "You" : resolveUserLabel(msg.senderId)}
                            </span>
                            <span>·</span>
                            <span>{formatTimestamp(msg.createdAt)}</span>
                          </div>

                          <p className="whitespace-pre-wrap break-words">
                            {msg.content}
                          </p>

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-400">
                            <span>
                              {readEntries.length > 0
                                ? `Read by ${readEntries
                                    .map(
                                      ([uid, at]) =>
                                        `${resolveUserLabel(uid)} (${formatTimestamp(at)})`,
                                    )
                                    .join(", ")}`
                                : "Unread"}
                            </span>

                            {!isMine && !alreadyReadByMe && (
                              <button
                                type="button"
                                onClick={() => void handleMarkRead(msg.id)}
                                className="rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-slate-800"
                              >
                                Mark Read
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Message Composer */}
              <form
                onSubmit={handleSend}
                className="flex items-end gap-2 border-t border-slate-800 bg-slate-900/60 p-3"
              >
                <textarea
                  rows={2}
                  maxLength={4000}
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  placeholder="Write a message (1–4000 chars)…"
                  className="min-w-0 flex-1 resize-none rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !composerText.trim()}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {sending ? "Sending…" : "Send"}
                </button>
              </form>
            </>
          )}
        </main>

        {/* Right Drawer: Members */}
        {activeChatId && (
          <MembersDrawer
            open={membersOpen}
            chatId={activeChatId}
            chatType={activeChat?.type ?? "direct"}
            currentUserId={session.userId}
            members={members}
            loading={membersLoading}
            onClose={() => setMembersOpen(false)}
            onRefreshMembers={async () => {
              const res = await listChatMembers(activeChatId);
              setMembers(res.items);
              await loadChats();
            }}
            onLeftChat={async () => {
              setMembersOpen(false);
              await loadChats();
              router.replace("/chats");
            }}
          />
        )}
      </div>

      <NewChatModal
        open={newChatOpen}
        currentUserId={session.userId}
        onClose={() => setNewChatOpen(false)}
        onCreated={handleChatCreated}
      />
    </div>
  );
}
