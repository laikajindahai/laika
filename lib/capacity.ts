// Seeded shelter and volunteer numbers for the demo (PRD 13: capacity is derived from live
// kennel, discharge and shift data in production; here the numbers are fixed).

export interface KennelPool {
  type: string;
  used: number;
  total: number;
}

export const kennels: KennelPool[] = [
  { type: "Puppy", used: 4, total: 8 },
  { type: "Adult", used: 12, total: 16 },
  { type: "Isolation", used: 2, total: 3 },
  { type: "Large animal", used: 1, total: 2 },
];

export const volunteers = { onShift: 7, total: 18 };
