import { HttpError } from "./response";

export function text(value: unknown, field: string, max = 250, required = true): string {
  if (typeof value !== "string") {
    if (!required && (value === null || value === undefined || value === "")) return "";
    throw new HttpError(400, `${field} must be text.`);
  }

  const result = value.trim();
  if (required && !result) throw new HttpError(400, `${field} is required.`);
  if (result.length > max) throw new HttpError(400, `${field} is too long.`);
  return result;
}

export function emailAddress(value: unknown): string {
  const email = text(value, "Email", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, "Please enter a valid email address.");
  }
  return email;
}

export function integer(
  value: unknown,
  field: string,
  min: number,
  max: number
): number {
  const numberValue = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(numberValue) || numberValue < min || numberValue > max) {
    throw new HttpError(400, `${field} must be a whole number from ${min} to ${max}.`);
  }
  return numberValue;
}

export function positivePrice(value: unknown): number {
  const price = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(price) || price < 0 || price > 1_000_000) {
    throw new HttpError(400, "Please enter a valid service charge.");
  }
  return price;
}

export function safeHttpUrl(value: unknown, field = "URL"): string | null {
  if (value === null || value === undefined || value === "") return null;
  const raw = text(value, field, 500);
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("Unsupported protocol");
    }
    return parsed.toString();
  } catch {
    throw new HttpError(400, `${field} must be a valid HTTP or HTTPS URL.`);
  }
}

export function isoDate(value: unknown, field: string): string {
  const result = text(value, field, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result)) {
    throw new HttpError(400, `${field} must use YYYY-MM-DD format.`);
  }
  const parsed = new Date(`${result}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== result) {
    throw new HttpError(400, `${field} is not a valid date.`);
  }
  return result;
}
