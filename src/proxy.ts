import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  canRoleAccessPath,
  getRequiredRoleForPath,
  ROLE_HOME_PATH,
} from "@/lib/auth/rbac";
import type { UserRole } from "@/types/domain";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const requiredRole = getRequiredRoleForPath(pathname);
  const isLoginRoute = pathname === "/login";

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    if (requiredRole) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({
          request: {
            headers: request.headers,
          },
        });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    if (requiredRole) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  if (requiredRole || isLoginRoute) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile || !profile.is_active) {
      if (requiredRole) {
        const inactiveUrl = request.nextUrl.clone();
        inactiveUrl.pathname = "/login";
        inactiveUrl.searchParams.set("error", "account_inactive");
        return NextResponse.redirect(inactiveUrl);
      }
      return response;
    }

    const userRole = profile.role as UserRole;
    if (isLoginRoute) {
      const homeUrl = request.nextUrl.clone();
      homeUrl.pathname = ROLE_HOME_PATH[userRole];
      homeUrl.search = "";
      return NextResponse.redirect(homeUrl);
    }

    if (requiredRole && !canRoleAccessPath(userRole, pathname)) {
      const homeUrl = request.nextUrl.clone();
      homeUrl.pathname = ROLE_HOME_PATH[userRole];
      homeUrl.search = "";
      return NextResponse.redirect(homeUrl);
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
