export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

const headers = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store"
};

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers });
}

export function success(data: unknown, status = 200, message?: string): Response {
  return json({
    success: true,
    ...(message ? { message } : {}),
    data
  }, status);
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) {
    return json({ success: false, error: error.message }, error.status);
  }

  // Log details in Vercel Function logs, but do not expose database errors to visitors.
  console.error("KAAMLY API error:", error);
  return json({ success: false, error: "An unexpected server error occurred." }, 500);
}

export function methodNotAllowed(allowed: string[]): Response {
  return json(
    { success: false, error: `Method not allowed. Use ${allowed.join(" or ")}.` },
    405
  );
}

export async function readJson<T = Record<string, unknown>>(request: Request): Promise<T> {
  const contentLength = Number(request.headers.get("content-length") || "0");
  if (contentLength > 50_000) {
    throw new HttpError(413, "Request is too large.");
  }

  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new Error("Invalid JSON object.");
    }
    return body as T;
  } catch {
    throw new HttpError(400, "Please send a valid JSON request body.");
  }
}
