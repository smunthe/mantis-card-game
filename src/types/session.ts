import "express-session";

declare module "express-session" {
  interface SessionData {
    // User info stored in the session after login.
    user?: {
      id: number;
      email: string;
      created_at: Date;
    };
  }
}
