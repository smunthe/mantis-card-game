import db from "./connection.js";
import { advanceTurn } from "../game/turnOrder.js";
import { shuffle } from "../game/shuffle.js";

type MatchRow = {
  id: number;
  status: string;
  created_at: Date;
  player_count: number;
};

type Match = {
  id: number;
  status: string;
  current_player_id: number | null;
  winner_player_id: number | null;
  created_at: Date;
  started_at: Date | null;
  finished_at: Date | null;
};

type PlayerCountRow = {
  count: number;
};

type PlayerRow = {
  id: number;
  match_id: number;
  user_id: number;
  turn_order: number;
  joined_at: Date;
};

type CardRow = {
  id: number;
  actual_color: string;
  back_color_1: string;
  back_color_2: string;
  back_color_3: string;
};

type GameCardInsert = {
  cardId: number;
  playerId: number | null;
  status: "draw_pile" | "tank" | "scored";
  pilePosition: number;
};

const getWaitingMatches = async (): Promise<
  { id: number; status: string; created_at: Date; player_count: number }[]
> => {
  return db.any<MatchRow>(`
        SELECT 
            m.id,
            m.status,
            m.created_at,
            COUNT(p.id)::int AS player_count
        FROM matches m
        LEFT JOIN players p ON m.id = p.match_id
        WHERE m.status = 'waiting'
        GROUP BY m.id, m.status, m.created_at
        ORDER BY m.created_at DESC
    `);
};
// Score pile counts
type ScorePileCount = {
  player_id: number;
  score: number;
};

type MessageRow = {
  id: number;
  match_id: number;
  player_id: number;
  content: string;
  sent_at: Date;
};

type DbError = {
  code?: string;
};

const isMissingTableError = (error: unknown): boolean => {
  return (error as DbError).code === "42P01";
};

const createMatch = async (): Promise<Match> => {
  return db.one<Match>(`
        INSERT INTO matches (status) VALUES ('waiting') RETURNING *
    `);
};

const getMatchById = async (matchId: number): Promise<Match | null> => {
  return db.oneOrNone<Match>(
    `
      SELECT * FROM matches WHERE id = $1
    `,
    [matchId],
  );
};

const addPlayerToMatch = async (
  matchId: number,
  userId: number,
  turnOrder: number,
): Promise<void> => {
  await db.none(
    `
        INSERT INTO players (match_id, user_id, turn_order) VALUES ($1, $2, $3)
    `,
    [matchId, userId, turnOrder],
  );
};

const removePlayerFromMatch = async (matchId: number, userId: number): Promise<void> => {
  await db.none(
    `
      DELETE FROM players
      WHERE match_id = $1 AND user_id = $2
    `,
    [matchId, userId],
  );
};

const getPlayerCountForMatch = async (matchId: number): Promise<number> => {
  const row = await db.one<PlayerCountRow>(
    `
        SELECT COUNT(*)::int AS count FROM players WHERE match_id = $1
    `,
    [matchId],
  );
  return row.count;
};

const userAlreadyInMatch = async (matchId: number, userId: number): Promise<PlayerRow | null> => {
  return db.oneOrNone<PlayerRow>(
    `
      SELECT * FROM players
      WHERE match_id = $1 AND user_id = $2
    `,
    [matchId, userId],
  );
};

const getPlayersForMatch = async (matchId: number): Promise<PlayerRow[]> => {
  return db.any<PlayerRow>(
    `
        SELECT * FROM players WHERE match_id = $1 ORDER BY turn_order ASC, joined_at ASC
    `,
    [matchId],
  );
};

const getDeckCards = async (): Promise<CardRow[]> => {
  return db.any<CardRow>(
    `
      SELECT * FROM cards ORDER BY id ASC
    `,
  );
};

