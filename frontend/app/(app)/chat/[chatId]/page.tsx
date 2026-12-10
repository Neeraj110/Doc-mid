import { Suspense } from "react";
import { ChatWorkspace } from "@/components/chat/ChatWorkspace";

async function ChatThreadContent({
  params,
}: {
  params: Promise<{ chatId: string }>;
}) {
  const { chatId } = await params;
  return <ChatWorkspace chatId={chatId} />;
}

export default function ChatThreadPage({
  params,
}: {
  params: Promise<{ chatId: string }>;
}) {
  return (
    <Suspense fallback={<ChatWorkspace />}>
      <ChatThreadContent params={params} />
    </Suspense>
  );
}
