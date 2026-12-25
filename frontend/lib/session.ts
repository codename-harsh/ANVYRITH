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

export function retiredEntry(headers: Headers) {
  const entry = headers.get("x-anvyrith-entry");
  return entry === "synced-reader" || entry === "public-reader";
}

export function legacyAlias(host: string | null) {
  return (
    host === "rag-shodh.vercel.app" ||
    host === "s-hod-h-multilingual-rag-research-a.vercel.app"
  );
}
