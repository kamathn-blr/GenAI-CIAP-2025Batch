import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/providers/rate-limiter";
import { runBuyingAssistant } from "@/lib/services/assistant-service";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { sanitizeError } from "@/lib/utils";

const assistantSchema = z.object({
  message: z.string().min(2).max(1000),
  conversationId: z.string().uuid().optional(),
  productIds: z.array(z.string()).max(4).optional(),
});

export async function GET() {
  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) {
    return NextResponse.json({ conversations: [], messages: [] });
  }

  const { data: conversations } = await supabase
    .from("assistant_conversations")
    .select("*")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
    .limit(10);

  const latestConv = conversations?.[0];
  let messages: unknown[] = [];
  if (latestConv) {
    const { data: msgRows } = await supabase
      .from("assistant_messages")
      .select("*")
      .eq("conversation_id", latestConv.id)
      .order("created_at", { ascending: true })
      .limit(40);
    messages = msgRows ?? [];
  }

  return NextResponse.json({
    conversations: conversations ?? [],
    activeConversationId: latestConv?.id ?? null,
    messages,
  });
}

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`api:assistant:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Assistant rate limit exceeded. Please wait a moment." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = assistantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid shopping question (2–1000 chars)." },
        { status: 400 }
      );
    }

    const result = await runBuyingAssistant({
      message: parsed.data.message,
      productIds: parsed.data.productIds,
    });

    // Persist chat history for authenticated users
    let conversationId = parsed.data.conversationId;
    try {
      const { supabase, user } = await getAuthenticatedUser();
      if (supabase && user) {
        if (!conversationId) {
          const { data: conv } = await supabase
            .from("assistant_conversations")
            .insert({
              user_id: user.id,
              title: parsed.data.message.slice(0, 80),
            })
            .select("id")
            .single();
          conversationId = conv?.id;
        }

        if (conversationId) {
          await supabase.from("assistant_messages").insert([
            {
              conversation_id: conversationId,
              user_id: user.id,
              role: "user",
              content: parsed.data.message,
              mode: result.mode,
            },
            {
              conversation_id: conversationId,
              user_id: user.id,
              role: "assistant",
              content: result.reply,
              recommended_products: result.recommendations.map((r) => ({
                id: r.product.id,
                name: r.product.name,
                bestPrice: r.product.bestPrice,
                lowestPriceRetailer: r.product.lowestPriceRetailer,
                isDemo: r.product.isDemo,
              })),
              mode: result.mode,
            },
          ]);
        }
      }
    } catch {
      // Non-blocking history persistence
    }

    return NextResponse.json({ ...result, conversationId });
  } catch (err) {
    return NextResponse.json({ error: sanitizeError(err) }, { status: 500 });
  }
}
