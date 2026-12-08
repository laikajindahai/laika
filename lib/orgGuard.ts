import { cookies } from "next/headers";
import { ORG_COOKIE, sessionToken } from "./orgAuth";

// For API route handlers: proxy.ts only covers /org pages, so every org API checks the cookie itself.
export async function isOrgAuthed(): Promise<boolean> {
  const value = (await cookies()).get(ORG_COOKIE)?.value;
  return value !== undefined && value === (await sessionToken());
}
