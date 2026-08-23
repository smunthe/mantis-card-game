import { Router, type Request, type Response } from "express";

const router = Router();

router.get("/", (_req: Request, res: Response): void => {
  res.render("home", {
    title: "Mantis",
  });
});

export default router;
