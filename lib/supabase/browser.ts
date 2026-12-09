import { createBrowserClient } from "@supabase/ssr";

// Browser client. Uses the publishable (anon) key only. Row Level Security decides what it can read.
let client: ReturnType<typeof createBrowserClient> | undefined;

export function supabaseBrowser() {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error("Supabase is not configured");
    client = createBrowserClient(url, key);
  }
  return client;
}
