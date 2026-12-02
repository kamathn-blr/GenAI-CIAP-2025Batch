import crypto from "crypto";
import { NextResponse } from "next/server";
import { apiError } from "@/lib/apiResponse";

/**
 * Logs the full error server-side with a short request reference ID
 * and returns a generic, safe error message for the client.
 */
export function logAndFormatServerError(err: unknown, context?: string): {
  ref: string;
  message: string;
} {
  const ref = crypto.randomBytes(3).toString("hex");
  const prefix = context ? `[PaperGen ${context}]` : "[PaperGen]";
  console.error(`${prefix} (ref: ${ref})`, err);
  return {
    ref,
    message: `Something went wrong. Please try again. (ref: ${ref})`,
  };
}

export function safeNextError(err: unknown, status = 500, context?: string) {
  const { message } = logAndFormatServerError(err, context);
  return NextResponse.json({ error: message }, { status });
}

export function safeV1Error(err: unknown, status = 500, context?: string) {
  const { message } = logAndFormatServerError(err, context);
  return apiError(message, status);
}