const startMatch = async (
  matchId: number,
  currentPlayerId: number,
  gameCards: GameCardInsert[],
): Promise<void> => {
  await db.tx(async (transaction) => {
    await transaction.none(
      `
        UPDATE matches
        SET status = 'active',
            current_player_id = $2,
            started_at = NOW()
        WHERE id = $1
      `,
      [matchId, currentPlayerId],
    );

    for (const gameCard of gameCards) {
      await transaction.none(
        `
          INSERT INTO game_cards (match_id, card_id, player_id, status, pile_position)
          VALUES ($1, $2, $3, $4, $5)
        `,
        [matchId, gameCard.cardId, gameCard.playerId, gameCard.status, gameCard.pilePosition],
      );
    }
  });
};

type GameStateCard = {
  card_id: number;
  player_id: number;
  actual_color: string;
  back_color_1: string;
  back_color_2: string;
  back_color_3: string;
};

const getMessages = async (matchId: number): Promise<MessageRow[]> => {
  try {
    return await db.any<MessageRow>(
      `SELECT id, match_id, player_id, content, sent_at
        FROM messages
        WHERE match_id = $1
        ORDER BY sent_at ASC, id ASC`,
      [matchId],
    );
  } catch (error) {
    if (!isMissingTableError(error)) {
      throw error;
    }
    return [];
  }
};

const getTopDeckCard = async (
  matchId: number,
): Promise<{ card_id: number; visible_color: string[] } | null> => {
  const rawTopDeckCard = await db.oneOrNone<{
    card_id: number;
    actual_color: string;
    back_color_1: string;
    back_color_2: string;
    back_color_3: string;
  }>(
    `SELECT gc.card_id,
            c.actual_color,
            c.back_color_1,
            c.back_color_2,
            c.back_color_3
    FROM game_cards gc
    JOIN cards c ON c.id = gc.card_id
    WHERE gc.match_id = $1 AND gc.status = 'draw_pile'
    ORDER BY gc.pile_position ASC
    LIMIT 1
    `,
    [matchId],
  );

  return rawTopDeckCard
    ? {
        card_id: rawTopDeckCard.card_id,
        visible_color: shuffle([
          rawTopDeckCard.back_color_1,
          rawTopDeckCard.back_color_2,
          rawTopDeckCard.back_color_3,
        ]),
      }
    : null;
};

const getGameState = async (
  matchId: number,
): Promise<{
  match: Match | null;
  players: PlayerRow[];
  tankCards: GameStateCard[];
  drawPileCount: number;
  scorePileCounts: ScorePileCount[];
  messages: MessageRow[];
  topDeckCard: {
    card_id: number;
    visible_color: string[];
  } | null;
}> => {
  const match = await db.oneOrNone<Match>(`SELECT * FROM matches WHERE id = $1`, [matchId]);

  const players = await db.any<PlayerRow>(
    `SELECT * FROM players WHERE match_id = $1 ORDER BY turn_order ASC`,
    [matchId],
  );

  const tankCards = await db.any<GameStateCard>(
    `
    SELECT gc.card_id, gc.player_id, gc.status,
           c.actual_color, c.back_color_1, c.back_color_2, c.back_color_3
    FROM game_cards gc
    JOIN cards c ON c.id = gc.card_id
    WHERE gc.match_id = $1 AND gc.status = 'tank'
    ORDER BY gc.player_id, gc.pile_position ASC
  `,
    [matchId],
  );

  const { count: drawPileCount } = await db.one<{ count: number }>(
    `SELECT COUNT(*)::int AS count FROM game_cards
     WHERE match_id = $1 AND status = 'draw_pile'`,
    [matchId],
  );
  const scorePileCounts = await db.any<{ player_id: number; score: number }>(
    `SELECT player_id, COUNT(*)::int AS score
     FROM game_cards
     WHERE match_id = $1 AND status = 'scored'
     GROUP BY player_id`,
    [matchId],
  );

  const messages = await getMessages(matchId);
  // shuffling the position of the actual card color to make it fair

  const topDeckCard = await getTopDeckCard(matchId);
  return {
    match,
    players,
    tankCards,
    drawPileCount,
    scorePileCounts,
    messages,
    topDeckCard,
  };
};
//draw the top card from the draw pile
type DrawResult = {
  drawnCardId: number;
  drawnCardColor: string;
  drawingPlayerId: number;
  newCurrentPlayerId: number;
  drawPileCount: number;
};

