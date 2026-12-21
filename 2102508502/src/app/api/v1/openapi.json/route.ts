import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import spec from "../../../../../openapi.json";
export async function GET() { const requestId = randomUUID(); return NextResponse.json(spec, { headers: { "X-Request-Id": requestId, "Access-Control-Allow-Origin": "*" } }); }
