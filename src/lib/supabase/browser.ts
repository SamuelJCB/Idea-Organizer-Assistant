import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/types";
import { supabaseEnv } from "./env";

/** Browser Supabase client. Used for Touch ID and live updates, which have to run on the device. */
export function createClient() {
  const { url, key } = supabaseEnv();
  return createBrowserClient<Database>(url, key);
}
