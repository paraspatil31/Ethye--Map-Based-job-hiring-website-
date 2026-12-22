import { migration as m001 } from "./001_backfill_user_status_and_roles.js";

export interface Migration {
  name: string;
  description: string;
  up: (ctx: { connection: any; dryRun?: boolean }) => Promise<{
    modifiedCount: number;
    candidatesCount?: number;
    details?: string;
    message?: string;
  }>;
}

export const registeredMigrations: Migration[] = [
  m001,
];
