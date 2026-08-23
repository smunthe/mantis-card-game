import { Router, type Request, type Response } from "express";

const router = Router();

router.get("/demo-card", (_request: Request, response: Response) => {
  response.json({
    heading: "CLIENT-SIDE FETCH DEMO READY",
    message:
      "This panel was loaded with fetch(), then rendered into the page by cloning a template element instead of building HTML strings.",
    nextSteps: [
      "The browser requested this data from the Express server without a full page reload.",
      "The updated content was inserted with DOM methods after the response came back.",
      "This gives the team a working pattern for the register, login, and lobby follow-up tasks.",
    ],
  });
});

export default router;
