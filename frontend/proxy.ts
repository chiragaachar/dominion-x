import { NextResponse, NextRequest } from "next/server";
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const origin = process.env.NEXT_PUBLIC_API_URL || "";
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'nonce-" +
      nonce +
      "' 'strict-dynamic'" +
      (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "connect-src 'self' " +
      (process.env.NEXT_PUBLIC_SUPABASE_URL || "") +
      " " +
      origin +
      " " +
      origin.replace(/^http/, "ws"),
    "frame-src 'self' https://widget.myfxbook.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");
  const h = new Headers(request.headers);
  h.set("Content-Security-Policy", policy);
  const r = NextResponse.next({ request: { headers: h } });
  r.headers.set("Content-Security-Policy", policy);
  r.headers.set("Cache-Control", "private, no-store");
  return r;
}
export const config = { matcher: ["/"] };
