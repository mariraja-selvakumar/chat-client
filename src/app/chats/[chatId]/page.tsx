import { Suspense } from "react";

import { ChatWorkspace } from "@/components/chats/ChatWorkspace";

async function ChatDetailContent({
  params,
}: {
  params: Promise<{ chatId: string }>;
}) {
  const { chatId } = await params;
  return <ChatWorkspace activeChatId={chatId} />;
}

export default function ChatDetailPage({
  params,
}: {
  params: Promise<{ chatId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
          <p className="text-sm">Loading chat…</p>
        </main>
      }
    >
      <ChatDetailContent params={params} />
    </Suspense>
  );
}
