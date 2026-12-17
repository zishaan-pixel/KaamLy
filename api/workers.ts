import { getAdminClient } from "../lib/supabase";
import { errorResponse, HttpError, methodNotAllowed, success } from "../lib/response";

const PUBLIC_WORKER_FIELDS =
  "id,name,profession,location,experience_years,price,skills,photo_url,bio,is_available,is_verified,average_rating,review_count";

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "GET") return methodNotAllowed(["GET"]);

    try {
      const url = new URL(request.url);
      const id = url.searchParams.get("id");
      const admin = getAdminClient();

      if (id) {
        const { data: worker, error } = await admin
          .from("workers")
          .select(PUBLIC_WORKER_FIELDS)
          .eq("id", id)
          .maybeSingle();

        if (error) throw error;
        if (!worker) throw new HttpError(404, "Worker profile not found.");
        return success({ worker });
      }

      let query = admin
        .from("workers")
        .select(PUBLIC_WORKER_FIELDS)
        .eq("is_available", true)
        .order("average_rating", { ascending: false })
        .limit(60);

      const q = (url.searchParams.get("q") || "").trim().slice(0, 60).replace(/[,%()]/g, " ");
      const location = (url.searchParams.get("location") || "").trim().slice(0, 100);
      const category = (url.searchParams.get("category") || "").trim().slice(0, 80);
      const minRating = Number(url.searchParams.get("minRating") || "0");

      if (q) query = query.or(`name.ilike.%${q}%,profession.ilike.%${q}%,skills.ilike.%${q}%`);
      if (location) query = query.ilike("location", `%${location.replace(/[,%]/g, " ")}%`);
      if (category) query = query.ilike("profession", `%${category.replace(/[,%]/g, " ")}%`);
      if (Number.isFinite(minRating) && minRating > 0) query = query.gte("average_rating", minRating);

      const { data: workers, error } = await query;
      if (error) throw error;

      return success({ workers: workers || [] });
    } catch (error) {
      return errorResponse(error);
    }
  }
};
