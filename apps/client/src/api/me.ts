import { request } from "./client.js";

export interface UpdateMeInput {
  preferredLanguage?: "en" | "hi" | "mr";
  fullName?: string;
  phone?: string;
}

export async function getMe(): Promise<{ user: any }> {
  return request<{ user: any }>("/me");
}

export async function updateMe(input: UpdateMeInput): Promise<{ user: any }> {
  return request<{ user: any }>("/me", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}
