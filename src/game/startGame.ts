import { shuffle } from "./shuffle.js";

export const OPENING_TANK_SIZE = 4;

export type StartGamePlayer = {
  id: number;
  turn_order: number;
};

export type StartGameCard = {
  id: number;
};

export type GameCardAssignment = {
  cardId: number;
  playerId: number | null;
  status: "draw_pile" | "tank" | "scored";
  pilePosition: number;
};

export type StartGameResult = {
  assignments: GameCardAssignment[];
  currentPlayerId: number;
  drawPileCount: number;
  dealtCardsPerPlayer: number;
};

export const buildInitialGameState = (
  cards: readonly StartGameCard[],
  players: readonly StartGamePlayer[],
): StartGameResult => {
  if (players.length < 2) {
    throw new Error("At least 2 players are required to start the game.");
  }

  const sortedPlayers = [...players].sort((left, right) => left.turn_order - right.turn_order);
  const firstPlayer = sortedPlayers[0];
  const shuffledCards = shuffle(cards);
  const openingTankCardCount = sortedPlayers.length * OPENING_TANK_SIZE;
  if (!firstPlayer) {
    throw new Error("At least 1 player is required.");
  }

  if (shuffledCards.length < openingTankCardCount) {
    throw new Error("Not enough cards are available to deal the opening tank.");
  }

  const assignments: GameCardAssignment[] = [];
  const playerTankCounts = new Map<number, number>();
  let drawPilePosition = 0;

  shuffledCards.forEach((card, index) => {
    if (index < openingTankCardCount) {
      const player = sortedPlayers[index % sortedPlayers.length];

      if (!player) {
        throw new Error("Could not find a player to deal the opening tank.");
      }

      const nextTankPosition = (playerTankCounts.get(player.id) ?? 0) + 1;

      playerTankCounts.set(player.id, nextTankPosition);
      assignments.push({
        cardId: card.id,
        playerId: player.id,
        status: "tank",
        pilePosition: nextTankPosition,
      });
      return;
    }

    drawPilePosition += 1;
    assignments.push({
      cardId: card.id,
      playerId: null,
      status: "draw_pile",
      pilePosition: drawPilePosition,
    });
  });

  return {
    assignments,
    currentPlayerId: firstPlayer.id,
    drawPileCount: drawPilePosition,
    dealtCardsPerPlayer: OPENING_TANK_SIZE,
  };
};
