import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let adminClient: SupabaseClient | null = null;
let publicClient: SupabaseClient | null = null;

function requiredEnv(name: string, alternative?: string): string {
  const value = process.env[name] || (alternative ? process.env[alternative] : "");
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

/** Server-only client. Never import this file into browser code. */
export function getAdminClient(): SupabaseClient {
  if (adminClient) return adminClient;

  const url = requiredEnv("SUPABASE_URL");
  const key = requiredEnv("SUPABASE_SERVICE_ROLE_KEY");

  adminClient = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    }
  });

  return adminClient;
}

/** Uses the public/anon key for Supabase Auth sign-up and sign-in. */
export function getPublicClient(): SupabaseClient {
  if (publicClient) return publicClient;

  const url = requiredEnv("SUPABASE_URL");
  const key = requiredEnv("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY");

  publicClient = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    }
  });

  return publicClient;
}
