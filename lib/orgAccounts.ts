import { createListStore } from "./localList";
import type { ServiceType } from "./types";

// Organization accounts, kept in this browser only (localStorage "orgs"). This is a demo:
// it is not real authentication. Passwords are salted and hashed, never stored in plain text.

export type OrgKind = Extract<ServiceType, "NGO" | "vet_hospital" | "wildlife" | "gaushala" | "municipality" | "snake_handler">;

export const ORG_KINDS: { value: OrgKind; label: string }[] = [
  { value: "NGO", label: "Rescue NGO" },
  { value: "vet_hospital", label: "Vet hospital" },
  { value: "wildlife", label: "Wildlife rescue" },
  { value: "gaushala", label: "Gaushala" },
  { value: "municipality", label: "Municipality" },
  { value: "snake_handler", label: "Snake handler" },
];

export const SPECIES_OPTIONS = ["dog", "cat", "cow", "bird", "snake", "other"] as const;

export interface RegisteredOrg {
  id: string;
  name: string;
  type: OrgKind;
  registrationNumber: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  serviceArea: string; // city or pin codes
  species: string[];
  kennels: number;
  open24x7: boolean;
  salt: string;
  passwordHash: string;
  verified: boolean; // false until approved ("Pending verification")
  createdAt: string;
}

const store = createListStore<RegisteredOrg>("orgs");

export const useRegisteredOrgs = store.useList;
export const getRegisteredOrgs = store.read;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomSalt(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(16)));
}

// SHA-256 over salt + password with Web Crypto.
export async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", data)));
}

export type NewOrg = Omit<RegisteredOrg, "id" | "salt" | "passwordHash" | "verified" | "createdAt"> & { password: string };

export async function registerOrg(input: NewOrg): Promise<RegisteredOrg> {
  const { password, ...rest } = input;
  const salt = randomSalt();
  const org: RegisteredOrg = {
    ...rest,
    id: `ro-${Date.now().toString(36)}`,
    salt,
    passwordHash: await hashPassword(password, salt),
    verified: false,
    createdAt: new Date().toISOString(),
  };
  store.write([...store.read(), org]);
  return org;
}

export function emailTaken(email: string): boolean {
  const e = email.trim().toLowerCase();
  return store.read().some((o) => o.email.toLowerCase() === e);
}

// Returns the org when the email and password match, otherwise null.
export async function checkLogin(email: string, password: string): Promise<RegisteredOrg | null> {
  const org = store.read().find((o) => o.email.toLowerCase() === email.trim().toLowerCase());
  if (!org) return null;
  return (await hashPassword(password, org.salt)) === org.passwordHash ? org : null;
}

export function setOrgVerified(id: string, verified: boolean): void {
  store.write(store.read().map((o) => (o.id === id ? { ...o, verified } : o)));
}
