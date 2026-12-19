import { type Response } from "express";
import mongoose, { Types } from "mongoose";
import { NotificationModel, type INotification, type NotificationType } from "../models/notification.model.js";

export type Subscriber = {
  id: string;
  userId: string;
  role: string;
  res: Response;
};

const subscribers: Subscriber[] = [];

export function addSubscriber(
  id: string,
  userId: string,
  role: string,
  res: Response
) {
  subscribers.push({ id, userId, role, res });
}

export function removeSubscriber(id: string) {
  const idx = subscribers.findIndex((s) => s.id === id);
  if (idx >= 0) subscribers.splice(idx, 1);
}

export function notifyUser(userId: string, event: string, data: unknown): boolean {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  let sent = false;
  for (const sub of subscribers) {
    if (sub.userId === userId) {
      try {
        sub.res.write(payload);
        sent = true;
      } catch {
        // ignore write error
      }
    }
  }
  return sent;
}

export interface CreateNotificationParams {
  userId: string;
  forRole?: "seeker" | "recruiter";
  title: string;
  message: string;
  type: NotificationType;
  link?: string;
  metadata?: Record<string, unknown>;
}

export async function createAndSendNotification(
  params: CreateNotificationParams
): Promise<INotification> {
  const notif = await NotificationModel.create({
    userId: new Types.ObjectId(params.userId),
    forRole: params.forRole ?? "seeker",
    title: params.title,
    message: params.message,
    type: params.type,
    link: params.link,
    read: false,
    metadata: params.metadata ?? {},
  });

  // Also push SSE real-time event to user if active
  notifyUser(params.userId, "notification", notif.toObject());

  return notif;
}

export function broadcastRole(role: "seeker" | "recruiter", event: string, data: unknown) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const sub of subscribers) {
    if (sub.role === role) {
      try {
        sub.res.write(payload);
      } catch {
        // ignore write errors
      }
    }
  }
}

export function broadcast(role: string | null, event: string, data: unknown) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const sub of subscribers) {
    if (!role || sub.role === role) {
      try {
        sub.res.write(payload);
      } catch {
        // ignore write errors
      }
    }
  }
}

export function countSubscribers() {
  return subscribers.length;
}

export function closeUserStreams(userId: string): number {
  let closed = 0;
  for (let i = subscribers.length - 1; i >= 0; i--) {
    const sub = subscribers[i];
    if (sub.userId === userId) {
      try {
        sub.res.write(`event: error\ndata: ${JSON.stringify({ error: "ACCOUNT_SUSPENDED" })}\n\n`);
        sub.res.end();
      } catch {
        // ignore write/end errors
      }
      subscribers.splice(i, 1);
      closed++;
    }
  }
  return closed;
}
