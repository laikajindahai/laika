import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { guard } from "../lib/server/guards";
import { project, type Docs, type Viewer } from "../lib/server/project";
import type { Case, Org, Report, StoreData, VolunteerRec } from "../lib/types";

const now = "2026-12-10T10:00:00.000Z";

function org(id: string, verified = true): Org {
  return {
    id, name: id, type: "ngo", registrationNumber: "R1", contactPerson: "P", phone: "+91 90000 00000", email: `${id}@x.in`,
    address: "A", serviceArea: "S", lat: 12.9, lng: 77.6, species: ["dog"], kennels: { total: 5, used: 0 }, open24x7: true,
    salt: "s", passwordHash: "HASH", verified, createdAt: now,
  };
}
function vol(id: string, orgId: string): VolunteerRec {
  return {
    id, orgId, name: id, phone: "9876500000", area: "A", lat: 12.9, lng: 77.6, skills: [], animals: [], vehicle: "bike", days: [], from: "09:00",
    to: "18:00", languages: [], onShift: true, approval: "approved", reliability: 0.7, salt: "s", pinHash: "PIN", createdAt: now,
  };
}
function report(id: string): Report {
  return { id, animalId: "a1", channel: "web", description: "dog bleeding", location: { lat: 12.9, lng: 77.6, landmark: "MG Road" }, reporterContact: "9999999999", reporterName: "Ravi", answers: {}, createdAt: now };
}
function kase(id: string, reportId: string, extra: Partial<Case> = {}): Case {
  return {
    id, animalId: "a1", reportIds: [reportId], species: "dog", label: "Dog", urgency: "CRITICAL", confidence: 0.9, parameters: ["bleeding"],
    summary: "Dog bleeding", firstAidScriptId: "bleeding", serviceType: "NGO", landmark: "MG Road", needsHumanConfirm: false,
    status: "offered", offers: [], createdAt: now, updatedAt: now,
    access: [{ deviceId: "dev-A", token: "tokA".padEnd(32, "A"), reportId }],
    ...extra,
  };
}

function docs(): Docs {
  const store: StoreData = {
    animals: [{ id: "a1", species: "dog", label: "Dog", identitySignals: ["collar"], currentLocationType: "street", reportIds: ["r1", "r2"], caseIds: ["c1", "c2"], timeline: [] }],
    reports: [report("r1"), report("r2")],
    cases: [
      kase("c1", "r1", { acceptedByOrgId: "o1", rescuer: { id: "v1", name: "v1" } as Case["rescuer"], volunteerResponse: "accepted" }),
      kase("c2", "r2", { offers: [{ id: "f", orgId: "o2", offeredAt: now, expiresAt: now, state: "pending", radiusKm: 5 }], access: [{ deviceId: "dev-B", token: "tokB".padEnd(32, "B"), reportId: "r2" }] }),
    ],
    orgs: [org("o1"), org("o2"), org("o3", false)],
    volunteers: [vol("v1", "o1"), vol("v2", "o2")],
  };
  return { store, notifications: [], messages: [], settings: [], listingHidden: [] };
}

const storeOf = (v: Viewer) => project(docs(), v)["pawalert:v4"] as StoreData;

