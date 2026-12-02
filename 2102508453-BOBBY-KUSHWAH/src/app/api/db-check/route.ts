import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  const configStatus = {
    supabaseUrlConfigured: Boolean(
      supabaseUrl && !supabaseUrl.includes("your-project")
    ),
    anonKeyConfigured: Boolean(
      anonKey &&
        !anonKey.includes("your-supabase") &&
        !anonKey.includes("placeholder")
    ),
    serviceRoleKeyConfigured: Boolean(
      serviceKey && !serviceKey.includes("your-supabase")
    ),
    geminiApiKeyConfigured: Boolean(
      geminiKey && !geminiKey.includes("your-gemini-api-key")
    ),
  };

  if (!configStatus.supabaseUrlConfigured || !configStatus.anonKeyConfigured) {
    return NextResponse.json(
      {
        status: "credentials_pending",
        message:
          "Supabase environment variables are not yet configured in .env.local.",
        configStatus,
        requiredSteps: [
          "1. Go to https://supabase.com and create a free project.",
          "2. Copy the Project URL, publishable/anon key, and service_role key from Project Settings > API.",
          "3. Paste them into your .env.local file (and Vercel Environment Variables).",
          "4. Run the schema script in supabase/schema.sql in the Supabase SQL Editor.",
        ],
      },
      { status: 200 }
    );
  }

  try {
    const supabase = createClient(supabaseUrl!, anonKey!);
    const { error } = await supabase.from("profiles").select("count").limit(1);

    // Network/DNS failure check
    if (
      error &&
      (error.message.includes("fetch failed") ||
        error.message.includes("ENOTFOUND") ||
        error.message.includes("ECONNREFUSED"))
    ) {
      return NextResponse.json(
        {
          status: "supabase_unreachable",
          projectUrl: supabaseUrl,
          configStatus,
          error: error.message,
          hint: "Cannot reach the configured Supabase hostname. Verify your Supabase project is active (not paused/deleted) and NEXT_PUBLIC_SUPABASE_URL is accurate.",
        },
        { status: 200 }
      );
    }

    const isRlsProtected = Boolean(
      error &&
        (error.message.includes("permission denied") ||
          error.message.includes("JWT"))
    );

    let adminStatus = "service_role_key_not_provided";
    const tableChecks: Record<string, string> = {};

    if (configStatus.serviceRoleKeyConfigured) {
      try {
        const adminClient = createClient(supabaseUrl!, serviceKey!);
        const tables = [
          "profiles",
          "complaints",
          "complaint_assignments",
          "complaint_updates",
          "notifications",
          "api_keys",
          "webhook_subscriptions",
          "webhook_logs",
        ];

        for (const tbl of tables) {
          const { error: tblErr } = await adminClient
            .from(tbl)
            .select("id")
            .limit(1);
          tableChecks[tbl] = tblErr ? `error: ${tblErr.message}` : "ready";
        }

        const allReady = Object.values(tableChecks).every((v) => v === "ready");
        adminStatus = allReady
          ? "all_8_tables_verified"
          : "some_tables_missing_run_schema_sql";
      } catch (e: any) {
        adminStatus = `admin_error: ${e.message}`;
      }
    }

    if (error && !isRlsProtected) {
      return NextResponse.json(
        {
          status: "connected_with_db_notice",
          projectUrl: supabaseUrl,
          configStatus,
          supabaseMessage: error.message,
          adminStatus,
          tableChecks,
          hint: "Ensure you have executed supabase/schema.sql in your Supabase SQL Editor.",
        },
        { status: 200 }
      );
    }

    return NextResponse.json({
      status: "connected_and_verified",
      projectUrl: supabaseUrl,
      configStatus,
      rlsStatus: isRlsProtected
        ? "RLS is ACTIVE and protecting user data (Anonymous access blocked as expected)"
        : "Profiles table reachable",
      adminStatus,
      tableChecks,
      message: "Successfully connected to your live Supabase project!",
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        status: "connection_error",
        configStatus,
        error: err.message,
      },
      { status: 500 }
    );
  }
}
