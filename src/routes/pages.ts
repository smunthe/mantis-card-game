import { Router, type Request, type Response } from "express";
import isAuthenticated from "../middleware/isAuthenticated.js";
import Matches from "../db/matches.js";

const router = Router();

router.get("/login", (_req: Request, res: Response): void => {
  res.render("auth/login", {
    title: "Login",
    error: undefined,
  });
});

router.get("/register", (_req: Request, res: Response): void => {
  res.render("auth/register", {
    title: "Register",
    error: undefined,
  });
});

// isAuthenticated runs before the handler — if the user isn't logged in, it stops here.
router.get("/lobby", isAuthenticated, (req: Request, res: Response): void => {
  // This stays simple for now so auth middleware can be layered on later.
  res.render("lobby", {
    title: "Lobby",
    user: req.session.user,
  });
});

router.get("/game/:matchId", isAuthenticated, async (req: Request, res: Response) => {
  const matchId = Number(req.params["matchId"]);
  const userId = (req.session as unknown as { user: { id: number } }).user.id;
  const players = await Matches.getPlayersForMatch(matchId);
  const player = players.find((p) => p.user_id === userId);

  if (!player) {
    res.redirect("/lobby");
    return;
  }

  res.render("game-lobby", {
    title: `Lobby #${String(matchId)}`,
    matchId,
    playerId: player.id,
    playerCount: players.length,
  });
});

router.get("/game/:matchId/play", isAuthenticated, async (req: Request, res: Response) => {
  const matchId = Number(req.params["matchId"]);
  const userId = req.session.user?.id;

  if (!userId) {
    res.redirect("/login");
    return;
  }

  const players = await Matches.getPlayersForMatch(matchId);
  const player = players.find((p) => p.user_id === userId);

  if (!player) {
    res.redirect("/lobby");
    return;
  }

  res.render("game", {
    title: `Mantis — Game #${String(matchId)}`,
    matchId,
    playerId: player.id,
  });
});

export default router;
