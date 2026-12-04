import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DIRECT_URL: z.string().min(1, "DIRECT_URL is required for Prisma migrations"),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must contain at least 32 characters"),
  WEBHOOK_SIGNING_FALLBACK_SECRET: z.string().min(32),
  CRON_SECRET: z.string().min(32),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
});

export type AppEnv = z.infer<typeof envSchema>;

let cached: AppEnv | undefined;

export function getSessionSecret(): string {
  const parsed = z.string().min(32, "JWT_SECRET must contain at least 32 characters").safeParse(process.env.JWT_SECRET);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "JWT_SECRET is required");
  return parsed.data;
}

export function getEnv(): AppEnv {
  if (!cached) {
    const parsed = envSchema.safeParse(process.env);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
      throw new Error(`Invalid environment configuration: ${details}`);
    }
    cached = parsed.data;
  }
  return cached;
}