const drawCard = async (matchId: number, playerId: number): Promise<DrawResult> => {
  return db.tx(async (t) => {
    const match = await t.oneOrNone<Match>(
      `SELECT * FROM matches WHERE id = $1 AND status = 'active'`,
      [matchId],
    );

    if (!match) {
      throw new Error("Match not found or not active");
    }

    const players = await t.any<PlayerRow>(
      `SELECT * FROM players WHERE match_id = $1 ORDER BY turn_order ASC`,
      [matchId],
    );

    const nextPlayerId = advanceTurn(players, match.current_player_id, playerId);

    const topCard = await t.oneOrNone<{ card_id: number; actual_color: string }>(
      `SELECT gc.card_id, c.actual_color
       FROM game_cards gc
       JOIN cards c ON c.id = gc.card_id
       WHERE gc.match_id = $1 AND gc.status = 'draw_pile'
       ORDER BY gc.pile_position ASC
       LIMIT 1`,
      [matchId],
    );

    if (!topCard) {
      throw new Error("No cards left in draw pile");
    }

    const { count: tankSize } = await t.one<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM game_cards
       WHERE match_id = $1 AND player_id = $2 AND status = 'tank'`,
      [matchId, playerId],
    );

    await t.none(
      `UPDATE game_cards
       SET status = 'tank', player_id = $1, pile_position = $2, updated_at = NOW()
       WHERE match_id = $3 AND card_id = $4`,
      [playerId, tankSize + 1, matchId, topCard.card_id],
    );

    await t.none(`UPDATE matches SET current_player_id = $1 WHERE id = $2`, [
      nextPlayerId,
      matchId,
    ]);

    const { count: remaining } = await t.one<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM game_cards
       WHERE match_id = $1 AND status = 'draw_pile'`,
      [matchId],
    );

    return {
      drawnCardId: topCard.card_id,
      drawnCardColor: topCard.actual_color,
      drawingPlayerId: playerId,
      newCurrentPlayerId: nextPlayerId,
      drawPileCount: remaining,
    };
  });
};

const getScorePileCounts = async (matchId: number): Promise<ScorePileCount[]> => {
  return db.any<ScorePileCount>(
    `SELECT player_id, COUNT(*)::int AS score
     FROM game_cards
     WHERE match_id = $1 AND status = 'scored'
     GROUP BY player_id`,
    [matchId],
  );
};

// Win thresholds
const WIN_SCORE_2P = 15;
const WIN_SCORE_MP = 10;

// Check if anyone has won and mark match finished
const checkAndFinalizeWin = async (
  t: import("pg-promise").ITask<object>,
  matchId: number,
  players: PlayerRow[],
): Promise<number | null> => {
  const winScore = players.length === 2 ? WIN_SCORE_2P : WIN_SCORE_MP;

  const scores = await t.any<ScorePileCount>(
    `SELECT player_id, COUNT(*)::int AS score
     FROM game_cards
     WHERE match_id = $1 AND status = 'scored'
     GROUP BY player_id`,
    [matchId],
  );

  const winner = scores.find((s) => s.score >= winScore);
  if (winner) {
    await t.none(
      `UPDATE matches SET status = 'finished', winner_player_id = $1, finished_at = NOW() WHERE id = $2`,
      [winner.player_id, matchId],
    );
    return winner.player_id;
  }

  // If draw pile is empty, most scored cards wins
  const { count: remaining } = await t.one<{ count: number }>(
    `SELECT COUNT(*)::int AS count FROM game_cards WHERE match_id = $1 AND status = 'draw_pile'`,
    [matchId],
  );

  if (remaining === 0) {
    const topScore = scores.reduce((best, s) => (s.score > best.score ? s : best), {
      player_id: players[0]?.id ?? 0,
      score: 0,
    });
    await t.none(
      `UPDATE matches SET status = 'finished', winner_player_id = $1, finished_at = NOW() WHERE id = $2`,
      [topScore.player_id, matchId],
    );
    return topScore.player_id;
  }

  return null;
};

