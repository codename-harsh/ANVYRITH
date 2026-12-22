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
  "/eval",
]);
const offline = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Reconnect · ANVYRITH</title>
<style>
*{box-sizing:border-box}body{margin:0;display:grid;place-items:center;min-height:100svh;background:radial-gradient(ellipse at 78% 20%,#0c3b40,transparent 55%),#090e12;color:#f3fffe;font:16px/1.55 system-ui,sans-serif}main{width:min(92%,34rem);padding:clamp(22px,6vw,48px);border:1px solid #91e8d944;border-radius:24px;background:#142429b0}b{letter-spacing:.12em;font-size:13px;color:#98eee1}h1{font-size:clamp(32px,6vw,46px);line-height:1.04;letter-spacing:-.05em;font-weight:500}p{color:#c4d9d7}button{background:#9deddf;padding:14px 27px;border:0;border-radius:40px;color:#072225;font:inherit;cursor:pointer}button:focus-visible{outline:3px solid white;outline-offset:4px}
</style></head><body>
<main><b>ANVYRITH</b><h1>Connection interrupted.</h1>
<p role="status">We’ll check the connection and reopen this page automatically.</p>
<button>Try again</button></main>
<script>
  const statusLine = document.querySelector('[role="status"]');
  const button = document.querySelector("button");
  let timer, checking = false, attempts = 0, leaving = false;
  function reload() {
    leaving = true;
    clearTimeout(timer);
    button.disabled = true;
    location.reload();
  }
  function schedule() {
    clearTimeout(timer);
    if (leaving || document.hidden) return;
    if (!navigator.onLine) {
      statusLine.textContent = "You’re offline. This page will reopen when you reconnect.";
      return;
    }
    if (attempts >= 6) {
      statusLine.textContent = "Still unreachable. Try a different network, then select Try again.";
      return;
    }
    const seconds = Math.min(30, 2 ** (attempts + 1));
    statusLine.textContent = "We’ll check again in " + seconds + " seconds and reopen this page when it’s reachable.";
    timer = setTimeout(check, seconds * 1000);
  }
  async function check() {
    if (checking || leaving || document.hidden) return;
    clearTimeout(timer);
    checking = true;
    statusLine.textContent = "Checking connection…";
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 4500);
    try {
      // HEAD bypasses this worker. Do not send document IDs or the original query.
      const response = await fetch(location.pathname, {
        method: "HEAD", cache: "no-store", credentials: "omit", redirect: "error",
        referrerPolicy: "no-referrer", signal: controller.signal
      });
      if (response.ok && response.headers.get("content-type")?.startsWith("text/html")) {
        // A healthy HEAD can still precede a failed GET. Bound automatic reloads.
        if (history.state?.avReconnecting) {
          statusLine.textContent = "The page still didn’t load. Try again or switch networks.";
          return;
        }
        history.replaceState({ ...history.state, avReconnecting: true }, "");
        reload();
        return;
      }
    } catch { /* A failed probe should leave the retry button usable. */ }
    finally {
      clearTimeout(deadline);
      checking = false;
    }
    attempts++;
    schedule();
  }
  button.onclick = () => {
    history.replaceState(null, "");
    reload();
  };
  window.addEventListener("online", () => { attempts = 0; check(); });
  window.addEventListener("offline", schedule);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearTimeout(timer);
    else check();
  });
  schedule();
</script>
</body></html>`;

function reconnect() {
  return new Response(offline, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy":
        "default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function attempt(request, deadline) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deadline);
  try {
    return await fetch(request, {
      signal: AbortSignal.any([controller.signal, request.signal]),
    });
  } finally {
    // Only time out the handshake and headers, never a streaming response.
    clearTimeout(timer);
  }
}

async function read(request) {
  const navigation = request.mode === "navigate";
  for (const retry of [false, true]) {
    request.signal.throwIfAborted();
    try {
      const response = await attempt(request, retry ? 7000 : 4500);
      // Respect rate limits, deliberate maintenance windows and auth errors.
      if (
        ![502, 503, 504].includes(response.status) ||
        response.headers.has("Retry-After")
      )
        return response;
      if (retry && !navigation) return response;
      void response.body?.cancel().catch(() => {});
    } catch (error) {
      if (request.signal.aborted || (!navigation && retry)) throw error;
    }
    if (self.navigator?.onLine === false && navigation) break;
    if (!retry) await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return reconnect();
}

// Apply new recovery logic even to existing tabs, without a manual reload.
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const r = event.request;
  if (r.method !== "GET") return;
  const url = new URL(r.url);
  if (url.origin !== self.location.origin) return;
  // Once this update reaches an existing installation, plain bookmarks can
  // move to the reader even if the old network route goes down again.
  // Leave query filtering, RSC requests and auth to the server.
  if (
    url.origin === "https://anvyrith.vercel.app" &&
    r.mode === "navigate" &&
    pages.has(url.pathname) &&
    !url.search
  ) {
    event.respondWith(
      Response.redirect(
        "https://anvyrith.deluxedotterel64.chatgpt.site" + url.pathname,
        308,
      ),
    );
    return;
  }
  if (!AbortSignal.any) return;
  const page =
    pages.has(url.pathname) &&
    (r.mode === "navigate" || r.headers.get("RSC") === "1");
  const asset =
    url.pathname.startsWith("/_next/static/") &&
    ["script", "style", "font"].includes(r.destination);
  if (!page && !asset) return;
  if (
    [
      "code",
      "state",
      "token",
      "access_token",
      "refresh_token",
      "account",
      "error",
      "error_code",
    ].some((key) => url.searchParams.has(key))
  )
    return;
  event.respondWith(read(r));
});
