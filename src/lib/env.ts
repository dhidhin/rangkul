import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  NEXT_PUBLIC_QUICK_EXIT_URL: z
    .string()
    .url()
    .default("https://www.wikipedia.org"),
});

const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  ACTIVE_ENCRYPTION_KEY_ID: z.string().min(1),
  FIELD_ENCRYPTION_KEYS_JSON: z.string().min(2),
  ANONYMOUS_TOKEN_PEPPER: z.string().min(32),
  ANONYMOUS_SESSION_SECRET: z.string().min(32),
  INTERNAL_EDGE_SHARED_SECRET: z.string().min(16),
  UPSTASH_REDIS_REST_URL: z.string().url().optional().or(z.literal("")),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function getPublicEnv(): PublicEnv {
  return publicEnvSchema.parse({
    NEXT_PUBLIC_APP_URL:
      process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_QUICK_EXIT_URL:
      process.env.NEXT_PUBLIC_QUICK_EXIT_URL || "https://www.wikipedia.org",
  });
}

export function getQuickExitUrl(): string {
  const candidate = process.env.NEXT_PUBLIC_QUICK_EXIT_URL;
  if (!candidate) {
    return "https://www.wikipedia.org";
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // Fall back to neutral safe site.
  }
  return "https://www.wikipedia.org";
}

export function getServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("getServerEnv() tidak boleh dipanggil di lingkungan browser.");
  }

  return serverEnvSchema.parse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    ACTIVE_ENCRYPTION_KEY_ID: process.env.ACTIVE_ENCRYPTION_KEY_ID,
    FIELD_ENCRYPTION_KEYS_JSON: process.env.FIELD_ENCRYPTION_KEYS_JSON,
    ANONYMOUS_TOKEN_PEPPER: process.env.ANONYMOUS_TOKEN_PEPPER,
    ANONYMOUS_SESSION_SECRET: process.env.ANONYMOUS_SESSION_SECRET,
    INTERNAL_EDGE_SHARED_SECRET: process.env.INTERNAL_EDGE_SHARED_SECRET,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
  });
}
