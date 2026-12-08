import type { Urgency } from "./types";

// Google Maps is optional. The key is read from the environment and never written in code.
// NEXT_PUBLIC_ variables are inlined at build time, so restart `npm run dev` after changing it.
// With no key, or if the Maps script fails to load, every map falls back to Leaflet and
// OpenStreetMap, and the user sees no error.
export const MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";
export const HAS_MAPS_KEY = MAPS_KEY.length > 0;

// AdvancedMarker needs a map id. Google's demo id works for development.
export const MAP_ID = "DEMO_MAP_ID";
export const MAP_LIBRARIES = ["places", "geocoding", "marker"];

// An emoji as a map icon. Only call this once Google has loaded (it uses the `google` global).
export function emojiIcon(emoji: string, anchor: "bottom" | "center" = "bottom", size = 34): google.maps.Icon {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><text x="50%" y="82%" font-size="${Math.round(size * 0.85)}" text-anchor="middle">${emoji}</text></svg>`;
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new google.maps.Size(size, size),
    anchor: new google.maps.Point(size / 2, anchor === "bottom" ? size : size / 2),
  };
}

export const URGENCY_COLOR: Record<Urgency, string> = {
  CRITICAL: "#dc2626",
  HIGH: "#f97316",
  WATCH: "#0284c7",
  LOW: "#a8a29e",
};
