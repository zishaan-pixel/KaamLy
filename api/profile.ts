import { getAdminClient } from "../lib/supabase";
import { requireUser } from "../lib/auth";
import { errorResponse, HttpError, methodNotAllowed, readJson, success } from "../lib/response";
import { integer, positivePrice, safeHttpUrl, text } from "../lib/validation";

type WorkerProfileBody = {
  name?: unknown;
  phone?: unknown;
  profession?: unknown;
  location?: unknown;
  experience_years?: unknown;
  price?: unknown;
  skills?: unknown;
  photo_url?: unknown;
  bio?: unknown;
};

export default {
  async fetch(request: Request): Promise<Response> {
    try {
      const context = await requireUser(request);
      const admin = getAdminClient();

      if (request.method === "GET") {
        const { data: profile, error: profileError } = await admin
          .from("profiles")
          .select("id,full_name,email,phone,role")
          .eq("id", context.user.id)
          .single();
        if (profileError) throw profileError;

        const { data: worker, error: workerError } = await admin
          .from("workers")
          .select("id,name,profession,location,experience_years,price,skills,photo_url,bio,is_available,is_verified,average_rating,review_count")
          .eq("user_id", context.user.id)
          .maybeSingle();
        if (workerError) throw workerError;

        return success({ profile, worker });
      }

      if (request.method !== "PUT") return methodNotAllowed(["GET", "PUT"]);

      const body = await readJson<WorkerProfileBody>(request);
      const name = text(body.name, "Full name", 100);
      const phone = text(body.phone, "Phone number", 20);
      if (!/^[+()\-\d\s]{7,20}$/.test(phone)) throw new HttpError(400, "Please enter a valid phone number.");

      const profession = text(body.profession, "Profession", 80);
      const location = text(body.location, "Service location", 120);
      const experienceYears = integer(body.experience_years, "Experience", 0, 60);
      const price = positivePrice(body.price);
      const skills = text(body.skills ?? "", "Skills", 250, false);
      const bio = text(body.bio ?? "", "About your service", 1000, false);
      const photoUrl = safeHttpUrl(body.photo_url, "Profile photo URL");

      const { error: profileError } = await admin.from("profiles").upsert({
        id: context.user.id,
        full_name: name,
        email: context.user.email || null,
        phone,
        role: "worker"
      }, { onConflict: "id" });

      if (profileError) throw profileError;

      const { data: worker, error } = await admin.from("workers").upsert({
        user_id: context.user.id,
        name,
        phone,
        profession,
        location,
        experience_years: experienceYears,
        price,
        skills,
        photo_url: photoUrl,
        bio,
        is_available: true,
        // The worker form requires agreement to be contacted about service requests.
        // The phone number is only returned for the worker's accepted bookings.
        share_phone: true,
        updated_at: new Date().toISOString()
      }, { onConflict: "user_id" })
      .select("id,name,profession,location,experience_years,price,skills,photo_url,bio,is_available,is_verified,average_rating,review_count")
      .single();

      if (error) throw error;
      return success({ worker }, 200, "Your worker profile has been saved.");
    } catch (error) {
      return errorResponse(error);
    }
  }
};
