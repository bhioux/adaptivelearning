/**
 * Chat placeholder — local-state only message list with input.
 */

import { useState, type FormEvent } from "react";

interface ChatMessage {
  id: number;
  text: string;
}

export function ChatPlaceholder() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  let nextId = messages.length + 1;

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setMessages((prev) => [...prev, { id: nextId++, text }]);
    setInput("");
  };

  return (
    <div className="flex flex-col h-64 border border-border-subtle rounded-lg overflow-hidden">
      <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-surface">
        {messages.length === 0 && (
          <p className="text-text-dim text-caption text-center mt-4">No messages yet.</p>
        )}
        {messages.map((msg) => (
          <div key={msg.id} className="text-body-sm text-text bg-surface-2 rounded-md px-3 py-1.5">
            {msg.text}
          </div>
        ))}
      </div>
      <form onSubmit={handleSend} className="flex gap-2 p-2 border-t border-border-subtle bg-surface">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a message…"
          className="flex-1 px-3 py-1.5 text-body-sm rounded-md border border-border-subtle bg-bg text-text focus:outline-none focus:ring-2 focus:ring-primary"
        />
        <button
          type="submit"
          className="px-3 py-1.5 text-body-sm font-semibold rounded-md bg-action text-action-fg hover:bg-action-dark transition-colors"
        >
          Send
        </button>
      </form>
    </div>
  );
}
