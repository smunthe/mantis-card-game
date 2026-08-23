import { Router, Request, Response } from "express";
import isAuthenticated from "../middleware/isAuthenticated.js";

const router = Router();

interface SseClient {
  res: Response;
  keepAlive: NodeJS.Timeout;
}

// Map of channel name -> set of SSE clients
const channels = new Map<string, Set<SseClient>>();

const removeClient = (channel: string, client: SseClient): void => {
  clearInterval(client.keepAlive);
  channels.get(channel)?.delete(client);
  if (channels.get(channel)?.size === 0) {
    channels.delete(channel);
  }
};

// Send an event to all subscribers on a channel
export function broadcast(channel: string, event: string, data: unknown): void {
  const subscribers = channels.get(channel);
  if (!subscribers) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of subscribers) {
    try {
      client.res.write(payload);
    } catch {
      removeClient(channel, client);
    }
  }
}

router.get("/", isAuthenticated, (req: Request, res: Response): void => {
  const channel = typeof req.query["channel"] === "string" ? req.query["channel"] : "lobby";

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  // Ping every 25s to keep the connection alive on Render
  const keepAlive: NodeJS.Timeout = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      removeClient(channel, client);
    }
  }, 25000);

  const client: SseClient = { res, keepAlive };

  if (!channels.has(channel)) {
    channels.set(channel, new Set());
  }
  channels.get(channel)?.add(client);

  res.write(`retry: 3000\nevent: connected\ndata: ${JSON.stringify({ channel })}\n\n`);

  req.on("close", () => {
    removeClient(channel, client);
  });
});

export default router;
