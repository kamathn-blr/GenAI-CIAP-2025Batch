import { NextResponse } from "next/server";

export function apiSuccess<T>(data: T, status = 200) {
  return NextResponse.json(
    { success: true, data, error: null },
    { status }
  );
}

export function apiError(error: string, status = 400) {
  return NextResponse.json(
    { success: false, data: null, error },
    { status }
  );
}
