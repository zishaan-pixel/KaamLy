import { getAdminClient } from "../lib/supabase";
import { errorResponse, methodNotAllowed, success } from "../lib/response";

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "GET") return methodNotAllowed(["GET"]);

    try {
      const { data: categories, error } = await getAdminClient()
        .from("service_categories")
        .select("id,name,slug,icon")
        .eq("is_active", true)
        .order("name", { ascending: true });

      if (error) throw error;
      return success({ categories: categories || [] });
    } catch (error) {
      return errorResponse(error);
    }
  }
};
