import { getAdminClient } from "../lib/supabase";
import { requireUser, requireRoles } from "../lib/auth";
import { errorResponse, HttpError, methodNotAllowed, readJson, success } from "../lib/response";
import { integer, text } from "../lib/validation";

type ReviewBody = { booking_id?: unknown; rating?: unknown; comment?: unknown };

export default {
  async fetch(request: Request): Promise<Response> {
    try {
      const admin = getAdminClient();

      if (request.method === "GET") {
        const url = new URL(request.url);
        const workerId = url.searchParams.get("worker_id");
        if (!workerId) throw new HttpError(400, "worker_id is required.");

        const { data: reviews, error } = await admin
          .from("reviews")
          .select("id,worker_id,rating,comment,created_at")
          .eq("worker_id", workerId)
          .eq("is_visible", true)
          .order("created_at", { ascending: false })
          .limit(50);

        if (error) throw error;
        return success({ reviews: reviews || [] });
      }

      if (request.method !== "POST") return methodNotAllowed(["GET", "POST"]);

      const context = await requireUser(request);
      requireRoles(context, ["customer"]);

      const body = await readJson<ReviewBody>(request);
      const bookingId = text(body.booking_id, "Booking ID", 80);
      const rating = integer(body.rating, "Rating", 1, 5);
      const comment = text(body.comment ?? "", "Review", 1000, false);

      const { data: booking, error: bookingError } = await admin
        .from("bookings")
        .select("id,customer_id,worker_id,status")
        .eq("id", bookingId)
        .maybeSingle();

      if (bookingError) throw bookingError;
      if (!booking || booking.customer_id !== context.user.id) {
        throw new HttpError(404, "Completed booking not found.");
      }
      if (booking.status !== "completed") {
        throw new HttpError(409, "You can review a booking only after it is completed.");
      }

      const { data: existing, error: existingError } = await admin
        .from("reviews")
        .select("id")
        .eq("booking_id", bookingId)
        .maybeSingle();

      if (existingError) throw existingError;
      if (existing) throw new HttpError(409, "You have already reviewed this booking.");

      const { data: review, error } = await admin
        .from("reviews")
        .insert({
          booking_id: bookingId,
          customer_id: context.user.id,
          worker_id: booking.worker_id,
          rating,
          comment,
          is_visible: true
        })
        .select("*")
        .single();

      if (error) {
        if (error.code === "23505") throw new HttpError(409, "You have already reviewed this booking.");
        throw error;
      }

      return success({ review }, 201, "Thank you for your review.");
    } catch (error) {
      return errorResponse(error);
    }
  }
};
