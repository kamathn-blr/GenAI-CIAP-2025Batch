import { NextRequest } from "next/server";
import { authorizeApiKey } from "@/lib/api-auth";
import { dispatchWebhook } from "@/lib/webhooks";
import { POST as interpretCommand } from "@/app/api/ai/command/route";

export async function POST(req: NextRequest) {
  const unauthorized = authorizeApiKey(req);
  if (unauthorized) return unauthorized;
  const response = await interpretCommand(req);
  if (!response.ok) return response;
  const result = await response.clone().json();
  await dispatchWebhook("command.interpreted", result);
  return response;
}
