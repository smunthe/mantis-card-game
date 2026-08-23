import { renderChatMessage, renderChatMessages } from "./chat.js";
declare const window: Window & { MATCH_ID: number; PLAYER_ID: number };

const matchId = window.MATCH_ID;
const playerId = window.PLAYER_ID;

const turnIndicator = document.querySelector<HTMLElement>("#turn-indicator");
const drawPileEl = document.querySelector<HTMLElement>("#draw-pile-count");
const drawBtn = document.querySelector<HTMLButtonElement>("#draw-btn");
const startBtn = document.querySelector<HTMLButtonElement>("#start-game-btn");
const leaveBtn = document.querySelector<HTMLButtonElement>("#leave-game-btn");
const leftTanksContainer = document.querySelector<HTMLElement>("#left-tanks");
const rightTanksContainer = document.querySelector<HTMLElement>("#right-tanks");

const actionStatus = document.querySelector<HTMLElement>("#action-status");
const scoreBtn = document.querySelector<HTMLButtonElement>("#score-btn");
const stealBtn = document.querySelector<HTMLButtonElement>("#steal-btn");
const stealTargetSelect = document.querySelector<HTMLSelectElement>("#steal-target");
const leaveGameButton = document.querySelector<HTMLButtonElement>("#leave-game-btn");
const winnerBanner = document.querySelector<HTMLElement>("#winner-banner");
const topDeckOptions = document.querySelector<HTMLElement>("#top-deck-options");
const chatMessages = document.querySelector<HTMLElement>("#chat-messages");
const chatForm = document.querySelector<HTMLFormElement>("#chat-form");
const chatInput = document.querySelector<HTMLInputElement>("#chat-input");

type TankCard = {
  card_id: number;
  player_id: number;
  actual_color: string;
  back_color_1: string;
  back_color_2: string;
  back_color_3: string;
};

type PlayerRow = { id: number; user_id: number; turn_order: number };

type GameState = {
  match: {
    id: number;
    status: string;
    current_player_id: number;
    winner_player_id: number | null;
  } | null;
  players: PlayerRow[];
  tankCards: TankCard[];
  drawPileCount: number;
  scorePileCounts: { player_id: number; score: number }[];
  messages: { id: number; player_id: number; content: string; sent_at: string }[];
  topDeckCard: {
    card_id: number;
    visible_color: string[];
  } | null;
};

async function loadGameState(): Promise<void> {
  if (turnIndicator) turnIndicator.textContent = "Loading game...";
  try {
    const res = await fetch(`/api/game/${String(matchId)}/state`);
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error ?? "Failed to load game state");
    }
    const state = (await res.json()) as GameState;
    renderGameState(state);
  } catch (error) {
    if (turnIndicator) turnIndicator.textContent = "Failed to load game state.";
    if (actionStatus) actionStatus.textContent = `Refresh the page. ${String(error)}`;
  }
}

function renderTopDeckCard(state: GameState): void {
  if (!topDeckOptions) return;
  topDeckOptions.replaceChildren();

  if (!state.topDeckCard) {
    const msg = document.createElement("p");
    msg.textContent = "No cards left in draw pile.";
    topDeckOptions.appendChild(msg);
    return;
  }

  const row = document.createElement("div");
  row.style.cssText = "display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;";
  row.className = "top-deck-options";

  const colors = state.topDeckCard.visible_color;

  for (const color of colors) {
    const el = document.createElement("div");
    el.style.cssText = `
      width: 40px; height: 56px; border-radius: 6px; border: 2px solid #333;
      background-color: ${color};
      display: flex; align-items: center; justify-content: center;
      font-size: 9px; color: #fff; text-shadow: 0 1px 2px #000;
      text-align: center;
    `;
    el.textContent = color;
    row.appendChild(el);
  }

  topDeckOptions.appendChild(row);
}

function renderTanks(state: GameState): void {
  if (!leftTanksContainer || !rightTanksContainer) return;

  leftTanksContainer.replaceChildren();
  rightTanksContainer.replaceChildren();

  state.players.forEach((player, index) => {
    const cards = state.tankCards.filter((c) => c.player_id === player.id);
    const scoreEntry = state.scorePileCounts.find((s) => s.player_id === player.id);
    const score = scoreEntry?.score ?? 0;
    const section = document.createElement("section");
    section.className = "player-tank";

    const heading = document.createElement("h3");
    heading.textContent =
      player.id === playerId
        ? `Your Tank — ${String(cards.length)} cards — Score: ${String(score)}`
        : `Player ${String(player.id)} — ${String(cards.length)} cards — Score: ${String(score)}`;

    section.appendChild(heading);

    const cardRow = document.createElement("div");
    cardRow.className = "tank-card-row";

    for (const card of cards) {
      const el = document.createElement("div");
      el.className = "mantis-card";
      el.style.background = card.actual_color;
      el.textContent = card.actual_color;
      cardRow.appendChild(el);
    }

    section.appendChild(cardRow);

    if (index % 2 === 0) {
      leftTanksContainer.appendChild(section);
    } else {
      rightTanksContainer.appendChild(section);
    }
  });
}

