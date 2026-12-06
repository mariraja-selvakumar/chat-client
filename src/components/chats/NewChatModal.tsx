"use client";

import { type FormEvent, useState } from "react";

import { createChat } from "@/lib/endpoints";
import { formatError } from "@/lib/format";
import type { ChatResponse } from "@/types/api";

type Mode = "direct" | "self" | "group";

interface NewChatModalProps {
  open: boolean;
  currentUserId: string;
  onClose: () => void;
  onCreated: (chat: ChatResponse) => void;
}

export function NewChatModal({
  open,
  currentUserId,
  onClose,
  onCreated,
}: NewChatModalProps) {
  const [mode, setMode] = useState<Mode>("direct");
  const [participantId, setParticipantId] = useState("");
  const [groupName, setGroupName] = useState("");
  const [participantIdsRaw, setParticipantIdsRaw] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      let chat: ChatResponse;
      if (mode === "self") {
        chat = await createChat({
          type: "direct",
          participantId: currentUserId,
        });
      } else if (mode === "direct") {
        chat = await createChat({
          type: "direct",
          participantId: participantId.trim(),
        });
      } else {
        const ids = participantIdsRaw
          .split(/[\s,]+/)
          .map((item) => item.trim())
          .filter(Boolean);
        chat = await createChat({
          type: "group",
          name: groupName.trim(),
          participantIds: ids,
        });
      }
      setParticipantId("");
      setGroupName("");
      setParticipantIdsRaw("");
      onCreated(chat);
      onClose();
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-900 p-5 text-slate-100 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">New Chat</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            Close
          </button>
        </div>

        <div className="mb-4 grid grid-cols-3 rounded-lg bg-slate-950 p-1 text-xs font-medium">
          {(["direct", "self", "group"] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setMode(item);
                setError(null);
              }}
              className={`rounded-md py-1.5 capitalize transition ${
                mode === item
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        {error && (
          <div className="mb-3 rounded-lg border border-rose-700/60 bg-rose-950/50 p-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "direct" && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Participant User ID (UUID)
              </label>
              <input
                type="text"
                required
                value={participantId}
                onChange={(e) => setParticipantId(e.target.value)}
                placeholder="0b8f6f0e-2c43-4a8b-9d1e-5a4a2f7c9e10"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {mode === "self" && (
            <p className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs text-slate-300">
              Creates (or opens) your personal self chat using your own User ID:{" "}
              <code className="font-mono text-indigo-300">{currentUserId}</code>
            </p>
          )}

          {mode === "group" && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Group Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Project team"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Participant User IDs (comma or newline separated, 1–99 UUIDs)
                </label>
                <textarea
                  required
                  rows={3}
                  value={participantIdsRaw}
                  onChange={(e) => setParticipantIdsRaw(e.target.value)}
                  placeholder="0b8f6f0e-2c43-4a8b-9d1e-5a4a2f7c9e10"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {loading ? "Creating…" : "Create Chat"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
