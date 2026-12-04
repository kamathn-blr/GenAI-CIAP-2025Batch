export default async (
  _request: Request,
  context: { site: { url: string } },
) => {
  const secret = Netlify.env.get("CRON_SECRET");
  if (!secret) {
    console.error("CRON_SECRET is missing from the Netlify function environment.");
    return new Response("Scheduled webhook retry is not configured.", { status: 500 });
  }

  const endpoint = new URL("/api/cron/retry-webhooks", context.site.url);
  const response = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${secret}` },
  });

  if (!response.ok) {
    console.error(`Webhook retry endpoint returned HTTP ${response.status}.`);
    return new Response("Webhook retry failed.", { status: 502 });
  }

  return new Response("Webhook retry completed.");
};

export const config = { schedule: "*/5 * * * *" };
