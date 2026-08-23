import { Router, type Request, type Response } from "express";
import db from "../db/connection.js";

const router = Router();

// Health check route
router.get("/db", async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await db.one<{ current_time: Date }>("SELECT NOW() AS current_time");
    res.json({
      status: "ok",
      db_time: result.current_time,
    });
  } catch (error) {
    // Log the error for debugging purposes
    console.error("Database health check failed:", error);
    res.status(500).json({ status: "error", message: "Database unreachable" });
  }
});

export default router;
