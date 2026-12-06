"use client";

import { type FormEvent, useState } from "react";

import { addChatMember, removeChatMember } from "@/lib/endpoints";
import { formatError, formatTimestamp, shortId } from "@/lib/format";
import type { ChatMember, ChatType } from "@/types/api";

interface MembersDrawerProps {
  open: boolean;
  chatId: string;
  chatType: ChatType;
  currentUserId: string;
  members: ChatMember[];
  loading: boolean;
  onClose: () => void;
  onRefreshMembers: () => Promise<void>;
  onLeftChat: () => Promise<void>;
}

export function MembersDrawer({
  open,
  chatId,
  chatType,
  currentUserId,
  members,
  loading,
  onClose,
  onRefreshMembers,
  onLeftChat,
}: MembersDrawerProps) {
  const [newUserId, setNewUserId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!open) return null;

  const currentMember = members.find((m) => m.userId === currentUserId);
  const isAdmin = currentMember?.role === "admin";
  const isGroup = chatType === "group";

  async function handleAddMember(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await addChatMember(chatId, newUserId.trim());
      setNewUserId("");
      await onRefreshMembers();
    } catch (err) {
      setError(formatError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemoveOrLeave(targetUserId: string) {
    setError(null);
    setSubmitting(true);
    try {
      await removeChatMember(chatId, targetUserId);
      if (targetUserId === currentUserId) {
        await onLeftChat();
      } else {
        await onRefreshMembers();
      }
    } catch (err) {
      setError(formatError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function copyId(id: string) {
    await navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-slate-800 bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">Members ({members.length})</h2>
          <p className="text-[11px] text-slate-400 capitalize">
            {chatType} chat
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-200"
        >
          Close
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {error && (
          <div className="rounded-lg border border-rose-700/60 bg-rose-950/50 p-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        {isGroup && isAdmin && (
          <form onSubmit={handleAddMember} className="space-y-2">
            <label className="block text-xs font-medium text-slate-300">
              Add Group Member (Admin)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={newUserId}
                onChange={(e) => setNewUserId(e.target.value)}
                placeholder="User UUID"
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                Add
              </button>
            </div>
          </form>
        )}

        {loading && members.length === 0 ? (
          <p className="text-xs text-slate-400">Loading members…</p>
        ) : (
          <ul className="space-y-2">
            {members.map((member) => {
              const isSelf = member.userId === currentUserId;
              const canRemove = isGroup && (isSelf || isAdmin);
              return (
                <li
                  key={member.userId}
                  className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-100">
                      {member.displayName}
                      {isSelf ? " (you)" : ""}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase ${
                        member.role === "admin"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {member.role}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <code className="font-mono">{shortId(member.userId)}</code>
                    <button
                      type="button"
                      onClick={() => copyId(member.userId)}
                      className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] hover:bg-slate-800"
                    >
                      {copiedId === member.userId ? "Copied" : "Copy ID"}
                    </button>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Joined {formatTimestamp(member.joinedAt)}</span>
                    {canRemove && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleRemoveOrLeave(member.userId)}
                        className="text-rose-400 hover:text-rose-300 disabled:opacity-50"
                      >
                        {isSelf ? "Leave" : "Remove"}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
