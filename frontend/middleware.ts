import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  deploymentOrigin,
  hasSession,
  legacyAlias,
  options,
  retiredEntry,
  sessionName,
} from "./lib/session";

// Persist token refreshes before Server Components read the account.
// API handlers can write their own cookies. Guests never contact Supabase.
export async function middleware(req: NextRequest) {
  // Retire the relay without forwarding cookies, queries or authentication codes.
  if (retiredEntry(req.headers)) {
    return new NextResponse(
      'This address has retired. <a href="https://anvyrith.vercel.app/?direct=1">Open ANVYRITH</a>',
      {
        status: 410,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "private, no-store",
          "Referrer-Policy": "no-referrer",
        },
      },
    );
  }
  if (legacyAlias(req.headers.get("host"))) {
    // Do not transfer query strings, OAuth codes or POST bodies between hosts.
    if (
      req.nextUrl.pathname.startsWith("/api/") ||
      !["GET", "HEAD"].includes(req.method)
    )
      return new NextResponse(null, { status: 410 });
    const target = new URL("https://anvyrith.vercel.app/?direct=1");
    target.pathname = req.nextUrl.pathname;
    return NextResponse.redirect(target, {
      status: 307,
      headers: {
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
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
    {
      source: "/api/:path*",
      has: [
        {
          type: "host",
          value:
            "(rag-shodh|s-hod-h-multilingual-rag-research-a)\\.vercel\\.app",
        },
      ],
    },
    {
      source: "/api/:path*",
      has: [
        {
          type: "header",
          key: "x-anvyrith-entry",
          value: "(synced-reader|public-reader)",
        },
      ],
    },
  ],
};
