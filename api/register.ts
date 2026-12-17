import { getAdminClient, getPublicClient } from "../lib/supabase";
import { emailAddress, text } from "../lib/validation";
import { errorResponse, HttpError, methodNotAllowed, readJson, success } from "../lib/response";

type RegisterBody = {
  name?: unknown;
  email?: unknown;
  password?: unknown;
  role?: unknown;
};

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "POST") return methodNotAllowed(["POST"]);

    try {
      const body = await readJson<RegisterBody>(request);
      const name = text(body.name, "Full name", 100);
      const email = emailAddress(body.email);
      const password = text(body.password, "Password", 200);
      const role = body.role === "worker" ? "worker" : body.role === "customer" ? "customer" : null;

      if (!role) throw new HttpError(400, "Choose customer or worker as your account type.");
      if (password.length < 8) throw new HttpError(400, "Password must contain at least 8 characters.");

      const publicClient = getPublicClient();
      const { data: authData, error: signUpError } = await publicClient.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: name,
            role
          }
        }
      });

      if (signUpError) {
        throw new HttpError(400, signUpError.message);
      }
      if (!authData.user) {
        throw new HttpError(400, "We could not create your account. Please try again.");
      }

      const admin = getAdminClient();
      const { error: profileError } = await admin.from("profiles").upsert({
        id: authData.user.id,
        full_name: name,
        email,
        role
      }, { onConflict: "id" });

      if (profileError) {
        console.error("Registration profile creation failed:", profileError);
        throw new HttpError(500, "Your account was created, but profile setup failed. Please contact support.");
      }

      const account = {
        id: authData.user.id,
        email: authData.user.email,
        full_name: name,
        role
      };

      return success({
        user: account,
        access_token: authData.session?.access_token || null,
        session: authData.session
          ? { access_token: authData.session.access_token, refresh_token: authData.session.refresh_token }
          : null
      }, authData.session ? 201 : 202,
      authData.session
        ? "Your KAAMLY account has been created."
        : "Account created. Check your email to confirm your account, then log in.");
    } catch (error) {
      return errorResponse(error);
    }
  }
};
