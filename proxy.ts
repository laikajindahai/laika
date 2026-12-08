import { NextResponse, type NextRequest } from "next/server";
import { ORG_COOKIE, sessionToken } from "@/lib/orgAuth";

// Protects every /org page except /org/login.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const authed = request.cookies.get(ORG_COOKIE)?.value === (await sessionToken());
  const isLogin = pathname === "/org/login";

  if (isLogin && authed) return NextResponse.redirect(new URL("/org", request.url));
  if (!isLogin && !authed) return NextResponse.redirect(new URL("/org/login", request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/org", "/org/:path*"],
};
