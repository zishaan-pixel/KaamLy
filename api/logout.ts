import { errorResponse, methodNotAllowed, success } from "../lib/response";

/**
 * KAAMLY uses bearer access tokens in the browser. This endpoint confirms
 * sign-out; the frontend removes its locally stored token. The access token
 * then expires according to the Supabase Auth project settings.
 */
export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "POST") return methodNotAllowed(["POST"]);
    try {
      return success(null, 200, "Signed out on this device.");
    } catch (error) {
      return errorResponse(error);
    }
  }
};
