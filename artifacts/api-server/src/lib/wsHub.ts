import type { Server as HttpServer, IncomingMessage } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { logger } from "./logger";
import { getSession } from "./auth";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

interface ClientEntry {
  userId: string;
  socket: WebSocket;
}

const clientsByUser = new Map<string, Set<WebSocket>>();

function addClient(userId: string, socket: WebSocket) {
  let set = clientsByUser.get(userId);
  if (!set) {
    set = new Set();
    clientsByUser.set(userId, set);
  }
  set.add(socket);
}

function removeClient(userId: string, socket: WebSocket) {
  const set = clientsByUser.get(userId);
  if (!set) return;
  set.delete(socket);
  if (set.size === 0) clientsByUser.delete(userId);
}

/**
 * Push an event to every connected socket belonging to the given user IDs.
 * Silently ignores users who have no live connection.
 */
export function publishToUsers(userIds: string[], event: unknown) {
  const data = JSON.stringify(event);
  for (const uid of userIds) {
    const set = clientsByUser.get(uid);
    if (!set) continue;
    for (const ws of set) {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(data);
        } catch (err) {
          logger.warn({ err }, "Failed to send WS event");
        }
      }
    }
  }
}

async function authenticateUpgrade(
  req: IncomingMessage,
): Promise<string | null> {
  // Accept auth via either ?sid=... query param or Cookie header (sid=...).
  const url = new URL(req.url ?? "/", "http://localhost");
  let sid = url.searchParams.get("sid") ?? null;
  if (!sid) {
    const cookieHeader = req.headers.cookie ?? "";
    const match = cookieHeader.match(/(?:^|;\s*)sid=([^;]+)/);
    if (match) sid = decodeURIComponent(match[1]!);
  }
  if (!sid) return null;
  const session = await getSession(sid);
  return session?.user?.id ?? null;
}

export function attachWebSocketServer(server: HttpServer) {
  const wss = new WebSocketServer({ noServer: true, path: "/ws" });

  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname !== "/ws") return; // let other handlers (none) handle
    void authenticateUpgrade(req).then((userId) => {
      if (!userId) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req, userId);
      });
    });
  });

  wss.on("connection", (ws: WebSocket, _req: IncomingMessage, userId: string) => {
    addClient(userId, ws);
    void db
      .update(usersTable)
      .set({ lastSeenAt: new Date() })
      .where(eq(usersTable.id, userId))
      .catch(() => {});

    ws.send(JSON.stringify({ type: "hello", userId }));

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg && msg.type === "ping") {
          ws.send(JSON.stringify({ type: "pong", t: Date.now() }));
        }
      } catch {
        /* ignore malformed */
      }
    });

    ws.on("close", () => {
      removeClient(userId, ws);
      void db
        .update(usersTable)
        .set({ lastSeenAt: new Date() })
        .where(eq(usersTable.id, userId))
        .catch(() => {});
    });

    ws.on("error", (err) => {
      logger.warn({ err, userId }, "WebSocket error");
    });
  });

  logger.info("WebSocket hub attached at /ws");
  return wss;
}
