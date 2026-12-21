import { getEnv } from "@/lib/env";

export async function register() {
  const isFrontendHost = process.env.VERCEL === "1" || process.env.NETLIFY === "true" || Boolean(process.env.SITE_ID);
  if (process.env.NEXT_RUNTIME === "nodejs" && !isFrontendHost) getEnv();
}
