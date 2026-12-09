import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { DEFAULT_SETTINGS, mergeSettings, type Settings } from "@/lib/settings";

export async function getSettings(): Promise<Settings> {
  const { data } = await supabaseAdmin().from("settings").select("data").eq("id", 1).maybeSingle();
  return mergeSettings(data?.data as Partial<Settings> | undefined);
}

export async function saveSettings(s: Settings): Promise<void> {
  const { error } = await supabaseAdmin().from("settings").upsert({ id: 1, data: s, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export async function resetSettings(): Promise<void> {
  await saveSettings(DEFAULT_SETTINGS);
}
