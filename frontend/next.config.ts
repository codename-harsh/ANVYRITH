import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: { unoptimized: true },
  webpack(config, { isServer, webpack }) {
    // PptxGenJS declares these server-only imports disabled in its browser map.
    if (!isServer)
      config.plugins.push(
        new webpack.IgnorePlugin({
          resourceRegExp: /^node:(fs|https)$/,
          contextRegExp: /pptxgenjs/,
        }),
      );
    return config;
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), geolocation=(), microphone=(self)",
          },
          { key: "Referrer-Policy", value: "same-origin" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
          },
        ],
      },
      {
        source: "/reconnect.js",
        headers: [{ key: "Cache-Control", value: "no-cache, must-revalidate" }],
      },
      ...[
        ...[1, 2, 3, 4].flatMap((i) => [
          `/glass-${i}.webp`,
          `/glass-${i}-dusk.webp`,
        ]),
        "/liquid-pages.mp4",
        "/pages-dusk.webp",
        "/pages.webp",
        "/pages-tall-dusk.webp",
        "/pages-tall.webp",
        "/alpine-lakes.pdf",
        "/dusk.webp",
        "/ocr/:path*",
      ].map((source) => ({
        source,
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      })),
    ];
  },
};

export default nextConfig;
