export type ChatMessage = {
  player_id: number;
  content: string;
  sent_at?: string;
};

export function renderChatMessage(chatMessages: HTMLElement, message: ChatMessage): void {
  const emptyMessage = chatMessages.querySelector(".muted-note");
  emptyMessage?.remove();

  const p = document.createElement("p");
  p.className = "chat-message";

  const player = document.createElement("strong");
  player.textContent = `Player ${String(message.player_id)}: `;

  const text = document.createTextNode(message.content);

  p.append(player, text);
  chatMessages.appendChild(p);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

export function renderChatMessages(chatMessages: HTMLElement, messages: ChatMessage[]): void {
  chatMessages.replaceChildren();

  if (messages.length === 0) {
    const empty = document.createElement("p");
    empty.className = "muted-note";
    empty.textContent = "No messages yet.";
    chatMessages.appendChild(empty);
    return;
  }

  for (const message of messages) {
    renderChatMessage(chatMessages, message);
  }
}
