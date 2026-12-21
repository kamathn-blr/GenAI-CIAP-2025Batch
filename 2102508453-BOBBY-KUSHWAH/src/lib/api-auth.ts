import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";

export interface ApiKeyRecord {
  id: string;
  name: string;
  keyPrefix: string;
  isActive: boolean;
  createdAt: string;
  lastUsedAt?: string;
}

/**
 * Computes SHA-256 hash of an API key
 */
export function hashApiKey(key: string): string {
  return crypto.createHash("sha256").update(key.trim()).digest("hex");
}

const DEV_TEST_KEY = "cmp_live_college_test_key_987654321";
const DEV_TEST_HASH = hashApiKey(DEV_TEST_KEY);

declare global {
  // eslint-disable-next-line no-var
  var __globalApiKeys: { [hash: string]: ApiKeyRecord } | undefined;
}

if (!globalThis.__globalApiKeys) {
  globalThis.__globalApiKeys = {
    [DEV_TEST_HASH]: {
      id: "key-dev-master-001",
      name: "College Master Development Client",
      keyPrefix: "cmp_live_coll...",
      isActive: true,
      createdAt: new Date().toISOString(),
    },
  };
}

function getKeyStore(): { [hash: string]: ApiKeyRecord } {
  if (!globalThis.__globalApiKeys) {
    globalThis.__globalApiKeys = {};
  }
  return globalThis.__globalApiKeys;
}

function getAdminSupabase() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    supabaseUrl &&
    !supabaseUrl.includes("your-project") &&
    serviceKey &&
    !serviceKey.includes("your-supabase")
  ) {
    return createClient(supabaseUrl, serviceKey);
  }
  return null;
}

/**
 * Generates a cryptographically secure API key and stores only its SHA-256 hash
 */
export async function generateApiKey(name: string): Promise<{
  record: ApiKeyRecord;
  rawKey: string;
  keyHash: string;
  keyPrefix: string;
}> {
  const randomPart = crypto.randomBytes(24).toString("hex");
  const rawKey = `cmp_live_${randomPart}`;
  const keyHash = hashApiKey(rawKey);
  const keyPrefix = rawKey.substring(0, 14) + "...";

  const record: ApiKeyRecord = {
    id: `key-${Date.now()}`,
    name: name.trim(),
    keyPrefix,
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  getKeyStore()[keyHash] = record;

  // Attempt Supabase persistence if service role is configured
  const supabase = getAdminSupabase();
  if (supabase) {
    try {
      const { data } = await supabase
        .from("api_keys")
        .insert({
          name: record.name,
          key_hash: keyHash,
          key_prefix: keyPrefix,
          is_active: true,
        })
        .select()
        .single();
      if (data) {
        record.id = data.id;
      }
    } catch {
      // Continue with in-memory store if offline
    }
  }

  return { record, rawKey, keyHash, keyPrefix };
}

/**
 * Lists all API key metadata (never returns raw keys or hashes)
 */
export async function listApiKeys(): Promise<ApiKeyRecord[]> {
  const localRecords = Object.values(getKeyStore());
  const supabase = getAdminSupabase();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("api_keys")
        .select("id, name, key_prefix, is_active, created_at, last_used_at")
        .order("created_at", { ascending: false });
      if (data && !error && data.length > 0) {
        return data.map((row) => ({
          id: row.id,
          name: row.name,
          keyPrefix: row.key_prefix,
          isActive: row.is_active,
          createdAt: row.created_at,
          lastUsedAt: row.last_used_at,
        }));
      }
    } catch {
      // Fallback to local records
    }
  }
  return localRecords.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

/**
 * Revokes an API key by ID
 */
export async function revokeApiKey(id: string): Promise<boolean> {
  let found = false;
  const store = getKeyStore();
  for (const hash of Object.keys(store)) {
    if (store[hash].id === id) {
      store[hash].isActive = false;
      found = true;
    }
  }

  const supabase = getAdminSupabase();
  if (supabase) {
    try {
      const { error } = await supabase
        .from("api_keys")
        .update({ is_active: false })
        .eq("id", id);
      if (!error) found = true;
    } catch {
      // ignore
    }
  }

  return found;
}

/**
 * Validates the API key from request headers:
 * - Checks 'Authorization: Bearer <key>'
 * - Or 'X-API-Key: <key>'
 */
export async function authenticateApiRequest(req: NextRequest): Promise<{
  authenticated: boolean;
  keyInfo?: ApiKeyRecord;
  error?: string;
  statusCode?: number;
}> {
  let token: string | null = null;

  const authHeader = req.headers.get("authorization");
  if (authHeader) {
    if (authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7).trim();
    } else {
      token = authHeader.trim();
    }
  }

  if (!token) {
    token = req.headers.get("x-api-key");
  }

  if (!token) {
    return {
      authenticated: false,
      error:
        "Missing authentication credentials. Please provide an API key using 'Authorization: Bearer <key>' or 'X-API-Key: <key>' header.",
      statusCode: 401,
    };
  }

  const keyHash = hashApiKey(token);
  const store = getKeyStore();

  // 1. Check in-memory store
  if (store[keyHash] && store[keyHash].isActive) {
    store[keyHash].lastUsedAt = new Date().toISOString();
    return {
      authenticated: true,
      keyInfo: store[keyHash],
    };
  }

  // 2. Check Supabase database if configured
  const supabase = getAdminSupabase();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("api_keys")
        .select("*")
        .eq("key_hash", keyHash)
        .eq("is_active", true)
        .single();

      if (data && !error) {
        await supabase
          .from("api_keys")
          .update({ last_used_at: new Date().toISOString() })
          .eq("id", data.id);

        return {
          authenticated: true,
          keyInfo: {
            id: data.id,
            name: data.name,
            keyPrefix: data.key_prefix,
            isActive: data.is_active,
            createdAt: data.created_at,
            lastUsedAt: data.last_used_at,
          },
        };
      }
    } catch {
      // Ignore database connection failures and fall through to invalid
    }
  }

  return {
    authenticated: false,
    error: "Invalid or revoked API key.",
    statusCode: 401,
  };
}

/**
 * Standardized JSON error response
 */
export function apiErrorResponse(
  message: string,
  statusCode: number = 400,
  details?: any
) {
  return NextResponse.json(
    {
      error: {
        code: statusCode,
        message,
        details,
        timestamp: new Date().toISOString(),
      },
    },
    { status: statusCode }
  );
}

export { DEV_TEST_KEY };
