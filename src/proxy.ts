import { NextResponse, type NextRequest } from "next/server";
import { authRequired, SESSION_COOKIE, verifyToken } from "@/server/session-token";

export function proxy(request: NextRequest) {
  if (!authRequired()) return NextResponse.next();
  const ok = verifyToken(request.cookies.get(SESSION_COOKIE)?.value);
  const isLogin = request.nextUrl.pathname === "/login";
  if (!ok && !isLogin) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  if (ok && isLogin) return NextResponse.redirect(new URL("/", request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|ico)$).*)"],
};
