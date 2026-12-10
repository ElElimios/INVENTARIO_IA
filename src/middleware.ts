import { type NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth-session";

const PUBLIC_PATHS = new Set(["/login", "/robots.txt"]);

function withNoIndexHeaders(response: NextResponse): NextResponse {
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return response;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/favicon.ico"
  ) {
    return withNoIndexHeaders(NextResponse.next());
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (PUBLIC_PATHS.has(pathname)) {
    if (pathname === "/login" && session) {
      return withNoIndexHeaders(NextResponse.redirect(new URL("/", req.url)));
    }
    return withNoIndexHeaders(NextResponse.next());
  }

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return withNoIndexHeaders(
        NextResponse.json({ error: "Sesión no iniciada o expirada." }, { status: 401 })
      );
    }
    const loginUrl = new URL("/login", req.url);
    return withNoIndexHeaders(NextResponse.redirect(loginUrl));
  }

  return withNoIndexHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
