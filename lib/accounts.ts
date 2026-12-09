import type { Org, StoreData, VolunteerRec } from "./types";

// Demo-grade accounts for NGOs (email + password) and volunteers (phone + 4-digit PIN). Secrets are
// salted and hashed with Web Crypto and never stored in plain text. The data lives in this browser,
// so this is not real authentication.

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomSalt(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(16)));
}

// SHA-256 over `salt:secret`.
export async function hashSecret(secret: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${secret}`);
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", data)));
}

// Last 10 digits, so "+91 98765 43210" and "9876543210" are the same phone.
export function phoneKey(phone: string): string {
  return phone.replace(/\D/g, "").slice(-10);
}

export function emailTaken(data: StoreData, email: string): boolean {
  const e = email.trim().toLowerCase();
  return data.orgs.some((o) => o.email.toLowerCase() === e);
}

export function phoneTaken(data: StoreData, phone: string): boolean {
  const p = phoneKey(phone);
  return data.volunteers.some((v) => phoneKey(v.phone) === p);
}

export async function checkNgoLogin(data: StoreData, email: string, password: string): Promise<Org | null> {
  const org = data.orgs.find((o) => o.email.toLowerCase() === email.trim().toLowerCase());
  if (!org) return null;
  return (await hashSecret(password, org.salt)) === org.passwordHash ? org : null;
}

export async function checkVolunteerLogin(data: StoreData, phone: string, pin: string): Promise<VolunteerRec | null> {
  const v = data.volunteers.find((x) => phoneKey(x.phone) === phoneKey(phone));
  if (!v) return null;
  return (await hashSecret(pin, v.salt)) === v.pinHash ? v : null;
}
