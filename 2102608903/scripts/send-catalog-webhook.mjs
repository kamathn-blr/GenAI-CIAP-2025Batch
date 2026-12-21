import { courses } from '../src/lib/courses.ts';
import { sendCatalogWebhook } from '../src/lib/webhook.ts';

try {
  const result = await sendCatalogWebhook({
    url: process.env.CATALOG_WEBHOOK_URL ?? '',
    secret: process.env.CATALOG_WEBHOOK_SECRET ?? '',
    courses,
    eventId: process.argv[2],
  });
  console.log(`Catalog event ${result.eventId} delivered (HTTP ${result.status}).`);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Webhook delivery failed.');
  process.exitCode = 1;
}
