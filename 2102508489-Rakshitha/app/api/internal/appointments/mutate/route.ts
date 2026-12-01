import { createAppointment, updateAppointment, deleteAppointment } from "@/lib/db";
import { type NextRequest } from "next/server";

export async function POST(request: NextRequest) {
  const body = await request.json();
  const appt = await createAppointment(body);
  return Response.json({ appointment: appt }, { status: 201 });
}

export async function PUT(request: NextRequest) {
  const body = await request.json();
  const { id, ...rest } = body;
  const appt = await updateAppointment(id, rest);
  return Response.json({ appointment: appt });
}

export async function DELETE(request: NextRequest) {
  const { id } = await request.json();
  await deleteAppointment(id);
  return Response.json({ success: true });
}
