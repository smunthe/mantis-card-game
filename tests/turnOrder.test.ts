import assert from "node:assert/strict";
import test from "node:test";
import { advanceTurn, assertPlayerTurn, getNextPlayerId } from "../src/game/turnOrder.js";

const players = [
  { id: 10, turn_order: 1 },
  { id: 11, turn_order: 2 },
  { id: 12, turn_order: 3 },
];

test("valid in-turn action advances to the next player", () => {
  const nextPlayerId = advanceTurn(players, 10, 10);

  assert.equal(nextPlayerId, 11);
});

test("out-of-turn action is rejected", () => {
  assert.throws(() => assertPlayerTurn(10, 11), /Not your turn/);
});

test("turn advancement wraps back to the first player after the last player", () => {
  const nextPlayerId = getNextPlayerId(players, 12);

  assert.equal(nextPlayerId, 10);
});

test("turn progression stays correct across multiple actions", () => {
  let currentPlayerId = 10;

  currentPlayerId = advanceTurn(players, currentPlayerId, 10);
  assert.equal(currentPlayerId, 11);

  currentPlayerId = advanceTurn(players, currentPlayerId, 11);
  assert.equal(currentPlayerId, 12);

  currentPlayerId = advanceTurn(players, currentPlayerId, 12);
  assert.equal(currentPlayerId, 10);

  currentPlayerId = advanceTurn(players, currentPlayerId, 10);
  assert.equal(currentPlayerId, 11);
});