describe("projections: what each role receives", () => {
  it("a citizen gets only their device's cases, without triage, AI or other people's data", () => {
    const s = storeOf({ role: "citizen", deviceId: "dev-A", tokens: [] });
    expect(s.cases.map((c) => c.id)).toEqual(["c1"]);
    const c = s.cases[0];
    expect(c.urgency).toBe("LOW");
    expect(c.summary).toBe("");
    expect(c.parameters).toEqual([]);
    expect(c.ai).toBeUndefined();
    expect(c.access?.[0].deviceId).toBeUndefined();
    expect(s.reports.every((r) => r.reporterContact === undefined && r.reporterName === undefined)).toBe(true);
    expect(s.volunteers).toEqual([]);
    expect(s.orgs.map((o) => o.id)).toEqual(["o1"]);
    expect(s.orgs[0].passwordHash).toBe("");
  });

  it("a citizen with another device's tracking token sees that case; a wrong token sees nothing", () => {
    expect(storeOf({ role: "citizen", deviceId: "dev-X", tokens: ["tokB".padEnd(32, "B")] }).cases.map((c) => c.id)).toEqual(["c2"]);
    expect(storeOf({ role: "citizen", deviceId: "dev-X", tokens: ["nope".padEnd(32, "x")] }).cases).toEqual([]);
  });

  it("an organization gets its own and offered cases; the reporter's contact only once accepted", () => {
    const o1 = storeOf({ role: "org", sub: "o1" });
    expect(o1.cases.map((c) => c.id)).toEqual(["c1"]);
    expect(o1.reports[0].reporterContact).toBe("9999999999");
    expect(o1.volunteers.map((v) => v.id)).toEqual(["v1"]);
    expect(o1.volunteers[0].pinHash).toBe("");
    expect(o1.cases[0].access).toBeUndefined();
    const o2 = storeOf({ role: "org", sub: "o2" });
    expect(o2.cases.map((c) => c.id)).toEqual(["c2"]);
    expect(o2.reports[0].reporterContact).toBeUndefined();
    expect(o2.orgs.find((o) => o.id === "o1")?.phone).toBe("");
    expect(o2.orgs.some((o) => o.id === "o3")).toBe(false); // unverified orgs are not listed to others
  });

  it("a volunteer gets only their assigned cases", () => {
    expect(storeOf({ role: "volunteer", sub: "v1" }).cases.map((c) => c.id)).toEqual(["c1"]);
    expect(storeOf({ role: "volunteer", sub: "v2" }).cases).toEqual([]);
  });

  it("a guest (staff login page, no session) gets no cases, reports or volunteers", () => {
    const s = storeOf({ role: "guest" });
    expect([s.cases.length, s.reports.length, s.volunteers.length]).toEqual([0, 0, 0]);
    expect(s.orgs.every((o) => o.phone === "" && o.passwordHash === "")).toBe(true);
  });

  it("the admin gets everything except secrets and access tokens", () => {
    const s = storeOf({ role: "admin" });
    expect(s.cases).toHaveLength(2);
    expect(s.cases.every((c) => c.access === undefined)).toBe(true);
    expect(s.orgs.every((o) => o.passwordHash === "")).toBe(true);
    expect(s.volunteers.every((v) => v.pinHash === "")).toBe(true);
  });
});

describe("guards: who may run which action", () => {
  const g = (v: Viewer) => ({ v, data: docs().store, notifications: [] });
  const citizen: Viewer = { role: "citizen", deviceId: "dev-A", tokens: [] };

  it("citizens may file reports and message about their own case only", () => {
    expect(guard("fileReport", [{}, {}], g(citizen))).not.toBeNull();
    expect(guard("sendMessage", ["c1", "volunteer", "Admin", "hi"], g(citizen))).toEqual(["c1", "citizen", "Reporter", "hi"]);
    expect(guard("sendMessage", ["c2", "citizen", "x", "hi"], g(citizen))).toBeNull();
    for (const name of ["clearAllCases", "resetDemo", "acceptOffer", "setOrgVerified", "assignVolunteer", "confirmTriage"]) {
      expect(guard(name, ["c1", "o1"], g(citizen))).toBeNull();
    }
  });

  it("an organization acts only as itself, on its own cases and volunteers", () => {
    const o1: Viewer = { role: "org", sub: "o1" };
    expect(guard("acceptOffer", ["c2", "o2"], g(o1))).toBeNull();
    expect(guard("acceptOffer", ["c1", "o1"], g(o1))).not.toBeNull();
    expect(guard("assignVolunteer", ["c1", "v2", "x"], g(o1))).toBeNull();
    expect(guard("assignVolunteer", ["c1", "v1", "Spoofed"], g(o1))).toEqual(["c1", "v1", "o1"]);
    expect(guard("setOrgVerified", ["o1", true], g(o1))).toBeNull();
    expect(guard("updateOrg", ["o1", { name: "N", verified: true, demoAccess: true }], g(o1))).toEqual(["o1", { name: "N" }]);
    expect(guard("updateOrg", ["o2", { name: "N" }], g(o1))).toBeNull();
    expect(guard("clearAllCases", [], g(o1))).toBeNull();
  });

  it("a volunteer acts only as themself", () => {
    const v1: Viewer = { role: "volunteer", sub: "v1" };
    expect(guard("volunteerRespond", ["c1", "v1", true], g(v1))).not.toBeNull();
    expect(guard("volunteerRespond", ["c1", "v2", true], g(v1))).toBeNull();
    expect(guard("setVolunteerOnShift", ["v2", true], g(v1))).toBeNull();
    expect(guard("acceptOffer", ["c1", "o1"], g(v1))).toBeNull();
  });

  it("a guest may only register; the admin may do anything but file citizen reports", () => {
    expect(guard("registerOrg", [{}, "password1"], g({ role: "guest" }))).not.toBeNull();
    expect(guard("acceptOffer", ["c1", "o1"], g({ role: "guest" }))).toBeNull();
    expect(guard("clearAllCases", [], g({ role: "admin" }))).not.toBeNull();
    expect(guard("fileReport", [{}, {}], g({ role: "admin" }))).toBeNull();
  });
});
