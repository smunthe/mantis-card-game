import "dotenv/config";
import connectLivereload from "connect-livereload";
import express from "express";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import path from "path";
import db from "./db/connection.js";
import clientRoutes from "./routes/client.js";
import apiLobbyRoutes from "./routes/apiLobby.js";
import homeRoutes from "./routes/home.js";
import healthRoutes from "./routes/health.js";
import dbTestRoutes from "./routes/dbtest.js";
import pageRoutes from "./routes/pages.js";
import authRoutes from "./routes/auth.js";
import apiSseRoutes from "./routes/apiSSE.js";
import apiGameRoutes from "./routes/apiGame.js";

if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET is not set in your .env file");
}

const app = express();
app.set("trust proxy", 1);
const PORT = process.env.PORT ?? "3000";
const isDevelopment = process.env.NODE_ENV !== "production";
// connect-pg-simple provides the store class used by express-session.
const PgStore = connectPgSimple(session);

app.set("view engine", "ejs");
app.set("views", path.join(path.resolve(), "views"));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(
  session({
    // Store sessions in Postgres so they survive server restarts.
    store: new PgStore({
      pgPromise: db,
    }),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 24 * 60 * 60 * 1000,
    },
  }),
);
// Disable the default static index so the home route can render an EJS view.
if (isDevelopment) {
  app.use(connectLivereload());
}

app.use(express.static(path.join(path.resolve(), "public"), { index: false }));

app.use((request, _response, next) => {
  console.log(`${new Date().toISOString()} ${request.method} ${request.path}`);
  next();
});

app.use("/", homeRoutes);
app.use("/", pageRoutes);
app.use("/api", clientRoutes);
app.use("/health", healthRoutes);
app.use("/test", dbTestRoutes);
app.use("/auth", authRoutes);
app.use("/api/lobby", apiLobbyRoutes);
app.use("/api/sse", apiSseRoutes);
app.use("/api/game", apiGameRoutes);

app.listen(PORT, () => {
  console.log(`Server running on localhost:${PORT}`);
});
