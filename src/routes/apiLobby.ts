import { Router, type Request, type Response } from "express";
import Matches from "../db/matches.js";
import isAuthenticated from "../middleware/isAuthenticated.js";
import { broadcast } from "./apiSSE.js";
import { buildInitialGameState } from "../game/startGame.js";
import db from "../db/connection.js";

const router = Router();

router.get("/", isAuthenticated, async (_req: Request, res: Response) => {
  try {
    const lobbies = await Matches.getWaitingMatches();
    res.json(lobbies);
  } catch (error) {
    const dbError = error as { code?: string };

    if (dbError.code === "42P01") {
      res.json([]);
      return;
    }

    console.error("Error fetching lobbies:", error);
    res.status(500).json({ error: "Failed to load lobbies." });
  }
});

router.post("/create", isAuthenticated, async (req: Request, res: Response): Promise<void> => {
  const userId = req.session.user?.id;

  if (!userId) {
    res.status(401).json({ error: "Not authenticated." });
    return;
  }

  try {
    const match = await Matches.createMatch();

    await Matches.addPlayerToMatch(match.id, userId, 1);

    broadcast("lobby", "lobby-updated", {
      type: "created",
      matchId: match.id,
    });

    res.status(201).json({
      message: "Lobby created successfully.",
      match,
    });
  } catch (error) {
    console.error("Error creating lobby:", error);
    res.status(500).json({ error: "Failed to create lobby." });
  }
});

router.post(
  "/:matchId/join",
  isAuthenticated,
  async (req: Request, res: Response): Promise<void> => {
    const matchId = Number(req.params["matchId"]);
    const userId = req.session.user?.id;

    if (!userId) {
      res.status(401).json({ error: "Not authenticated." });
      return;
    }

    if (!Number.isInteger(matchId) || matchId <= 0) {
      res.status(400).json({ error: "A valid match id is required." });
      return;
    }

    try {
      const match = await Matches.getMatchById(matchId);

      if (!match) {
        res.status(404).json({ error: "Match not found." });
        return;
      }

      if (match.status !== "waiting") {
        res.status(409).json({ error: "This game has already started." });
        return;
      }

      const existingPlayer = await Matches.userAlreadyInMatch(matchId, userId);

      if (existingPlayer) {
        res.json({
          message: "Already joined.",
          matchId,
        });
        return;
      }

      const playerCount = await Matches.getPlayerCountForMatch(matchId);

      if (playerCount >= 10) {
        res.status(409).json({ error: "This lobby is full." });
        return;
      }

      await Matches.addPlayerToMatch(matchId, userId, playerCount + 1);

      broadcast("lobby", "lobby-updated", {
        type: "joined",
        matchId,
      });

      broadcast(`match-${String(matchId)}`, "player-joined", {
        matchId,
        playerCount: playerCount + 1,
      });

      res.json({
        message: "Joined lobby successfully.",
        matchId,
      });
    } catch (error) {
      console.error("Error joining lobby:", error);
      res.status(500).json({ error: "Failed to join lobby." });
    }
  },
);

router.post(
  "/:matchId/leave",
  isAuthenticated,
  async (req: Request, res: Response): Promise<void> => {
    const matchId = Number(req.params["matchId"]);
    const userId = req.session.user?.id;

    if (!userId) {
      res.status(401).json({ error: "Not authenticated." });
      return;
    }

    if (!Number.isInteger(matchId) || matchId <= 0) {
      res.status(400).json({ error: "A valid match id is required." });
      return;
    }

    try {
      const match = await Matches.getMatchById(matchId);

      if (!match) {
        res.status(404).json({ error: "Match not found." });
        return;
      }

      const players = await Matches.getPlayersForMatch(matchId);

      const leavingPlayer = players.find((p) => p.user_id === userId);
      if (!leavingPlayer) {
        res.status(403).json({ error: "You are not in this match." });
        return;
      }

      if (match.status === "active") {
        if (players.length === 2) {
          const winner = players.find((p) => p.id !== leavingPlayer.id);

          if (winner) {
            await db.none(
              `UPDATE matches SET winner_player_id = $1, status = 'finished', finished_at = NOW() WHERE id = $2`,
              [winner.id, matchId],
            );
            broadcast("lobby", "lobby-updated", {
              type: "ended",
              matchId,
            });
            broadcast(`match-${String(matchId)}`, "game-ended", {
              matchId,
              winnerPlayerId: winner.id,
            });
          }
        } else {
          if (match.current_player_id === leavingPlayer.id) {
            const remainingPlayer = players.filter((p) => p.id !== leavingPlayer.id);

            const nextPlayer = remainingPlayer[0];

            await db.none(`UPDATE matches SET current_player_id = $1 WHERE id = $2`, [
              nextPlayer?.id,
              matchId,
            ]);
          }
        }
      }

      await Matches.removePlayerFromMatch(matchId, userId);

      broadcast("lobby", "lobby-updated", {
        type: "left",
        matchId,
      });

      broadcast(`match-${String(matchId)}`, "player-left", {
        matchId,
      });

      res.json({
        message: "Left lobby successfully.",
        matchId,
      });
      return;
    } catch (error) {
      console.error("Error leaving lobby:", error);
      res.status(500).json({ error: "Failed to leave lobby." });
    }
  },
);

router.post("/:matchId/start", isAuthenticated, async (req: Request, res: Response) => {
  const matchId = Number(req.params["matchId"]);

  if (!Number.isInteger(matchId) || matchId <= 0) {
    res.status(400).json({ error: "A valid match id is required." });
    return;
  }

  try {
    const match = await Matches.getMatchById(matchId);

    if (!match) {
      res.status(404).json({ error: "Match not found." });
      return;
    }

    if (match.status !== "waiting") {
      res.status(409).json({ error: "This match has already started." });
      return;
    }

    const players = await Matches.getPlayersForMatch(matchId);

    if (players.length < 2) {
      res.status(400).json({ error: "At least 2 players must join before the game can start." });
      return;
    }

    const cards = await Matches.getDeckCards();
    const initialGameState = buildInitialGameState(cards, players);

    await Matches.startMatch(
      matchId,
      initialGameState.currentPlayerId,
      initialGameState.assignments,
    );

    broadcast("lobby", "lobby-updated", {
      type: "started",
      matchId,
    });
    broadcast(`match-${String(matchId)}`, "game-started", {
      matchId,
      currentPlayerId: initialGameState.currentPlayerId,
      dealtCardsPerPlayer: initialGameState.dealtCardsPerPlayer,
      drawPileCount: initialGameState.drawPileCount,
    });

    res.json({
      message: "Game started successfully.",
      matchId,
      currentPlayerId: initialGameState.currentPlayerId,
      dealtCardsPerPlayer: initialGameState.dealtCardsPerPlayer,
      drawPileCount: initialGameState.drawPileCount,
    });
  } catch (error) {
    const dbError = error as { code?: string };

    if (dbError.code === "42P01") {
      res.status(500).json({ error: "Game tables are not ready yet. Run migrations first." });
      return;
    }

    console.error("Error starting game:", error);
    res.status(500).json({ error: "Failed to start game." });
  }
});

export default router;
