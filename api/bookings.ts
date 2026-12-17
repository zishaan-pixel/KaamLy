import { getAdminClient } from "../lib/supabase";
import { requireUser, requireRoles } from "../lib/auth";
import { errorResponse, HttpError, methodNotAllowed, readJson, success } from "../lib/response";
import { isoDate, text } from "../lib/validation";

type BookingBody = {
  worker_id?: unknown;
  description?: unknown;
  preferred_date?: unknown;
  preferred_time?: unknown;
  address?: unknown;
  booking_id?: unknown;
  action?: unknown;
};

export default {
  async fetch(request: Request): Promise<Response> {
    try {
      const context = await requireUser(request);
      const admin = getAdminClient();

      if (request.method === "GET") {
        const isWorker = context.profile.role === "worker";
        let workerRecord: { id: string } | null = null;

        if (isWorker) {
          const { data, error } = await admin
            .from("workers")
            .select("id")
            .eq("user_id", context.user.id)
            .maybeSingle();
          if (error) throw error;
          workerRecord = data;
          if (!workerRecord) return success({ bookings: [] });
        } else {
          requireRoles(context, ["customer"]);
        }

        let query = admin.from("bookings").select("*").order("created_at", { ascending: false }).limit(100);
        query = isWorker
          ? query.eq("worker_id", workerRecord!.id)
          : query.eq("customer_id", context.user.id);

        const { data: rows, error } = await query;
        if (error) throw error;

        const bookings = rows || [];
        const workerIds = [...new Set(bookings.map((b: any) => b.worker_id).filter(Boolean))];
        const workerMap = new Map<string, any>();

        if (workerIds.length) {
          const { data: workers, error: workersError } = await admin
            .from("workers")
            .select("id,name,phone,share_phone,profession")
            .in("id", workerIds);
          if (workersError) throw workersError;
          for (const worker of workers || []) workerMap.set(worker.id, worker);
        }

        const shaped = bookings.map((booking: any) => {
          const worker = workerMap.get(booking.worker_id);
          return {
            ...booking,
            worker_name: worker?.name || "Service provider",
            ...(booking.status === "accepted" && worker?.share_phone && !isWorker
              ? { worker_phone: worker.phone }
              : {})
          };
        });

        return success({ bookings: shaped });
      }

      if (request.method === "POST") {
        requireRoles(context, ["customer"]);

        const body = await readJson<BookingBody>(request);
        const workerId = text(body.worker_id, "Worker", 80);
        const description = text(body.description, "Work description", 1000);
        const preferredDate = isoDate(body.preferred_date, "Preferred date");
        const address = text(body.address, "Service address", 250);
        const preferredTime = body.preferred_time
          ? text(body.preferred_time, "Preferred time", 10, false)
          : null;

        const { data: worker, error: workerError } = await admin
          .from("workers")
          .select("id,is_available")
          .eq("id", workerId)
          .maybeSingle();

        if (workerError) throw workerError;
        if (!worker || !worker.is_available) throw new HttpError(404, "This worker is currently unavailable.");

        const { data: booking, error } = await admin
          .from("bookings")
          .insert({
            customer_id: context.user.id,
            worker_id: worker.id,
            description,
            preferred_date: preferredDate,
            preferred_time: preferredTime,
            address,
            status: "pending"
          })
          .select("*")
          .single();

        if (error) throw error;
        return success({ booking }, 201, "Booking request sent.");
      }

      if (request.method === "PATCH") {
        const body = await readJson<BookingBody>(request);
        const bookingId = text(body.booking_id, "Booking ID", 80);
        const action = text(body.action, "Action", 30);

        const { data: booking, error: bookingError } = await admin
          .from("bookings")
          .select("id,customer_id,worker_id,status")
          .eq("id", bookingId)
          .maybeSingle();

        if (bookingError) throw bookingError;
        if (!booking) throw new HttpError(404, "Booking not found.");

        let nextStatus: string;
        if (action === "cancel") {
          requireRoles(context, ["customer"]);
          if (booking.customer_id !== context.user.id) throw new HttpError(403, "This booking does not belong to you.");
          if (booking.status !== "pending") throw new HttpError(409, "Only pending bookings can be cancelled.");
          nextStatus = "cancelled";
        } else {
          requireRoles(context, ["worker"]);
          const { data: ownWorker, error: ownWorkerError } = await admin
            .from("workers")
            .select("id")
            .eq("user_id", context.user.id)
            .maybeSingle();
          if (ownWorkerError) throw ownWorkerError;
          if (!ownWorker || ownWorker.id !== booking.worker_id) {
            throw new HttpError(403, "You cannot update this booking.");
          }

          const allowed: Record<string, { from: string[]; to: string }> = {
            accept: { from: ["pending"], to: "accepted" },
            reject: { from: ["pending"], to: "rejected" },
            complete: { from: ["accepted"], to: "completed" }
          };
          const transition = allowed[action];
          if (!transition) throw new HttpError(400, "Unsupported booking action.");
          if (!transition.from.includes(booking.status)) {
            throw new HttpError(409, "This booking cannot be updated from its current status.");
          }
          nextStatus = transition.to;
        }

        const { data: updated, error: updateError } = await admin
          .from("bookings")
          .update({ status: nextStatus, updated_at: new Date().toISOString() })
          .eq("id", bookingId)
          .select("*")
          .single();

        if (updateError) throw updateError;
        return success({ booking: updated }, 200, `Booking ${nextStatus}.`);
      }

      return methodNotAllowed(["GET", "POST", "PATCH"]);
    } catch (error) {
      return errorResponse(error);
    }
  }
};
