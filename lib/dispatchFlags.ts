import { getSettings } from "./settings";

// Whether Gemini may be asked for a ranking profile (the same switch as the intake AI).
export function aiEnabledFlag(): boolean {
  return getSettings().useAi !== false;
}
