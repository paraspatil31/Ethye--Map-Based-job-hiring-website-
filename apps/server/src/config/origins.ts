export function getAllowedOrigins(): string[] {
  return [
    process.env["CLIENT_URL"],
    process.env["ADMIN_URL"],
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://localhost:5175",
    "http://127.0.0.1:5175",
    "http://localhost:8080",
  ].filter(Boolean) as string[];
}

export function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  if (process.env["NODE_ENV"] !== "production") return true;
  return getAllowedOrigins().includes(origin);
}