// Shared return type for score and steal actions
type ActionResult = {
  drawnCardId: number;
  drawnCardColor: string;
  matched: boolean;
  scoredCardIds: number[];
  affectedPlayerId: number;
  newCurrentPlayerId: number;
  winnerId: number | null;
};

// Score action: draw a card, match against own tank, score or add to tank
const scoreAction = async (matchId: number, playerId: number): Promise<ActionResult> => {
  return db.tx(async (t) => {
    const match = await t.oneOrNone<Match>(
      `SELECT * FROM matches WHERE id = $1 AND status = 'active'`,
      [matchId],
    );
    if (!match) throw new Error("Match not found or not active");
    if (match.current_player_id !== playerId) throw new Error("Not your turn");

    const topCard = await t.oneOrNone<{ card_id: number; actual_color: string }>(
      `SELECT gc.card_id, c.actual_color
       FROM game_cards gc
       JOIN cards c ON c.id = gc.card_id
       WHERE gc.match_id = $1 AND gc.status = 'draw_pile'
       ORDER BY gc.pile_position ASC
       LIMIT 1`,
      [matchId],
    );
    if (!topCard) throw new Error("No cards left in draw pile");

    // Find matching cards in own tank
    const matchingCards = await t.any<{ card_id: number }>(
      `SELECT gc.card_id
       FROM game_cards gc
       JOIN cards c ON c.id = gc.card_id
       WHERE gc.match_id = $1
         AND gc.player_id = $2
         AND gc.status = 'tank'
         AND c.actual_color = $3`,
      [matchId, playerId, topCard.actual_color],
    );

    const scoredCardIds: number[] = [];

    if (matchingCards.length > 0) {
      // Match: move drawn card + matching tank cards to scored
      const allToScore = [topCard.card_id, ...matchingCards.map((c) => c.card_id)];
      for (const cardId of allToScore) {
        await t.none(
          `UPDATE game_cards
           SET status = 'scored', player_id = $1, updated_at = NOW()
           WHERE match_id = $2 AND card_id = $3`,
          [playerId, matchId, cardId],
        );
        scoredCardIds.push(cardId);
      }
    } else {
      // No match: add drawn card to own tank
      const { count: tankSize } = await t.one<{ count: number }>(
        `SELECT COUNT(*)::int AS count FROM game_cards
         WHERE match_id = $1 AND player_id = $2 AND status = 'tank'`,
        [matchId, playerId],
      );
      await t.none(
        `UPDATE game_cards
         SET status = 'tank', player_id = $1, pile_position = $2, updated_at = NOW()
         WHERE match_id = $3 AND card_id = $4`,
        [playerId, tankSize + 1, matchId, topCard.card_id],
      );
    }

    const players = await t.any<PlayerRow>(
      `SELECT * FROM players WHERE match_id = $1 ORDER BY turn_order ASC`,
      [matchId],
    );
    const nextPlayerId = advanceTurn(players, match.current_player_id, playerId);
    await t.none(`UPDATE matches SET current_player_id = $1 WHERE id = $2`, [
      nextPlayerId,
      matchId,
    ]);

    const winnerId = await checkAndFinalizeWin(t, matchId, players);

    return {
      drawnCardId: topCard.card_id,
      drawnCardColor: topCard.actual_color,
      matched: matchingCards.length > 0,
      scoredCardIds,
      affectedPlayerId: playerId,
      newCurrentPlayerId: nextPlayerId,
      winnerId,
    };
  });
};

