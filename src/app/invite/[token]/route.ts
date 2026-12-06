import { NextResponse, type NextRequest } from "next/server";
import { INVITE_COOKIE, isInviteToken } from "@/lib/portal/rules";

/**
 * Portal invite links (/invite/<token>) from WhatsApp or email. The token is
 * kept in an http-only cookie for 14 days so it survives sign-up and email
 * confirmation, then the family connects it at /portal/invite.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const url = request.nextUrl.clone();
  url.search = "";
  if (!isInviteToken(token)) {
    url.pathname = "/login";
    url.searchParams.set("error", "invite");
    return NextResponse.redirect(url);
  }
  url.pathname = "/portal/invite";
  const response = NextResponse.redirect(url);
  response.cookies.set(INVITE_COOKIE, token, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: 14 * 24 * 3600,
  });
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
