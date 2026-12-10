import "server-only";
import data from "@/data/hospitals.json";
import type { Listing } from "@/lib/hospitals";

// The bundled directory, installed for server code (the dispatch engine reads capabilities from it).
(globalThis as typeof globalThis & { __laikaListings?: Listing[] }).__laikaListings = data as unknown as Listing[];
