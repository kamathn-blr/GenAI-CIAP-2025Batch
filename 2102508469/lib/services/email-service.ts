import "server-only";
import { Resend } from "resend";
import { formatPrice, sanitizeError } from "@/lib/utils";

export interface PriceAlertEmailPayload {
  toEmail: string;
  productName: string;
  productUrl: string;
  retailerName: string;
  targetPrice: number;
  triggeredPrice: number;
  currency: string;
}

export async function sendPriceDropEmail(
  payload: PriceAlertEmailPayload
): Promise<{ sent: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return { sent: false, error: "RESEND_API_KEY is not configured." };
  }

  const fromAddress =
    process.env.EMAIL_FROM || "PriceWise Alerts <onboarding@resend.dev>";

  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from: fromAddress,
      to: payload.toEmail,
      subject: `Price Drop Alert: ${payload.productName} hit ${formatPrice(
        payload.triggeredPrice,
        payload.currency
      )}`,
      html: `
        <div style="font-family: Inter, system-ui, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="margin: 0 0 12px; color: #0f172a;">PriceWise Alert Triggered</h2>
          <p style="color: #334155; font-size: 15px; line-height: 1.5;">
            Good news! <strong>${payload.productName}</strong> has reached your target price on <strong>${payload.retailerName}</strong>.
          </p>
          <div style="background: #f8fafc; padding: 16px; border-radius: 8px; margin: 16px 0;">
            <p style="margin: 0 0 6px; font-size: 14px; color: #64748b;">Verified Current Price</p>
            <p style="margin: 0; font-size: 24px; font-weight: 700; color: #059669;">${formatPrice(
              payload.triggeredPrice,
              payload.currency
            )}</p>
            <p style="margin: 8px 0 0; font-size: 13px; color: #64748b;">Your target: ${formatPrice(
              payload.targetPrice,
              payload.currency
            )}</p>
          </div>
          <a href="${payload.productUrl}" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600; font-size: 14px;">
            View Product Offer
          </a>
        </div>
      `,
    });

    if (error) {
      return { sent: false, error: sanitizeError(error.message) };
    }
    return { sent: true };
  } catch (err) {
    return { sent: false, error: sanitizeError(err) };
  }
}
