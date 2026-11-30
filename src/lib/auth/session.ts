import "server-only";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ROLE_HOME_PATH } from "@/lib/auth/rbac";
import {
  evaluateApiAuth,
  type AuthenticatedUser,
} from "@/lib/auth/api-guard";
import type { UserRole } from "@/types/domain";
import type { NextResponse } from "next/server";

export type { AuthenticatedUser };

export async function getCurrentUserWithClient(): Promise<{
  user: AuthenticatedUser | null;
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>> | null;
}> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return { user: null, supabase: null };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) {
    return { user: null, supabase };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role, full_name, phone_e164, is_active")
    .eq("id", authUser.id)
    .maybeSingle();

  if (profileError || !profile || !profile.is_active) {
    return { user: null, supabase };
  }

  return {
    user: {
      id: profile.id as string,
      email: authUser.email ?? null,
      role: profile.role as UserRole,
      fullName: profile.full_name as string,
      phoneE164: (profile.phone_e164 as string | null) ?? null,
      isActive: Boolean(profile.is_active),
    },
    supabase,
  };
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const { user } = await getCurrentUserWithClient();
  return user;
}

export async function requireAuthenticatedPage(
  allowedRoles?: readonly UserRole[],
): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    redirect(ROLE_HOME_PATH[user.role]);
  }
  return user;
}

export async function requireApiAuth(
  request: Request,
  options: {
    allowedRoles: readonly UserRole[];
    checkCsrf?: boolean;
  },
): Promise<
  | {
      ok: true;
      user: AuthenticatedUser;
      supabase: NonNullable<
        Awaited<ReturnType<typeof getCurrentUserWithClient>>["supabase"]
      >;
      requestId: string;
    }
  | {
      ok: false;
      response: NextResponse;
    }
> {
  let resolvedSupabase: Awaited<
    ReturnType<typeof getCurrentUserWithClient>
  >["supabase"] = null;

  const result = await evaluateApiAuth(request, {
    allowedRoles: options.allowedRoles,
    checkCsrf: options.checkCsrf,
    resolveUser: async () => {
      const { user, supabase } = await getCurrentUserWithClient();
      resolvedSupabase = supabase;
      return user;
    },
  });

  if (!result.ok) {
    return result;
  }

  if (!resolvedSupabase) {
    throw new Error("Supabase server client gagal diinisialisasi.");
  }

  return {
    ok: true,
    user: result.user,
    supabase: resolvedSupabase,
    requestId: result.requestId,
  };
}
