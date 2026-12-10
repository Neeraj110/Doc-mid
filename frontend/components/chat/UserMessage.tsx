import type { Message } from "@/lib/api/types";

export function UserMessage({ message }: { message: Message }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[290px] rounded-[22px] rounded-br-[6px] border border-[var(--border)] bg-[var(--user-bubble-bg)] px-4 py-3 text-[15px] leading-[1.6] text-[var(--user-bubble-fg)] sm:max-w-[520px]">
        <p className="whitespace-pre-wrap">{message.content}</p>
      </div>
    </div>
  );
}
