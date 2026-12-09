import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null | undefined;

const decodeJwtPayload = (key: string) => {
  const segment = key.split(".")[1];
  if (!segment) {
    return null;
  }
  try {
    const json = atob(segment.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json) as { role?: unknown };
  } catch {
    return null;
  }
};

/** Publishable anon key only. A secret or service-role key must never reach the browser. */
export const isPublishableSupabaseKey = (key: string) => {
  if (key.startsWith("sb_secret_") || /\s/.test(key)) {
    return false;
  }
  if (key.startsWith("sb_publishable_")) {
    return true;
  }
  const payload = decodeJwtPayload(key);
  return payload?.role === "anon";
};

export const isSafeSupabaseUrl = (url: string) => {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.username === "" &&
      parsed.password === ""
    );
  } catch {
    return false;
  }
};

/** One browser client. Uses only the publishable anon key. */
export const getSupabase = (): SupabaseClient | null => {
  if (client !== undefined) {
    return client;
  }

  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (
    !url ||
    !anonKey ||
    !isSafeSupabaseUrl(url) ||
    !isPublishableSupabaseKey(anonKey)
  ) {
    client = null;
    return null;
  }

  client = createClient(url, anonKey, {
    auth: {
      flowType: "pkce",
      detectSessionInUrl: true,
      persistSession: true,
    },
  });
  return client;
};

export const isSupabaseConfigured = () => getSupabase() !== null;
