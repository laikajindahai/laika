import { getSettings } from "./settings";

// Whether Gemini may be asked for ranking weights (the same switch as the intake AI).
export function aiEnabledFlag(): boolean {
  return getSettings().useAi !== false;
}
