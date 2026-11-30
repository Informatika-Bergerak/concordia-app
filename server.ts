import "dotenv/config";
import { createServer, type IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import next from "next";
import { getToken } from "next-auth/jwt";
import { WebSocket, WebSocketServer } from "ws";
import { prisma } from "./src/lib/db";
import { SESSION_IDLE_MINUTES } from "./src/lib/auth/session-config";
import { subscribeForumEvents } from "./src/lib/realtime/forum-events";
import { subscribeEventUpdates } from "./src/lib/realtime/event-events";

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME ?? "localhost";
const port = Number(process.env.PORT ?? 3000);

const FORUM_WS_PATH = "/ws/forum";
const EVENT_WS_PATH = "/ws/events";
const HEARTBEAT_INTERVAL_MS = 25_000;

type HeartbeatSocket = WebSocket & { isAlive?: boolean };

async function authenticateUpgrade(req: IncomingMessage): Promise<number | null> {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;

  try {
    const cookieHeader = req.headers.cookie ?? "";
    const tokenReq = { headers: { cookie: cookieHeader } };
    const token =
      (await getToken({ req: tokenReq, secret, secureCookie: false })) ??
      (await getToken({ req: tokenReq, secret, secureCookie: true }));

    const userId = Number(token?.id);
    const sid = typeof token?.sid === "string" ? token.sid : "";
    if (!Number.isInteger(userId) || userId <= 0 || !sid) return null;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { isActive: true, activeSessionId: true, lastSeenAt: true },
    });

    if (!user || !user.isActive || user.activeSessionId !== sid) return null;

    const idleCutoff = new Date(Date.now() - SESSION_IDLE_MINUTES * 60 * 1000);
    if (!user.lastSeenAt || user.lastSeenAt < idleCutoff) return null;

    return userId;
  } catch (error) {
    console.error("[ws] Gagal memverifikasi sesi upgrade:", (error as Error).message);
    return null;
  }
}

function rejectUpgrade(socket: Duplex, statusLine: string) {
  socket.write(`HTTP/1.1 ${statusLine}\r\nConnection: close\r\n\r\n`);
  socket.destroy();
}

async function main() {
  const app = next({ dev, hostname, port });
  await app.prepare();

  const handle = app.getRequestHandler();
  const nextUpgradeHandler = app.getUpgradeHandler();

  const server = createServer((req, res) => {
    void handle(req, res);
  });

  const wss = new WebSocketServer({ noServer: true });
  const eventWss = new WebSocketServer({ noServer: true });

  const attachSocketHandlers = (ws: HeartbeatSocket) => {
    ws.isAlive = true;
    ws.on("pong", () => {
      ws.isAlive = true;
    });

    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "connected" }));
    }
  };

  wss.on("connection", attachSocketHandlers);
  eventWss.on("connection", attachSocketHandlers);

  const broadcast = (serverSet: Set<WebSocket>, payload: string) => {
    for (const client of serverSet) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  };

  const unsubscribeForum = subscribeForumEvents((event) => {
    if (wss.clients.size === 0) return;
    broadcast(wss.clients, JSON.stringify(event));
  });

  const unsubscribeEvents = subscribeEventUpdates((event) => {
    if (eventWss.clients.size === 0) return;
    broadcast(eventWss.clients, JSON.stringify(event));
  });

  const heartbeat = setInterval(() => {
    for (const client of [...wss.clients, ...eventWss.clients] as HeartbeatSocket[]) {
      if (client.isAlive === false) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
  }, HEARTBEAT_INTERVAL_MS);

  server.on("upgrade", (req, socket, head) => {
    const { pathname } = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

    if (pathname !== FORUM_WS_PATH && pathname !== EVENT_WS_PATH) {
      void nextUpgradeHandler(req, socket, head);
      return;
    }

    const targetWss = pathname === EVENT_WS_PATH ? eventWss : wss;
    void authenticateUpgrade(req).then((userId) => {
      if (!userId) {
        rejectUpgrade(socket, "401 Unauthorized");
        return;
      }

      targetWss.handleUpgrade(req, socket, head, (ws) => {
        targetWss.emit("connection", ws, req);
      });
    });
  });

  const shutdown = () => {
    clearInterval(heartbeat);
    unsubscribeForum();
    unsubscribeEvents();
    wss.close();
    eventWss.close();
    server.close(() => process.exit(0));
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  server.listen(port, hostname, () => {
    console.log(`> Ready on http://${hostname}:${port} (WebSocket: ${FORUM_WS_PATH}, ${EVENT_WS_PATH})`);
  });
}

main().catch((error) => {
  console.error("[server] Fatal startup error:", error);
  process.exit(1);
});
