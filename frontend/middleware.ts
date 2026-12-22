import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  deploymentOrigin,
  hasSession,
  options,
  readerRedirect,
  sessionName,
} from "./lib/session";

// Persist token refreshes before Server Components read the account.
// API handlers can write their own cookies. Guests never contact Supabase.
export async function middleware(req: NextRequest) {
  const target = readerRedirect(req.method, req.headers, req.nextUrl);
  if (target) {
    return NextResponse.redirect(target, {
      status: 308,
      headers: {
        "Cache-Control": req.nextUrl.search
          ? "private, no-store"
          : "private, max-age=86400",
        "Referrer-Policy": "no-referrer",
        Vary: "X-Anvyrith-Entry, RSC",
      },
    });
  }
  let response = NextResponse.next({ request: req });
  const url = process.env.SUPABASE_URL;
  const key =
    process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (
    !url ||
    !key ||
    !hasSession(req.cookies.getAll()) ||
    req.nextUrl.origin !==
      deploymentOrigin(
        req.headers,
        process.env.ANVYRITH_ORIGIN?.trim(),
        process.env.ANVYRITH_CUSTOM_ORIGIN,
      )
  )
    return response;
  const db = createServerClient(url, key, {
    cookieOptions: { name: sessionName, ...options },
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll(list, headers) {
        for (const c of list) req.cookies.set(c.name, c.value);
        const previous = response.cookies.getAll();
        response = NextResponse.next({ request: req });
        for (const c of previous) response.cookies.set(c);
        for (const c of list)
          response.cookies.set(c.name, c.value, { ...c.options, ...options });
        for (const [k, v] of Object.entries(headers))
          response.headers.set(k, v);
      },
    },
  });
  // Only the server-side getUser check in account() grants access.
  await db.auth.getClaims().catch(() => null);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: [
    "/",
    "/chat/:path*",
    "/docs/:path*",
    "/history/:path*",
    "/discover/:path*",
    "/upload/:path*",
    "/privacy",
    "/eval",
  ],
};
