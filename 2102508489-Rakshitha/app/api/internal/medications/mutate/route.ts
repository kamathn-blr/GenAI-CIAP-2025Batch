import { createMedication, updateMedication, deleteMedication } from "@/lib/db";
import { type NextRequest } from "next/server";

export async function POST(request: NextRequest) {
  const body = await request.json();
  const med = await createMedication(body);
  return Response.json({ medication: med }, { status: 201 });
}

export async function PUT(request: NextRequest) {
  const body = await request.json();
  const { id, ...rest } = body;
  const med = await updateMedication(id, rest);
  return Response.json({ medication: med });
}

export async function DELETE(request: NextRequest) {
  const { id } = await request.json();
  await deleteMedication(id);
  return Response.json({ success: true });
}
