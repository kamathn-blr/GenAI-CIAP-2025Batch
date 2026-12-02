import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPriceDropEmail } from "@/lib/services/email-service";
import { getProductById, refreshProductById } from "@/lib/services/product-service";
import { formatPrice } from "@/lib/utils";

export interface AlertEvaluationSummary {
  checkedCount: number;
  triggeredCount: number;
  emailsSent: number;
  errors: string[];
}

/**
 * Evaluates active price alerts in Supabase against live/refreshed offers.
 * Used by /api/cron/refresh-prices and manual refresh flows.
 */
export async function evaluateActivePriceAlerts(options?: {
  refreshLive?: boolean;
}): Promise<AlertEvaluationSummary> {
  const admin = createAdminClient();
  if (!admin) {
    return {
      checkedCount: 0,
      triggeredCount: 0,
      emailsSent: 0,
      errors: ["Supabase admin client not configured (SUPABASE_SERVICE_ROLE_KEY missing)."],
    };
  }

  const { data: alerts, error } = await admin
    .from("price_alerts")
    .select("*")
    .eq("is_active", true)
    .limit(100);

  if (error || !alerts) {
    return {
      checkedCount: 0,
      triggeredCount: 0,
      emailsSent: 0,
      errors: [error?.message || "Failed to query active alerts."],
    };
  }

  let checkedCount = 0;
  let triggeredCount = 0;
  let emailsSent = 0;
  const errors: string[] = [];
  const now = new Date().toISOString();

  for (const alert of alerts) {
    checkedCount++;
    try {
      const lookupKey = (alert.product_id || alert.external_product_key) as string;
      const product = options?.refreshLive
        ? (await refreshProductById(lookupKey)).product
        : await getProductById(lookupKey);

      if (!product) {
        await admin
          .from("price_alerts")
          .update({ last_checked_at: now })
          .eq("id", alert.id);
        continue;
      }

      const matchingOffers = product.offers.filter((offer) => {
        if (offer.currentPrice === null || offer.isDemo) return false;
        if (!alert.retailer_filter || alert.retailer_filter === "any") return true;
        return (
          offer.retailerSlug.toLowerCase() === alert.retailer_filter.toLowerCase() ||
          offer.retailerName.toLowerCase() === alert.retailer_filter.toLowerCase()
        );
      });

      matchingOffers.sort(
        (a, b) => (a.currentPrice ?? Infinity) - (b.currentPrice ?? Infinity)
      );

      const bestOffer = matchingOffers[0];
      const verifiedPrice = bestOffer?.currentPrice ?? null;

      await admin
        .from("price_alerts")
        .update({
          last_checked_at: now,
          current_price: verifiedPrice ?? alert.current_price,
        })
        .eq("id", alert.id);

      if (verifiedPrice !== null && verifiedPrice <= Number(alert.target_price)) {
        triggeredCount++;

        await admin
          .from("price_alerts")
          .update({
            last_triggered_at: now,
            triggered_price: verifiedPrice,
            is_active: false, // prevent duplicate spam once triggered; user can re-enable
          })
          .eq("id", alert.id);

        if (alert.notify_in_app) {
          await admin.from("notifications").insert({
            user_id: alert.user_id,
            alert_id: alert.id,
            type: "price_drop",
            title: `Price Alert Triggered: ${alert.product_name}`,
            message: `${alert.product_name} dropped to ${formatPrice(
              verifiedPrice,
              alert.currency
            )} on ${bestOffer.retailerName} (target was ${formatPrice(
              Number(alert.target_price),
              alert.currency
            )}).`,
            action_url: `/products/${encodeURIComponent(lookupKey)}`,
            metadata: {
              retailer: bestOffer.retailerName,
              triggeredPrice: verifiedPrice,
              targetPrice: Number(alert.target_price),
            },
          });
        }

        if (alert.notify_email) {
          const { data: profile } = await admin
            .from("profiles")
            .select("email, email_alerts_enabled")
            .eq("id", alert.user_id)
            .maybeSingle();

          if (profile?.email && profile.email_alerts_enabled !== false) {
            const emailRes = await sendPriceDropEmail({
              toEmail: profile.email,
              productName: alert.product_name,
              productUrl: bestOffer.productUrl,
              retailerName: bestOffer.retailerName,
              targetPrice: Number(alert.target_price),
              triggeredPrice: verifiedPrice,
              currency: alert.currency || "INR",
            });
            if (emailRes.sent) emailsSent++;
            else if (emailRes.error) errors.push(emailRes.error);
          }
        }
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : "Alert check failed");
    }
  }

  return { checkedCount, triggeredCount, emailsSent, errors };
}
