import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, verifySession, type Role } from "@/lib/roleAuth";

// Keeps the four areas apart. Citizens have no login. Each of the other three areas has its own
// httpOnly cookie, signed on the server with the role and account, so one role's cookie never opens another area:
//   /org/*        needs the organization cookie (login and register are public)
//   /admin/*      needs the admin cookie      (login is public)
//   /volunteer/*  needs the volunteer cookie  (login and register are public)
// Old /ngo links are sent permanently to /org.

interface Area {
  prefix: string;
  role: Role;
  login: string;
  open: string[];
}

const AREAS: Area[] = [
  { prefix: "/org", role: "ngo", login: "/org/login", open: ["/org/login", "/org/register"] },
  { prefix: "/admin", role: "admin", login: "/admin/login", open: ["/admin/login"] },
  { prefix: "/volunteer", role: "volunteer", login: "/volunteer/login", open: ["/volunteer/login", "/volunteer/register"] },
];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname === "/ngo" || pathname.startsWith("/ngo/")) {
    return NextResponse.redirect(new URL(`${pathname.replace(/^\/ngo/, "/org")}${search}`, request.url), 308);
  }

  const area = AREAS.find((a) => pathname === a.prefix || pathname.startsWith(`${a.prefix}/`));
  if (!area) return NextResponse.next();

  const authed = (await verifySession(area.role, request.cookies.get(COOKIE[area.role])?.value)) !== null;
  // ?switch=1 lets a logged-in browser reach the login page to sign in as a different account (each tab
  // keeps its own identity, see lib/session.ts).
  if (pathname === area.login && authed && !request.nextUrl.searchParams.has("switch")) return NextResponse.redirect(new URL(area.prefix, request.url));
  if (!area.open.includes(pathname) && !authed) return NextResponse.redirect(new URL(area.login, request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/org", "/org/:path*", "/ngo", "/ngo/:path*", "/admin", "/admin/:path*", "/volunteer", "/volunteer/:path*"],
};
