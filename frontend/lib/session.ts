export const options = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
};
export const sessionName = "av-auth";
export function hasSession(cookies: { name: string }[]) {
  return cookies.some(({ name }) => /^av-auth(?:\.\d+)?$/.test(name));
}
export function authConfig(env: Record<string, string | undefined>) {
  const origin = env.ANVYRITH_ORIGIN?.trim();
  const url = env.SUPABASE_URL?.trim();
  const publishable =
    env.SUPABASE_PUBLISHABLE_KEY?.trim() || env.SUPABASE_ANON_KEY?.trim();
  const secret =
    env.SUPABASE_SECRET_KEY?.trim() || env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const configured = !!(
    origin &&
    origin.startsWith("https://") &&
    URL.canParse(origin) &&
    new URL(origin).origin === origin &&
    url &&
    url.startsWith("https://") &&
    URL.canParse(url) &&
    publishable &&
    secret &&
    secret !== publishable &&
    env.STUDIO_ENCRYPTION_KEY?.match(/^[a-f0-9]{64}$/i)
  );
  return { origin, url, publishable, secret, configured };
}

export const readerOrigin = "https://anvyrith.deluxedotterel64.chatgpt.site";
// Only enable the new host after DNS ownership and the OAuth callback have
// been verified. Never build callback URLs from forwarded headers.
const customOrigin = "https://anvyrith.dpdns.org";
export function deploymentOrigin(
  headers: Headers,
  canonical: string | undefined,
  custom: string | undefined,
) {
  if (
    canonical === "https://anvyrith.vercel.app" &&
    custom?.trim() === customOrigin &&
    headers.get("host")?.toLowerCase() === "anvyrith.dpdns.org"
  )
    return customOrigin;
  return canonical;
}

function isReaderRequest(headers: Headers) {
  return headers.get("x-anvyrith-entry") === "synced-reader";
}
export function accountOrigin(headers: Headers, canonical: string) {
  if (canonical === customOrigin) return customOrigin;
  return isReaderRequest(headers) ? readerOrigin : canonical;
}

const legacyHost = "anvyrith.vercel.app";
const readerPages = new Set([
  "/",
  "/chat",
  "/docs",
  "/discover",
  "/history",
  "/privacy",
  "/upload",
  "/eval",
]);

// The public reader fetches these same pages from Vercel. Treat its marker
// solely as a routing hint. Session verification still runs on those requests.
export function readerRedirect(
  method: string,
  headers: Headers,
  url: Pick<URL, "pathname" | "searchParams">,
) {
  if (
    (method !== "GET" && method !== "HEAD") ||
    headers.get("host")?.toLowerCase() !== legacyHost ||
    isReaderRequest(headers) ||
    headers.get("rsc") === "1" ||
    !readerPages.has(url.pathname)
  )
    return null;
  const target = new URL(readerOrigin);
  target.pathname = url.pathname;
  // Keep study links, never forward arbitrary URLs or OAuth credentials.
  for (const key of [
    "doc",
    "entry",
    "tool",
    "via",
    "sample",
    "start",
    "sync",
    "account",
    "error",
    "error_code",
  ]) {
    const value = url.searchParams.get(key);
    if (value !== null) target.searchParams.set(key, value);
  }
  return target;
}
