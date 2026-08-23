import assert from "node:assert/strict";
import test from "node:test";
import { buildInitialGameState, OPENING_TANK_SIZE } from "../src/game/startGame.js";

const players = [
  { id: 10, turn_order: 1 },
  { id: 11, turn_order: 2 },
];

const cards = Array.from({ length: 21 }, (_value, index) => ({
  id: index + 1,
}));

test("buildInitialGameState deals opening tank cards and leaves the rest in draw pile", () => {
  const result = buildInitialGameState(cards, players);
  const tankCards = result.assignments.filter((assignment) => assignment.status === "tank");
  const drawPileCards = result.assignments.filter(
    (assignment) => assignment.status === "draw_pile",
  );

  assert.equal(result.currentPlayerId, 10);
  assert.equal(result.dealtCardsPerPlayer, OPENING_TANK_SIZE);
  assert.equal(tankCards.length, players.length * OPENING_TANK_SIZE);
  assert.equal(drawPileCards.length, cards.length - tankCards.length);
  assert.equal(result.drawPileCount, drawPileCards.length);
  assert.equal(new Set(result.assignments.map((assignment) => assignment.cardId)).size, cards.length);
});

test("buildInitialGameState gives each player the same opening tank size", () => {
  const result = buildInitialGameState(cards, players);
  const cardsPerPlayer = new Map<number, number>();

  result.assignments
    .filter((assignment) => assignment.status === "tank")
    .forEach((assignment) => {
      const playerId = assignment.playerId;

      assert.notEqual(playerId, null);
      cardsPerPlayer.set(playerId, (cardsPerPlayer.get(playerId) ?? 0) + 1);
    });

  assert.equal(cardsPerPlayer.get(10), OPENING_TANK_SIZE);
  assert.equal(cardsPerPlayer.get(11), OPENING_TANK_SIZE);
});

test("buildInitialGameState requires at least two players", () => {
  assert.throws(
    () => buildInitialGameState(cards, [{ id: 10, turn_order: 1 }]),
    /At least 2 players/,
  );
});
