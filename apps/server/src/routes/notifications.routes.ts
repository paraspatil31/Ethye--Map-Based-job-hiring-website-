import { Router } from "express";
import jwt from "jsonwebtoken";
import { addSubscriber, removeSubscriber } from "../lib/notifications.js";
import { requireAuth, type AuthPayload } from "../middlewares/auth.middleware.js";
import { apiReadLimiter, sensitiveWriteLimiter } from "../middleware/rate-limit.js";
import {
  getNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
} from "../controllers/notification.controller.js";

const router = Router();

/* ── Persistent Notification Inbox Routes (NOTIF-001) ── */
router.get("/notifications", apiReadLimiter, requireAuth, getNotifications);
router.patch("/notifications/:id/read", sensitiveWriteLimiter, requireAuth, markAsRead);
router.post("/notifications/read-all", sensitiveWriteLimiter, requireAuth, markAllAsRead);
router.delete("/notifications/:id", sensitiveWriteLimiter, requireAuth, deleteNotification);

/* ── Authenticated SSE Stream (SEC-004) ── */
router.get("/events", apiReadLimiter, (req, res) => {
  // Support Bearer header or query token for EventSource in browser
  const authHeader = req.headers["authorization"];
  const queryToken = req.query["token"] as string | undefined;

  let token: string | undefined;
  if (authHeader?.startsWith("Bearer ")) {
    token = authHeader.slice(7);
  } else if (queryToken) {
    token = queryToken;
  }

  if (!token) {
    res.status(401).json({ error: "Authorisation required: missing token" });
    return;
  }

  const secret = process.env["JWT_SECRET"];
  if (!secret) {
    res.status(500).json({ error: "Server misconfiguration: JWT_SECRET not set" });
    return;
  }

  let payload: AuthPayload;
  try {
    payload = jwt.verify(token, secret, { algorithms: ["HS256"] }) as AuthPayload;
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
    return;
  }

  const id = crypto.randomUUID();
  res.writeHead(200, {
    Connection: "keep-alive",
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
  });
  res.write(`: connected\n\n`);

  addSubscriber(id, payload.userId, payload.role, res);
  req.on("close", () => removeSubscriber(id));
});

export default router;
