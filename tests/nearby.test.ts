import { describe, expect, it } from "vitest";
import data from "../data/hospitals.json";
import { withinRadius, type Listing } from "../lib/hospitals";
import { distanceKm } from "../lib/routing";

const all = data as unknown as Listing[];

describe("contacts within 5 km of the citizen", () => {
  const pinned = all.find((l) => !l.citywide && l.lat !== null && l.lng !== null && l.primaryPhone) as Listing;
  const near = withinRadius(all, pinned.lat as number, pinned.lng as number);

  it("returns only listings within 5 km, nearest first", () => {
    expect(near.length).toBeGreaterThan(0);
    for (const l of near) expect(l.km).toBeLessThanOrEqual(5);
    for (let i = 1; i < near.length; i++) expect(near[i].km).toBeGreaterThanOrEqual(near[i - 1].km);
  });
  it("leaves out nothing that is within 5 km and callable", () => {
    const expected = all.filter((l) => !l.hidden && l.primaryPhone && !l.citywide && l.lat !== null && l.lng !== null && distanceKm(pinned.lat as number, pinned.lng as number, l.lat as number, l.lng as number) <= 5);
    expect(near.map((l) => l.id).sort()).toEqual(expected.map((l) => l.id).sort());
  });
  it("hides listings an admin hid, and returns nothing without a location", () => {
    const hidden = all.map((l) => (l.id === pinned.id ? { ...l, hidden: true } : l));
    expect(withinRadius(hidden, pinned.lat as number, pinned.lng as number).some((l) => l.id === pinned.id)).toBe(false);
    expect(withinRadius(all, undefined, undefined)).toEqual([]);
  });
});
