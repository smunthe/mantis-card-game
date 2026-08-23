import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import express, { type NextFunction, type Request, type Response } from "express";

process.env.DATABASE_URL ??= "postgres://localhost/test";

type MatchesModule = typeof import("../src/db/matches.js").default;
type ApiGameRoutesModule = typeof import("../src/routes/apiGame.js").default;

async function loadModules(): Promise<{
  Matches: MatchesModule;
  apiGameRoutes: ApiGameRoutesModule;
}> {
  const [{ default: Matches }, { default: apiGameRoutes }] = await Promise.all([
    import("../src/db/matches.js"),
    import("../src/routes/apiGame.js"),
  ]);

  return { Matches, apiGameRoutes };
}

function createTestServer(
  apiGameRoutes: ApiGameRoutesModule,
  userId = 1,
): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve) => {
    const app = express();

    app.use(express.json());
    app.use((req: Request, _res: Response, next: NextFunction) => {
      req.session = {
        user: {
          id: userId,
          email: "test@example.com",
          created_at: new Date(),
        },
        cookie: {} as Request["session"]["cookie"],
      };
      next();
    });

    app.use("/api/game", apiGameRoutes);

    const server = app.listen(0, () => {
      const address = server.address();

      if (!address || typeof address === "string") {
        throw new Error("Failed to get server address");
      }

      resolve({ server, port: address.port });
    });
  });
}

function makeRequest(
  port: number,
  path: string,
  method: "GET" | "POST",
): Promise<{ statusCode: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path,
        method,
      },
      (res) => {
        const chunks: string[] = [];

        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          chunks.push(chunk);
        });
        res.on("end", () => {
          resolve({
            statusCode: res.statusCode ?? 0,
            body: chunks.join(""),
          });
        });
      },
    );

    req.on("error", reject);
    req.end();
  });
}

test("draw route allows the active player and returns updated state", async () => {
  const { Matches, apiGameRoutes } = await loadModules();
  const originalMatches = { ...Matches };

  Matches.getPlayersForMatch = async () => [
    { id: 10, match_id: 1, user_id: 1, turn_order: 1, joined_at: new Date() },
    { id: 11, match_id: 1, user_id: 2, turn_order: 2, joined_at: new Date() },
  ];
  Matches.drawCard = async () => ({
    drawnCardId: 7,
    drawnCardColor: "red",
    drawingPlayerId: 10,
    newCurrentPlayerId: 11,
    drawPileCount: 12,
  });
  Matches.getGameState = async () => ({
    match: {
      id: 1,
      status: "active",
      current_player_id: 11,
      winner_player_id: null,
      created_at: new Date(),
      started_at: new Date(),
      finished_at: null,
    },
    players: [
      { id: 10, match_id: 1, user_id: 1, turn_order: 1, joined_at: new Date() },
      { id: 11, match_id: 1, user_id: 2, turn_order: 2, joined_at: new Date() },
    ],
    tankCards: [],
    drawPileCount: 12,
  });

  const { server, port } = await createTestServer(apiGameRoutes, 1);

  try {
    const response = await makeRequest(port, "/api/game/1/draw", "POST");
    const body = JSON.parse(response.body) as {
      message: string;
      result: { newCurrentPlayerId: number };
      state: { match: { current_player_id: number } | null };
    };

    assert.equal(response.statusCode, 200);
    assert.equal(body.message, "Card drawn successfully.");
    assert.equal(body.result.newCurrentPlayerId, 11);
    assert.equal(body.state.match?.current_player_id, 11);
  } finally {
    Object.assign(Matches, originalMatches);
    server.close();
  }
});

test("draw route rejects out-of-turn actions with a clear error", async () => {
  const { Matches, apiGameRoutes } = await loadModules();
  const originalMatches = { ...Matches };

  Matches.getPlayersForMatch = async () => [
    { id: 10, match_id: 1, user_id: 1, turn_order: 1, joined_at: new Date() },
    { id: 11, match_id: 1, user_id: 2, turn_order: 2, joined_at: new Date() },
  ];
  Matches.drawCard = async () => {
    throw new Error("Not your turn");
  };

  const { server, port } = await createTestServer(apiGameRoutes, 1);

  try {
    const response = await makeRequest(port, "/api/game/1/draw", "POST");
    const body = JSON.parse(response.body) as { error: string };

    assert.equal(response.statusCode, 403);
    assert.equal(body.error, "It is not your turn.");
  } finally {
    Object.assign(Matches, originalMatches);
    server.close();
  }
});
