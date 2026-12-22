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
// The edge selects between two fixed callback URLs. It cannot supply a URL,
// authenticate a user, or replace the verified workspace owner.
export function accountOrigin(headers: Headers, canonical: string) {
  return headers.get("x-anvyrith-entry") === "synced-reader"
    ? readerOrigin
    : canonical;
}
