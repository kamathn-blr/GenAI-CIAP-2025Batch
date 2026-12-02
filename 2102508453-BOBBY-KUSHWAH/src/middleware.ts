import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const ADMIN_EMAIL = "ujwalm.guttedar@intellipaat.com";
const STAFF_EMAIL = "navaneeth.kamath@intellipaat.com";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const pathname = request.nextUrl.pathname;
  const isProtectedRoute =
    pathname.startsWith("/student") ||
    pathname.startsWith("/staff") ||
    pathname.startsWith("/admin");
  const isAuthPage = pathname.startsWith("/login") || pathname.startsWith("/register");

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    "";

  const isConfigured =
    supabaseUrl &&
    !supabaseUrl.includes("your-project") &&
    supabaseAnonKey &&
    !supabaseAnonKey.includes("your-supabase");

  if (!isConfigured) {
    if (isProtectedRoute) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return response;
  }

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value;
        },
        set(name: string, value: string, options: any) {
          request.cookies.set({ name, value, ...options });
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          response.cookies.set({ name, value, ...options });
        },
        remove(name: string, options: any) {
          request.cookies.set({ name, value: "", ...options });
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          response.cookies.set({ name, value: "", ...options });
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      if (isProtectedRoute) {
        return NextResponse.redirect(new URL("/login", request.url));
      }
      return response;
    }

    const email = (user.email || "").trim().toLowerCase();
    const role = user.user_metadata?.role as string | undefined;
    const usn = user.user_metadata?.student_id as string | undefined;

    const isValidAdmin = role === "admin" && email === ADMIN_EMAIL;
    const isValidStaff = role === "staff" && email === STAFF_EMAIL;
    const isValidStudent = role === "student" && Boolean(usn);

    if (!isValidAdmin && !isValidStaff && !isValidStudent) {
      if (isProtectedRoute) {
        return NextResponse.redirect(new URL("/login", request.url));
      }
      return response;
    }

    const homeForRole = isValidAdmin ? "/admin" : isValidStaff ? "/staff" : "/student";

    if (isAuthPage) {
      return NextResponse.redirect(new URL(homeForRole, request.url));
    }

    const isComplaintDetail = pathname.startsWith("/student/complaints/");

    if (isValidStudent && (pathname.startsWith("/admin") || pathname.startsWith("/staff"))) {
      return NextResponse.redirect(new URL("/student", request.url));
    }

    if (isValidStaff && (pathname.startsWith("/admin") || (pathname.startsWith("/student") && !isComplaintDetail))) {
      return NextResponse.redirect(new URL("/staff", request.url));
    }

    if (isValidAdmin && (pathname.startsWith("/staff") || (pathname.startsWith("/student") && !isComplaintDetail))) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
  } catch {
    if (isProtectedRoute) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
