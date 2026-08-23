import { Request, Response, NextFunction } from "express";

// Middleware to protect routes that require a logged-in user.
function isAuthenticated(req: Request, res: Response, next: NextFunction): void {
  const session = Reflect.get(req, "session") as Request["session"] | undefined;

  // If the session has a user, they're logged in — let them through.
  if (session && session.user) {
    next();
    return;
  }

  // No session found, redirect to login instead of returning a raw 401.
  res.redirect("/login");
}

export default isAuthenticated;