// Helper: move cards into a player's tank
const moveCardsToTank = async (
  t: import("pg-promise").ITask<object>,
  matchId: number,
  playerId: number,
  cardIds: number[],
  startPosition: number,
): Promise<void> => {
  let position = startPosition;
  for (const cardId of cardIds) {
    await t.none(
      `UPDATE game_cards
       SET status = 'tank', player_id = $1, pile_position = $2, updated_at = NOW()
       WHERE match_id = $3 AND card_id = $4`,
      [playerId, position, matchId, cardId],
    );
    position++;
  }
};

// Steal action: draw a card, match against target's tank, steal or add to own tank
const stealAction = async (
  matchId: number,
  playerId: number,
  targetPlayerId: number,
): Promise<ActionResult> => {
  return db.tx(async (t) => {
    const match = await t.oneOrNone<Match>(
      `SELECT * FROM matches WHERE id = $1 AND status = 'active'`,
      [matchId],
    );
    if (!match) throw new Error("Match not found or not active");
    if (match.current_player_id !== playerId) throw new Error("Not your turn");
    if (playerId === targetPlayerId) throw new Error("Cannot steal from yourself");

    const { count: targetTankSize } = await t.one<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM game_cards
       WHERE match_id = $1 AND player_id = $2 AND status = 'tank'`,
      [matchId, targetPlayerId],
    );
    if (targetTankSize === 0) throw new Error("Target player has no cards in their tank");

    const topCard = await t.oneOrNone<{ card_id: number; actual_color: string }>(
      `SELECT gc.card_id, c.actual_color
       FROM game_cards gc
       JOIN cards c ON c.id = gc.card_id
       WHERE gc.match_id = $1 AND gc.status = 'draw_pile'
       ORDER BY gc.pile_position ASC
       LIMIT 1`,
      [matchId],
    );
    if (!topCard) throw new Error("No cards left in draw pile");

    const matchingCards = await t.any<{ card_id: number }>(
      `SELECT gc.card_id
       FROM game_cards gc
       JOIN cards c ON c.id = gc.card_id
       WHERE gc.match_id = $1
         AND gc.player_id = $2
         AND gc.status = 'tank'
         AND c.actual_color = $3`,
      [matchId, targetPlayerId, topCard.actual_color],
    );

    const { count: myTankSize } = await t.one<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM game_cards
       WHERE match_id = $1 AND player_id = $2 AND status = 'tank'`,
      [matchId, playerId],
    );

    const stolenCardIds: number[] = [];

    if (matchingCards.length > 0) {
      const allToSteal = [topCard.card_id, ...matchingCards.map((c) => c.card_id)];
      await moveCardsToTank(t, matchId, playerId, allToSteal, myTankSize + 1);
      stolenCardIds.push(...allToSteal);
    } else {
      await moveCardsToTank(t, matchId, targetPlayerId, [topCard.card_id], targetTankSize + 1);
    }

    const players = await t.any<PlayerRow>(
      `SELECT * FROM players WHERE match_id = $1 ORDER BY turn_order ASC`,
      [matchId],
    );
    const nextPlayerId = advanceTurn(players, match.current_player_id, playerId);
    await t.none(`UPDATE matches SET current_player_id = $1 WHERE id = $2`, [
      nextPlayerId,
      matchId,
    ]);

    const winnerId = await checkAndFinalizeWin(t, matchId, players);

    return {
      drawnCardId: topCard.card_id,
      drawnCardColor: topCard.actual_color,
      matched: matchingCards.length > 0,
      scoredCardIds: stolenCardIds,
      affectedPlayerId: matchingCards.length > 0 ? playerId : targetPlayerId,
      newCurrentPlayerId: nextPlayerId,
      winnerId,
    };
  });
};

export default {
  getWaitingMatches,
  createMatch,
  getMatchById,
  addPlayerToMatch,
  getPlayerCountForMatch,
  userAlreadyInMatch,
  getPlayersForMatch,
  getDeckCards,
  startMatch,
  drawCard,
  getGameState,
  getScorePileCounts,
  scoreAction,
  stealAction,
  removePlayerFromMatch,
};