function renderStealTargets(players: PlayerRow[]): void {
  if (!stealTargetSelect) return;
  stealTargetSelect.replaceChildren();
  for (const player of players) {
    if (player.id === playerId) continue;
    const option = document.createElement("option");
    option.value = String(player.id);
    option.textContent = `Player ${String(player.id)}`;
    stealTargetSelect.appendChild(option);
  }
}

function renderWinnerBanner(state: GameState): void {
  if (!winnerBanner) return;

  if (state.match?.status !== "finished") {
    winnerBanner.style.display = "none";
    return;
  }

  const isWinner = state.match.winner_player_id === playerId;
  winnerBanner.textContent = isWinner
    ? "🎉 You won!"
    : `Player ${String(state.match.winner_player_id)} wins!`;
  winnerBanner.className = "winner-banner";
  winnerBanner.style.display = "block";
}

function showGameFinished(winnerPlayerId: number | null): void {
  if (winnerBanner) {
    winnerBanner.style.display = "block";

    if (winnerPlayerId === window.PLAYER_ID) {
      winnerBanner.textContent = "You won the game!";
    } else {
      winnerBanner.textContent = `Player ${String(winnerPlayerId)} won the game!`;
    }
  }

  leaveGameButton?.style.setProperty("display", "inline-block");

  const scoreButton = document.querySelector<HTMLButtonElement>("#score-btn");
  const stealButton = document.querySelector<HTMLButtonElement>("#steal-btn");

  scoreButton?.setAttribute("disabled", "true");
  stealButton?.setAttribute("disabled", "true");
}

function getTurnIndicatorText(state: GameState, isMyTurn: boolean): string {
  if (state.match?.status === "finished") {
    showGameFinished(state.match.winner_player_id);
    return "Game complete.";
  }
  if (state.match?.status === "waiting") return "Waiting for players...";
  if (isMyTurn) return "⚡ It's your turn! Score or Steal.";
  const currentId = state.match?.current_player_id;
  return currentId != null ? `Waiting for Player ${String(currentId)}...` : "Waiting...";
}

function renderGameState(state: GameState): void {
  if (!state.match) return;

  renderTopDeckCard(state);
  if (chatMessages) {
    renderChatMessages(chatMessages, state.messages);
  }

  renderWinnerBanner(state);

  if (startBtn) {
    const isWaiting = state.match.status === "waiting";
    startBtn.style.display = isWaiting ? "inline-block" : "none";
    startBtn.disabled = !isWaiting;
    startBtn.textContent = "Start Game";
  }

  const isMyTurn = state.match.current_player_id === playerId && state.match.status === "active";

  if (turnIndicator) {
    turnIndicator.textContent = getTurnIndicatorText(state, isMyTurn);
  }

  if (drawPileEl) {
    drawPileEl.textContent = `${String(state.drawPileCount)} cards remaining`;
  }

  if (drawBtn) drawBtn.disabled = !isMyTurn;
  if (scoreBtn) scoreBtn.disabled = !isMyTurn;
  if (stealBtn) stealBtn.disabled = !isMyTurn;

  if (stealTargetSelect) {
    renderStealTargets(state.players);
  }
  renderTanks(state);
}

startBtn?.addEventListener("click", (): void => {
  void (async (): Promise<void> => {
    if (actionStatus) {
      actionStatus.textContent = "Starting game...";
    }

    try {
      const res = await fetch(`/api/lobby/${String(matchId)}/start`, {
        method: "POST",
      });

      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        throw new Error(body.error ?? "Failed to start game.");
      }

      if (actionStatus) {
        actionStatus.textContent = "Game started!";
      }

      await loadGameState();
    } catch (error) {
      if (actionStatus) {
        actionStatus.textContent = `Error: ${String(error)}`;
      }
    }
  })();
});

