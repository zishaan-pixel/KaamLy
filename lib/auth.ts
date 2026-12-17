import type { User } from "@supabase/supabase-js";
import { getAdminClient } from "./supabase";
import { HttpError } from "./response";

export type UserContext = {
  user: User;
  profile: {
    id: string;
    full_name?: string | null;
    email?: string | null;
    phone?: string | null;
    role: string;
  };
};

export function getBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

export async function getOptionalUser(request: Request): Promise<UserContext | null> {
  const token = getBearerToken(request);
  if (!token) return null;

  const admin = getAdminClient();
  const { data: authData, error: authError } = await admin.auth.getUser(token);

  if (authError || !authData.user) {
    throw new HttpError(401, "Your session has expired. Please log in again.");
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id,full_name,email,phone,role")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Profile lookup failed:", profileError);
    throw new HttpError(500, "Unable to load your account.");
  }

  if (!profile) {
    throw new HttpError(403, "Your account profile is not set up. Please contact support.");
  }

  return { user: authData.user, profile };
}

export async function requireUser(request: Request): Promise<UserContext> {
  const context = await getOptionalUser(request);
  if (!context) throw new HttpError(401, "Please log in to continue.");
  return context;
}

export function requireRoles(context: UserContext, roles: string[]): void {
  if (!roles.includes(context.profile.role)) {
    throw new HttpError(403, "You do not have permission to perform this action.");
  }
}

export async function requireAdmin(request: Request): Promise<UserContext> {
  const context = await requireUser(request);
  requireRoles(context, ["admin"]);
  return context;
}
