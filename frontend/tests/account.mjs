import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accountOrigin,
  authConfig,
  deploymentOrigin,
  hasSession,
  readerRedirect,
  readerOrigin,
} from "../lib/session.ts";
import { authReturn, googleFailure } from "../lib/auth-return.ts";
const config = {
  ANVYRITH_ORIGIN: "https://anvyrith.vercel.app",
  SUPABASE_URL: "https://project.supabase.co",
  SUPABASE_SECRET_KEY: "private-test",
  SUPABASE_PUBLISHABLE_KEY: "public-test",
  STUDIO_ENCRYPTION_KEY: "f".repeat(64),
};
test("legacy page links move to the reader, preserving only study and status parameters", () => {
  const headers = new Headers({ host: "anvyrith.vercel.app" });
  for (const path of [
    "/",
    "/chat",
    "/docs",
    "/history",
    "/discover",
    "/upload",
    "/privacy",
    "/eval",
  ]) {
    const original = new URL(path, config.ANVYRITH_ORIGIN);
    assert.equal(
      readerRedirect("HEAD", headers, original).href,
      readerOrigin + path,
    );
  }
  const url = new URL(
    "/chat?doc=a%26b&tool=map&code=secret&state=private&access_token=secret&next=https://example.org",
    config.ANVYRITH_ORIGIN,
  );
  assert.equal(
    readerRedirect("GET", headers, url).href,
    readerOrigin + "/chat?doc=a%26b&tool=map",
  );
});

test("reader origin fetches, APIs, assets and other hosts never redirect", () => {
  const headers = new Headers({ host: "anvyrith.vercel.app" });
  const url = new URL("/", config.ANVYRITH_ORIGIN);
  for (const path of [
    "/api/account?action=signed",
    "/api/workspace",
    "/_next/static/bundle.js",
    "/reconnect.js",
    "//example.org",
  ]) {
    assert.equal(
      readerRedirect("GET", headers, new URL(config.ANVYRITH_ORIGIN + path)),
      null,
    );
  }
  assert.equal(readerRedirect("POST", headers, url), null);
  for (const override of [
    { "x-anvyrith-entry": "synced-reader" },
    { rsc: "1" },
    { host: new URL(readerOrigin).host },
    { host: "localhost:3000" },
  ]) {
    const request = new Headers({ host: "anvyrith.vercel.app", ...override });
    assert.equal(readerRedirect("GET", request, url), null);
  }
});

test("Vercel integration and manually provisioned Supabase both enable accounts", () => {
  assert.ok(authConfig(config).configured);
  assert.ok(
    authConfig({
      ...config,
      SUPABASE_SECRET_KEY: undefined,
      SUPABASE_SERVICE_ROLE_KEY: "private-test",
    }).configured,
  );
  for (const k of Object.keys(config))
    assert.equal(authConfig({ ...config, [k]: undefined }).configured, false);
});
test("Only canonical HTTPS callbacks and separate server credentials enable login", () => {
  for (const url of [
    "http://example.org",
    "https://",
    "https://example.org/return",
    "https://example.org?next=x",
    "https://example.org/",
  ])
    assert.equal(
      authConfig({ ...config, ANVYRITH_ORIGIN: url }).configured,
      false,
    );
  assert.equal(
    authConfig({
      ...config,
      SUPABASE_SECRET_KEY: config.SUPABASE_PUBLISHABLE_KEY,
    }).configured,
    false,
  );
});
test("Refresh account sessions including chunked cookies, never PKCE-only sign-ins", () => {
  for (const name of ["av-auth", "av-auth.0", "av-auth.13"])
    assert.equal(hasSession([{ name }]), true);
  for (const name of ["av-auth-code-verifier", "av-link", "av-auth.0.suffix"])
    assert.equal(hasSession([{ name }]), false);
});

test("Expired Google requests on the home page offer one clean retry", () => {
  const result = authReturn(
    config.ANVYRITH_ORIGIN +
      "/?error=invalid_request&error_code=bad_oauth_state&error_description=OAuth+state+has+expired",
  );
  assert.match(result.message, /Google sign-in request expired/);
  assert.equal(result.href, config.ANVYRITH_ORIGIN + "/");
  assert.equal(authReturn(result.href), null);
});

test("Provider errors use local copy and preserve unrelated navigation", () => {
  const page = config.ANVYRITH_ORIGIN + "/chat?doc=100";
  const result = authReturn(
    page + "#error=access_denied&error_description=untrusted",
  );
  assert.match(result.message, /cancelled/);
  assert.doesNotMatch(result.message, /untrusted/);
  assert.equal(result.href, page);
  assert.equal(
    googleFailure(new URLSearchParams("error_code=bad_oauth_state")),
    "expired",
  );
  assert.equal(authReturn(page + "&account=constructor"), null);
  assert.equal(authReturn(page + "#tools"), null);
});

test("OpenRouter retries stay distinct from Google sign-in", () => {
  const page = config.ANVYRITH_ORIGIN + "/chat";
  for (const reason of ["link-expired", "link-failed", "tier"]) {
    const notice = authReturn(page + "?account=" + reason);
    assert.match(notice.message, /OpenRouter/);
    assert.equal(notice.href, page);
  }
});

test("custom domain uses its own callback only on the configured Vercel deployment", () => {
  const base = config.ANVYRITH_ORIGIN;
  const custom = "https://anvyrith.dpdns.org";
  const headers = new Headers({
    host: "anvyrith.dpdns.org",
    "x-forwarded-host": "elsewhere.test",
    "x-anvyrith-entry": "synced-reader",
  });
  assert.equal(deploymentOrigin(headers, base, undefined), base);
  assert.equal(deploymentOrigin(headers, base, "https://elsewhere.test"), base);
  assert.equal(deploymentOrigin(headers, undefined, custom), undefined);
  const active = deploymentOrigin(headers, base, custom);
  assert.equal(active, custom);
  assert.equal(accountOrigin(headers, active), custom);
  assert.equal(readerRedirect("GET", headers, new URL(custom)), null);
  for (const host of [
    "anvyrith.dpdns.org.evil.test",
    "dpdns.org",
    "anvyrith.dpdns.org:8443",
    "other.dpdns.org",
    "anvyrith.vercel.app",
  ]) {
    const h = new Headers({ host, "x-forwarded-host": "anvyrith.dpdns.org" });
    assert.equal(deploymentOrigin(h, base, custom), base);
  }
});

test("the Vercel host only selects the configured Google and OpenRouter return origins", () => {
  const base = config.ANVYRITH_ORIGIN;
  for (const entry of [
    "",
    "public-reader",
    "https://other.test",
    "synced-reader-extra",
  ]) {
    const h = new Headers({
      "x-anvyrith-entry": entry,
      "x-forwarded-host": "other.test",
    });
    assert.equal(accountOrigin(h, base), base);
  }
  assert.equal(
    accountOrigin(new Headers({ "x-anvyrith-entry": "synced-reader" }), base),
    readerOrigin,
  );
  assert.equal(readerOrigin, "https://anvyrith.deluxedotterel64.chatgpt.site");
});
