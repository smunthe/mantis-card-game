import { Router, type Request, type Response } from "express";
import db from "../db/connection.js";
import Matches from "../db/matches.js";
import isAuthenticated from "../middleware/isAuthenticated.js";
import { broadcast } from "./apiSSE.js";

const router = Router();
type GameState = Awaited<ReturnType<typeof Matches.getGameState>>;
type MessageInsertRow = {
  id: number;
  match_id: number;
  player_id: number;
  content: string;
  sent_at: Date;
};

// Helper: get authenticated player for a match
const getPlayer = async (
  matchId: number,
  userId: number,
): Promise<{
  id: number;
  user_id: number;
  turn_order: number;
  match_id: number;
  joined_at: Date;
} | null> => {
  const players = await Matches.getPlayersForMatch(matchId);
  return players.find((p) => p.user_id === userId) ?? null;
};

// Helper: broadcast updated game state after an action
const broadcastState = async (
  matchId: number,
  type: string,
  result: unknown,
): Promise<GameState> => {
  const state = await Matches.getGameState(matchId);
  broadcast(`match-${String(matchId)}`, "game-state-updated", { type, result, state });
  return state;
};

// Helper: handle steal errors
const handleStealError = (err: Error, res: Response): boolean => {
  if (err.message === "Not your turn") {
    res.status(403).json({ error: "It is not your turn." });
    return true;
  }
  if (err.message === "Cannot steal from yourself") {
    res.status(400).json({ error: "You cannot steal from yourself." });
    return true;
  }
  if (err.message === "Target player has no cards in their tank") {
    res.status(400).json({ error: "That player has no cards in their tank." });
    return true;
  }
  if (err.message === "No cards left in draw pile") {
    res.status(400).json({ error: "No cards left in the draw pile." });
    return true;
  }
  return false;
};

// GET /api/game/:matchId/state — full game state for rendering
router.get("/:matchId/state", isAuthenticated, async (req: Request, res: Response) => {
  const matchId = Number(req.params["matchId"]);
  if (!Number.isInteger(matchId) || matchId <= 0) {
    res.status(400).json({ error: "A valid match id is required." });
    return;
  }
  try {
    const userId = (req.session as { user?: { id: number } }).user?.id;
    if (!userId) {
      res.status(401).json({ error: "Not authenticated." });
      return;
    }

    const player = await getPlayer(matchId, userId);
    if (!player) {
      res.status(403).json({ error: "You are not in this match." });
      return;
    }

    const state = await Matches.getGameState(matchId);
    res.json(state);
  } catch (error) {
    console.error("Error fetching game state:", error);
    res.status(500).json({ error: "Failed to fetch game state." });
  }
});

// POST /api/game/:matchId/draw — draw the top card from the draw pile
router.post("/:matchId/draw", isAuthenticated, async (req: Request, res: Response) => {
  const matchId = Number(req.params["matchId"]);
  if (!Number.isInteger(matchId) || matchId <= 0) {
    res.status(400).json({ error: "A valid match id is required." });
    return;
  }
  const userId = (req.session as { user?: { id: number } }).user?.id;
  if (!userId) {
    res.status(401).json({ error: "Not authenticated." });
    return;
  }
  try {
    const player = await getPlayer(matchId, userId);
    if (!player) {
      res.status(403).json({ error: "You are not in this match." });
      return;
    }
    const result = await Matches.drawCard(matchId, player.id);
    const state = await broadcastState(matchId, "card-drawn", result);
    res.json({ message: "Card drawn successfully.", result, state });
  } catch (error) {
    const err = error as Error;
    if (err.message === "Not your turn") {
      res.status(403).json({ error: "It is not your turn." });
      return;
    }
    if (err.message === "No cards left in draw pile") {
      res.status(400).json({ error: "No cards left in the draw pile." });
      return;
    }
    console.error("Error drawing card:", error);
    res.status(500).json({ error: "Failed to draw card." });
  }
});

