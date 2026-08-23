import { Router, type Request, type Response } from "express";
import db from "../db/connection.js";

const router = Router();

type MatchRow = {
  match_id: string;
  status: string;
  created_at: Date;
};

router.post("/db", async (_req: Request, res: Response): Promise<void> => {
  try {
    const insertedMatch = await db.one<MatchRow>(
      `INSERT INTO matches (status)
       VALUES ($1)
       RETURNING match_id, status, created_at`,
      ["waiting"],
    );

    res.status(201).json({
      message: "Test match created successfully",
      match: insertedMatch,
    });
  } catch {
    res.status(500).json({
      status: "error",
      message: "Failed to create test match",
    });
  }
});

router.get("/db/:id", async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id;

    const match = await db.oneOrNone<MatchRow>(
      `SELECT match_id, status, created_at
       FROM matches
       WHERE match_id = $1`,
      [id],
    );

    if (!match) {
      res.status(404).json({
        status: "error",
        message: "Match not found",
      });
      return;
    }

    res.json({
      message: "Test match fetched successfully",
      match,
    });
  } catch {
    res.status(500).json({
      status: "error",
      message: "Failed to fetch test match",
    });
  }
});

export default router;