scoreBtn?.addEventListener("click", (): void => {
  void (async (): Promise<void> => {
    scoreBtn.disabled = true;
    if (actionStatus) actionStatus.textContent = "Scoring...";
    try {
      const res = await fetch(`/api/game/${String(matchId)}/score`, { method: "POST" });
      const body = (await res.json()) as {
        error?: string;
        result?: { matched: boolean; scoredCardIds: number[] };
      };
      if (!res.ok) throw new Error(body.error ?? "Failed to score.");
      if (actionStatus) {
        actionStatus.textContent = body.result?.matched
          ? `Scored ${String(body.result.scoredCardIds.length)} cards!`
          : "No match — card added to your tank.";
      }
    } catch (error) {
      if (actionStatus) actionStatus.textContent = `Error: ${String(error)}`;
      scoreBtn.disabled = false;
    }
  })();
});

stealBtn?.addEventListener("click", (): void => {
  void (async (): Promise<void> => {
    if (!stealTargetSelect) return;
    const targetPlayerId = stealTargetSelect.value;
    if (!targetPlayerId) return;
    stealBtn.disabled = true;
    if (actionStatus) actionStatus.textContent = "Stealing...";
    try {
      const res = await fetch(`/api/game/${String(matchId)}/steal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetPlayerId: Number(targetPlayerId) }),
      });
      const body = (await res.json()) as {
        error?: string;
        result?: { matched: boolean; scoredCardIds: number[]; affectedPlayerId: number };
      };
      if (!res.ok) throw new Error(body.error ?? "Failed to steal.");
      if (actionStatus) {
        actionStatus.textContent = body.result?.matched
          ? `Stole ${String(body.result.scoredCardIds.length)} cards!`
          : `No match — card added to Player ${String(body.result?.affectedPlayerId ?? targetPlayerId)}'s tank.`;
      }
    } catch (error) {
      if (actionStatus) actionStatus.textContent = `Error: ${String(error)}`;
      stealBtn.disabled = false;
    }
  })();
});

leaveBtn?.addEventListener("click", (): void => {
  void (async (): Promise<void> => {
    try {
      const response = await fetch(`/api/lobby/${String(matchId)}/leave`, {
        method: "POST",
      });

      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        throw new Error(body.error ?? "Failed to leave game.");
      }

      window.location.href = "/lobby";
    } catch (error: unknown) {
      console.error("Error leaving game:", error);

      if (actionStatus) {
        actionStatus.textContent = "Could not leave game.";
      }
    }
  })();
});

leaveGameButton?.addEventListener("click", (): void => {
  window.location.href = "/lobby";
});

chatForm?.addEventListener("submit", (e): void => {
  e.preventDefault();

  void (async (): Promise<void> => {
    if (!chatInput) return;
    const content = chatInput.value.trim();
    if (!content) return;

    chatInput.value = "";

    const response = await fetch(`/api/game/${String(matchId)}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
    });

    if (!response.ok) {
      const body = (await response.json()) as { error?: string };
      chatInput.value = content;
      if (actionStatus) actionStatus.textContent = body.error ?? "Could not send chat message.";
      if (response.status === 503) {
        chatInput.disabled = true;
      }
    }
  })();
});

function parseSseData(event: MessageEvent<string>): unknown {
  return JSON.parse(event.data) as unknown;
}

function connectSSE(): void {
  const es = new EventSource(`/api/sse?channel=match-${String(matchId)}`);

  es.addEventListener("connected", () => {
    void loadGameState();
  });

  es.addEventListener("game-state-updated", (event: MessageEvent<string>) => {
    const payload = parseSseData(event) as { state: GameState; type: string };
    renderGameState(payload.state);
    if (actionStatus) {
      const type: string = payload.type;
      const message =
        type === "scored"
          ? "A player scored!"
          : type === "stolen"
            ? "A player stole cards!"
            : "Game state updated.";
      actionStatus.textContent = message;
    }
  });

  es.addEventListener("game-started", () => {
    void loadGameState();
  });

  es.addEventListener("chat-message", (event: MessageEvent<string>) => {
    const messageData = parseSseData(event) as {
      playerId: number;
      content: string;
      sent_at: string;
    };

    if (chatMessages) {
      renderChatMessage(chatMessages, {
        player_id: messageData.playerId,
        content: messageData.content,
      });
    }
  });

  es.addEventListener("player-left", () => {
    void loadGameState();
  });

  es.addEventListener("player-joined", () => {
    void loadGameState();
  });

  es.addEventListener("game-finished", () => {
    void loadGameState();
  });

  es.onerror = (): void => {
    es.close();
    setTimeout(connectSSE, 3000);
  };
}

connectSSE();
void loadGameState();