// POST /api/game/:matchId/score — score action
router.post("/:matchId/score", isAuthenticated, async (req: Request, res: Response) => {
  const matchId = Number(req.params["matchId"]);
  const userId = (req.session as { user?: { id: number } }).user?.id;
  if (!userId) {
    res.status(401).json({ error: "Not authenticated." });
    return;
  }
  try {
    const player = await getPlayer(matchId, userId);
    if (!player) {
      res.status(403).json({ error: "You are not in this match." });
      return;
    }
    const result = await Matches.scoreAction(matchId, player.id);
    const state = await broadcastState(matchId, "scored", result);
    res.json({ message: "Score action completed.", result, state });
  } catch (error) {
    const err = error as Error;
    if (err.message === "Not your turn") {
      res.status(403).json({ error: "It is not your turn." });
      return;
    }
    if (err.message === "No cards left in draw pile") {
      res.status(400).json({ error: "No cards left in the draw pile." });
      return;
    }
    console.error("Error in score action:", error);
    res.status(500).json({ error: "Failed to perform score action." });
  }
});

// POST /api/game/:matchId/steal — steal action
router.post("/:matchId/steal", isAuthenticated, async (req: Request, res: Response) => {
  const matchId = Number(req.params["matchId"]);
  const userId = (req.session as { user?: { id: number } }).user?.id;
  if (!userId) {
    res.status(401).json({ error: "Not authenticated." });
    return;
  }
  const body = req.body as { targetPlayerId?: unknown };
  const targetPlayerId = Number(body.targetPlayerId);
  if (!Number.isInteger(targetPlayerId) || targetPlayerId <= 0) {
    res.status(400).json({ error: "A valid targetPlayerId is required." });
    return;
  }
  try {
    const player = await getPlayer(matchId, userId);
    if (!player) {
      res.status(403).json({ error: "You are not in this match." });
      return;
    }
    const result = await Matches.stealAction(matchId, player.id, targetPlayerId);
    const state = await broadcastState(matchId, "stolen", result);
    res.json({ message: "Steal action completed.", result, state });
  } catch (error) {
    const err = error as Error;
    if (!handleStealError(err, res)) {
      console.error("Error in steal action:", error);
      res.status(500).json({ error: "Failed to perform steal action." });
    }
  }
});

router.post("/:matchId/messages", isAuthenticated, async (req: Request, res: Response) => {
  const matchId = Number(req.params.matchId);
  const userId = req.session.user?.id;

  const { content } = req.body as { content?: string };
  if (!Number.isInteger(matchId) || matchId <= 0) {
    res.status(400).json({ error: "A valid match id is required." });
    return;
  }

  if (!userId) {
    res.status(401).json({ error: "Not authenticated." });
    return;
  }

  const trimmedContent = content?.trim() ?? "";

  if (trimmedContent.length === 0) {
    res.status(400).json({ error: "Message content is required." });
    return;
  }

  if (trimmedContent.length > 300) {
    res.status(400).json({ error: "Messages must be 300 characters or fewer." });
    return;
  }

  try {
    const player = await Matches.userAlreadyInMatch(matchId, userId);
    if (!player) {
      res.status(403).json({ error: "You are not in this match." });
      return;
    }

    const message = await db.one<MessageInsertRow>(
      `INSERT INTO messages (match_id, player_id, content) VALUES ($1, $2, $3) RETURNING id, match_id, player_id, content, sent_at`,
      [matchId, player.id, trimmedContent],
    );

    broadcast(`match-${String(matchId)}`, "chat-message", {
      playerId: message.player_id,
      content: message.content,
      sent_at: message.sent_at,
    });

    res.json({ message });
  } catch (error) {
    console.error("Error sending chat message:", error);

    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to send message.",
      code:
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code: unknown }).code)
          : undefined,
    });
  }
});

export default router;
