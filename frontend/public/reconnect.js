// Network only. Never persist pages, files, API responses or account data.
// Only retry safe reads on a failed connection, never submissions or auth.
const pages = new Set([
  "/",
  "/chat",
  "/upload",
  "/docs",
  "/discover",
  "/history",
  "/privacy",
]);
const offline = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Reconnect · ANVYRITH</title>
<style>
*{box-sizing:border-box}body{margin:0;display:grid;place-items:center;min-height:100svh;background:radial-gradient(ellipse at 78% 20%,#0c3b40,transparent 55%),#090e12;color:#f3fffe;font:16px/1.55 system-ui,sans-serif}main{width:min(92%,34rem);padding:clamp(22px,6vw,48px);border:1px solid #91e8d944;border-radius:24px;background:#142429b0}b{letter-spacing:.12em;font-size:13px;color:#98eee1}h1{font-size:clamp(32px,6vw,46px);line-height:1.04;letter-spacing:-.05em;font-weight:500}p{color:#c4d9d7}button{background:#9deddf;padding:14px 27px;border:0;border-radius:40px;color:#072225;font:inherit;cursor:pointer}button:focus-visible{outline:3px solid white;outline-offset:4px}
</style></head><body>
<main><b>ANVYRITH</b><h1>Connection interrupted.</h1><p>We couldn’t reach the site. Check your connection or try again in a moment. This page will retry when you come back online.</p>
<button>Try again</button></main>
<script>const retry=()=>location.reload();document.querySelector("button").onclick=retry;window.addEventListener("online",retry,{once:true});</script>
</body></html>`;

async function attempt(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9500);
  try {
    return await fetch(request, {
      signal: AbortSignal.any([controller.signal, request.signal]),
    });
  } finally {
    // After headers arrive, let the browser stream the page without a deadline.
    clearTimeout(timer);
  }
}
async function read(request) {
  try {
    return await attempt(request);
  } catch (error) {
    if (request.signal.aborted) throw error;
    await new Promise((resolve) => setTimeout(resolve, 400));
    try {
      return await attempt(request);
    } catch (retryError) {
      if (request.mode !== "navigate" || request.signal.aborted)
        throw retryError;
      return new Response(offline, {
        status: 503,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "private, no-store",
          "Content-Security-Policy":
            "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
          "Referrer-Policy": "no-referrer",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
  }
}
self.addEventListener("fetch", (event) => {
  const r = event.request;
  if (r.method !== "GET" || !AbortSignal.any) return;
  const url = new URL(r.url);
  if (url.origin !== self.location.origin || !pages.has(url.pathname)) return;
  if (r.mode !== "navigate" && r.headers.get("RSC") !== "1") return;
  event.respondWith(read(r));
});
