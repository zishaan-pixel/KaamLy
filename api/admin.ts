import { getAdminClient } from "../lib/supabase";
import { requireAdmin } from "../lib/auth";
import { errorResponse, HttpError, methodNotAllowed, readJson, success } from "../lib/response";
import { text } from "../lib/validation";

type AdminBody = {
  action?: unknown;
  id?: unknown;
  value?: unknown;
  name?: unknown;
  slug?: unknown;
  icon?: unknown;
};

export default {
  async fetch(request: Request): Promise<Response> {
    try {
      await requireAdmin(request);
      const admin = getAdminClient();

      if (request.method === "GET") {
        const url = new URL(request.url);
        const section = url.searchParams.get("section") || "summary";

        if (section === "summary") {
          const [profiles, workers, bookings, completed, pending, reviews, reports] = await Promise.all([
            admin.from("profiles").select("id", { count: "exact", head: true }),
            admin.from("workers").select("id", { count: "exact", head: true }),
            admin.from("bookings").select("id", { count: "exact", head: true }),
            admin.from("bookings").select("id", { count: "exact", head: true }).eq("status", "completed"),
            admin.from("bookings").select("id", { count: "exact", head: true }).eq("status", "pending"),
            admin.from("reviews").select("id", { count: "exact", head: true }),
            admin.from("reports").select("id", { count: "exact", head: true }).eq("status", "open")
          ]);

          const results = [profiles, workers, bookings, completed, pending, reviews, reports];
          const failed = results.find((result) => result.error);
          if (failed?.error) throw failed.error;

          return success({
            stats: {
              total_users: profiles.count || 0,
              total_workers: workers.count || 0,
              total_bookings: bookings.count || 0,
              completed_bookings: completed.count || 0,
              pending_bookings: pending.count || 0,
              total_reviews: reviews.count || 0,
              open_reports: reports.count || 0
            }
          });
        }

        const allowedSections = ["workers", "profiles", "reviews", "reports", "categories"];
        if (!allowedSections.includes(section)) throw new HttpError(400, "Unknown admin section.");

        const tableFields: Record<string, string> = {
          workers: "id,user_id,name,profession,location,is_available,is_verified,average_rating,created_at",
          profiles: "id,full_name,email,phone,role,created_at",
          reviews: "id,booking_id,worker_id,customer_id,rating,comment,is_visible,created_at",
          reports: "id,reporter_id,reported_user_id,booking_id,reason,details,status,created_at",
          categories: "id,name,slug,icon,is_active"
        };

        const { data, error } = await admin
          .from(section)
          .select(tableFields[section])
          .order("created_at", { ascending: false })
          .limit(100);

        if (error) throw error;
        return success({ [section]: data || [] });
      }

      if (request.method === "PATCH") {
        const body = await readJson<AdminBody>(request);
        const action = text(body.action, "Action", 40);
        const id = text(body.id, "Record ID", 100);

        if (action === "set_worker_availability") {
          if (typeof body.value !== "boolean") throw new HttpError(400, "value must be true or false.");
          const { data, error } = await admin.from("workers")
            .update({ is_available: body.value, updated_at: new Date().toISOString() })
            .eq("id", id)
            .select("id,is_available")
            .single();
          if (error) throw error;
          return success({ worker: data });
        }

        if (action === "set_review_visibility") {
          if (typeof body.value !== "boolean") throw new HttpError(400, "value must be true or false.");
          const { data, error } = await admin.from("reviews")
            .update({ is_visible: body.value })
            .eq("id", id)
            .select("id,is_visible")
            .single();
          if (error) throw error;
          return success({ review: data });
        }

        if (action === "resolve_report") {
          const { data, error } = await admin.from("reports")
            .update({ status: "resolved", updated_at: new Date().toISOString() })
            .eq("id", id)
            .select("id,status")
            .single();
          if (error) throw error;
          return success({ report: data });
        }

        throw new HttpError(400, "Unsupported admin action.");
      }

      if (request.method === "POST") {
        const body = await readJson<AdminBody>(request);
        const action = text(body.action, "Action", 40);
        if (action !== "create_category") throw new HttpError(400, "Unsupported admin action.");

        const name = text(body.name, "Category name", 80);
        const slug = text(body.slug, "Category slug", 90).toLowerCase();
        const icon = text(body.icon ?? "", "Category icon", 40, false);

        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
          throw new HttpError(400, "Category slug can contain lowercase letters, numbers, and hyphens.");
        }

        const { data, error } = await admin.from("service_categories")
          .insert({ name, slug, icon: icon || null, is_active: true })
          .select("id,name,slug,icon,is_active")
          .single();

        if (error) throw error;
        return success({ category: data }, 201, "Category created.");
      }

      return methodNotAllowed(["GET", "PATCH", "POST"]);
    } catch (error) {
      return errorResponse(error);
    }
  }
};
