import { getAdminClient, getPublicClient } from "../lib/supabase";
import { emailAddress, text } from "../lib/validation";
import { errorResponse, HttpError, methodNotAllowed, readJson, success } from "../lib/response";

type LoginBody = { email?: unknown; password?: unknown };

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "POST") return methodNotAllowed(["POST"]);

    try {
      const body = await readJson<LoginBody>(request);
      const email = emailAddress(body.email);
      const password = text(body.password, "Password", 200);

      const { data, error } = await getPublicClient().auth.signInWithPassword({ email, password });
      if (error || !data.user || !data.session) {
        throw new HttpError(401, "Incorrect email or password, or your email has not been confirmed.");
      }

      const admin = getAdminClient();
      let { data: profile, error: profileError } = await admin
        .from("profiles")
        .select("id,full_name,email,phone,role")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profileError) {
        console.error("Login profile lookup failed:", profileError);
        throw new HttpError(500, "Unable to load your account.");
      }

      // Repair a missing profile using metadata from the authenticated Supabase user.
      if (!profile) {
        const name = String(data.user.user_metadata?.full_name || "");
        const role = data.user.user_metadata?.role === "worker" ? "worker" : "customer";
        const { data: created, error: createError } = await admin
          .from("profiles")
          .upsert({
            id: data.user.id,
            full_name: name,
            email: data.user.email,
            role
          }, { onConflict: "id" })
          .select("id,full_name,email,phone,role")
          .single();

        if (createError) {
          console.error("Login profile repair failed:", createError);
          throw new HttpError(500, "Your account profile could not be loaded.");
        }
        profile = created;
      }

      return success({
        user: profile,
        access_token: data.session.access_token,
        session: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token
        }
      }, 200, "You are now logged in.");
    } catch (error) {
      return errorResponse(error);
    }
  }
};
