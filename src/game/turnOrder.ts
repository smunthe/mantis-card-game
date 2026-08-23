export type TurnOrderPlayer = {
  id: number;
  turn_order: number;
};

export const getOrderedPlayers = <T extends TurnOrderPlayer>(players: readonly T[]): T[] => {
  return [...players].sort((left, right) => left.turn_order - right.turn_order);
};

export const assertPlayerTurn = (currentPlayerId: number | null, actingPlayerId: number): void => {
  if (currentPlayerId === null) {
    throw new Error("No active turn");
  }

  if (currentPlayerId !== actingPlayerId) {
    throw new Error("Not your turn");
  }
};

export const getNextPlayerId = (
  players: readonly TurnOrderPlayer[],
  currentPlayerId: number,
): number => {
  const orderedPlayers = getOrderedPlayers(players);
  const currentIndex = orderedPlayers.findIndex((player) => player.id === currentPlayerId);

  if (currentIndex === -1) {
    throw new Error("Current player is not in this match.");
  }

  const nextPlayer = orderedPlayers[(currentIndex + 1) % orderedPlayers.length];

  if (!nextPlayer) {
    throw new Error("Could not find next player.");
  }

  return nextPlayer.id;
};

export const advanceTurn = (
  players: readonly TurnOrderPlayer[],
  currentPlayerId: number | null,
  actingPlayerId: number,
): number => {
  assertPlayerTurn(currentPlayerId, actingPlayerId);
  return getNextPlayerId(players, actingPlayerId);
};
