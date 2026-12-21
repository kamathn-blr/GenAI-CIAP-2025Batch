import { AssistantChat } from "@/components/assistant/assistant-chat";
import { isGeminiConfigured } from "@/lib/config/env";

export const dynamic = "force-dynamic";

export default function AssistantPage() {
  const geminiConfigured = isGeminiConfigured();

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          PriceWise AI Buying Assistant
        </h1>
        <p className="text-sm text-muted-foreground">
          Ask in plain English with your budget in ₹ and intended workflow. Every
          recommendation is grounded in retrieved product listings.
        </p>
      </div>

      <AssistantChat geminiConfigured={geminiConfigured} />
    </div>
  );
}
