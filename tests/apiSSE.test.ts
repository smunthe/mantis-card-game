import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express, { type Request, type Response, type NextFunction } from "express";
import apiSseRoutes, { broadcast } from "../src/routes/apiSSE.js";

function createTestServer(): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve) => {
    const app = express();

    app.use((req: Request, _res: Response, next: NextFunction) => {
      req.session = {
        user: {
          id: 1,
          email: "test@example.com",
          created_at: new Date(),
        },
        cookie: {} as Request["session"]["cookie"],
      };
      next();
    });

    app.use("/api/sse", apiSseRoutes);

    const server = app.listen(0, () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        throw new Error("Failed to get server address");
      }

      resolve({ server, port: address.port });
    });
  });
}

function openSseConnection(
  port: number,
  channel = "lobby",
): Promise<{
  req: http.ClientRequest;
  res: http.IncomingMessage;
  chunks: string[];
}> {
  return new Promise((resolve, reject) => {
    const chunks: string[] = [];

    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: `/api/sse?channel=${encodeURIComponent(channel)}`,
        method: "GET",
      },
      (res) => {
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          chunks.push(chunk);
        });
        resolve({ req, res, chunks });
      },
    );

    req.on("error", reject);
    req.end();
  });
}

test("SSE endpoint returns text/event-stream headers", async () => {
  const { server, port } = await createTestServer();

  try {
    const { req, res } = await openSseConnection(port);

    assert.equal(res.statusCode, 200);
    assert.match(String(res.headers["content-type"]), /text\/event-stream/);
    assert.match(String(res.headers["cache-control"]), /no-cache/i);
    assert.match(String(res.headers["connection"]), /keep-alive/i);

    req.destroy();
    res.destroy();
  } finally {
    server.close();
  }
});

test("SSE connection stays open", async () => {
  const { server, port } = await createTestServer();

  try {
    const { req, res } = await openSseConnection(port);

    await new Promise((resolve) => setTimeout(resolve, 150));

    assert.equal(res.complete, false);

    req.destroy();
    res.destroy();
  } finally {
    server.close();
  }
});

test("events broadcast correctly to a subscribed channel", async () => {
  const { server, port } = await createTestServer();

  try {
    const client = await openSseConnection(port, "lobby");

    await new Promise((resolve) => setTimeout(resolve, 50));

    broadcast("lobby", "lobby-updated", {
      type: "created",
      matchId: 1,
    });

    await new Promise((resolve) => setTimeout(resolve, 100));

    const text = client.chunks.join("");
    assert.match(text, /event: lobby-updated/);
    assert.match(text, /"matchId":1/);

    client.req.destroy();
    client.res.destroy();
  } finally {
    server.close();
  }
});

test("multiple clients on the same channel receive updates", async () => {
  const { server, port } = await createTestServer();

  try {
    const clientA = await openSseConnection(port, "lobby");
    const clientB = await openSseConnection(port, "lobby");

    await new Promise((resolve) => setTimeout(resolve, 50));

    broadcast("lobby", "lobby-updated", {
      type: "created",
      matchId: 2,
    });

    await new Promise((resolve) => setTimeout(resolve, 100));

    const textA = clientA.chunks.join("");
    const textB = clientB.chunks.join("");

    assert.match(textA, /event: lobby-updated/);
    assert.match(textB, /event: lobby-updated/);
    assert.match(textA, /"matchId":2/);
    assert.match(textB, /"matchId":2/);

    clientA.req.destroy();
    clientA.res.destroy();
    clientB.req.destroy();
    clientB.res.destroy();
  } finally {
    server.close();
  }
});

test("clients on other channels do not receive the event", async () => {
  const { server, port } = await createTestServer();

  try {
    const lobbyClient = await openSseConnection(port, "lobby");
    const otherClient = await openSseConnection(port, "other-room");

    await new Promise((resolve) => setTimeout(resolve, 50));

    broadcast("lobby", "lobby-updated", {
      type: "created",
      matchId: 3,
    });

    await new Promise((resolve) => setTimeout(resolve, 100));

    const lobbyText = lobbyClient.chunks.join("");
    const otherText = otherClient.chunks.join("");

    assert.match(lobbyText, /event: lobby-updated/);
    assert.doesNotMatch(otherText, /event: lobby-updated/);

    lobbyClient.req.destroy();
    lobbyClient.res.destroy();
    otherClient.req.destroy();
    otherClient.res.destroy();
  } finally {
    server.close();
  }
});
