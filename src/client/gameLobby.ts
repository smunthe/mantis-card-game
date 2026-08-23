import { renderChatMessage, renderChatMessages } from "./chat.js";

declare const window: Window & { MATCH_ID: number; PLAYER_ID: number };

const matchId = window.MATCH_ID;
const statusMessage = document.querySelector<HTMLElement>("#lobby-status");
const startButton = document.querySelector<HTMLButtonElement>("#start-game-btn");
const leaveButton = document.querySelector<HTMLButtonElement>("#leave-game-btn");

const chatMessages = document.querySelector<HTMLElement>("#chat-messages");
const chatForm = document.querySelector<HTMLFormElement>("#chat-form");
const chatInput = document.querySelector<HTMLInputElement>("#chat-input");

startButton?.addEventListener("click", (): void => {
  void (async (): Promise<void> => {
    if (statusMessage) {
      statusMessage.textContent = "Starting game...";
    }

    try {
      const response = await fetch(`/api/lobby/${String(matchId)}/start`, {
        method: "POST",
      });

      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        throw new Error(body.error ?? "Could not start game.");
      }

      window.location.href = `/game/${String(matchId)}/play`;
    } catch (error: unknown) {
      console.error("Error starting game:", error);

      if (statusMessage) {
        statusMessage.textContent = String(error);
      }
    }
  })();
});

leaveButton?.addEventListener("click", (): void => {
  void (async (): Promise<void> => {
    try {
      const response = await fetch(`/api/lobby/${String(matchId)}/leave`, {
        method: "POST",
      });

      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        throw new Error(body.error ?? "Could not leave lobby.");
      }

      window.location.href = "/lobby";
    } catch (error: unknown) {
      console.error("Error leaving lobby:", error);

      if (statusMessage) {
        statusMessage.textContent = "Could not leave lobby.";
      }
    }
  })();
});

chatForm?.addEventListener("submit", (event): void => {
  event.preventDefault();

  void (async (): Promise<void> => {
    if (!chatInput) return;

    const content = chatInput.value.trim();
    if (!content) return;

    chatInput.value = "";

    const response = await fetch(`/api/game/${String(matchId)}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ content }),
    });

    if (!response.ok) {
      chatInput.value = content;

      if (statusMessage) {
        statusMessage.textContent = "Could not send message.";
      }
    }
  })();
});

function connectLobbySSE(): void {
  const eventSource = new EventSource(`/api/sse?channel=match-${String(matchId)}`);

  eventSource.addEventListener("game-started", (): void => {
    window.location.href = `/game/${String(matchId)}/play`;
  });

  eventSource.addEventListener("player-joined", (): void => {
    if (statusMessage) {
      statusMessage.textContent = "A player joined the lobby.";
    }
  });

  eventSource.addEventListener("player-left", (): void => {
    if (statusMessage) {
      statusMessage.textContent = "A player left the lobby.";
    }
  });

  eventSource.addEventListener("chat-message", (event: MessageEvent<string>): void => {
    const messageData = JSON.parse(event.data) as {
      playerId: number;
      content: string;
    };
    if (chatMessages) {
      renderChatMessage(chatMessages, {
        player_id: messageData.playerId,
        content: messageData.content,
      });
    }
  });

  eventSource.onerror = (): void => {
    eventSource.close();
    setTimeout(connectLobbySSE, 3000);
  };
}

async function loadLobbyMessages(): Promise<void> {
  if (!chatMessages) return;

  try {
    const response = await fetch(`/api/game/${String(matchId)}/state`);

    if (!response.ok) {
      return;
    }

    const state = (await response.json()) as {
      messages: {
        player_id: number;
        content: string;
      }[];
    };

    renderChatMessages(chatMessages, state.messages);
  } catch (error) {
    console.error("Failed to load lobby messages:", error);
  }
}

connectLobbySSE();
void loadLobbyMessages();
