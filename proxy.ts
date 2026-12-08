import { NextResponse, type NextRequest } from "next/server";
import { ORG_COOKIE, sessionToken } from "@/lib/orgAuth";

// Protects every /org page except the public login and registration pages.
const PUBLIC = new Set(["/org/login", "/org/register"]);

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const authed = request.cookies.get(ORG_COOKIE)?.value === (await sessionToken());

  if (pathname === "/org/login" && authed) return NextResponse.redirect(new URL("/org", request.url));
  if (!PUBLIC.has(pathname) && !authed) return NextResponse.redirect(new URL("/org/login", request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/org", "/org/:path*"],
};
