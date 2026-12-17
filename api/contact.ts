import { getAdminClient } from "../lib/supabase";
import { getOptionalUser } from "../lib/auth";
import { emailAddress, text } from "../lib/validation";
import { errorResponse, methodNotAllowed, readJson, success } from "../lib/response";

type ContactBody = {
  name?: unknown;
  email?: unknown;
  phone?: unknown;
  message?: unknown;
};

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "POST") return methodNotAllowed(["POST"]);

    try {
      const body = await readJson<ContactBody>(request);
      const name = text(body.name, "Name", 100);
      const email = emailAddress(body.email);
      const phone = text(body.phone ?? "", "Phone number", 20, false);
      const message = text(body.message, "Message", 2000);

      const user = await getOptionalUser(request);
      const { data, error } = await getAdminClient()
        .from("contact_requests")
        .insert({
          user_id: user?.user.id || null,
          name,
          email,
          phone: phone || null,
          message,
          status: "new"
        })
        .select("id,created_at")
        .single();

      if (error) throw error;
      return success({ contact_request: data }, 201, "Your message has been sent.");
    } catch (error) {
      return errorResponse(error);
    }
  }
};
