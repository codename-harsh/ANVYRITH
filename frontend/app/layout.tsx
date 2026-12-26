import "@fontsource-variable/geist";
import { account, configured, personal } from "@/lib/server-account";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/anton/latin-400.css";
import "./globals.css";
import "./studio.css";
import "./aurora.css";
import "./research.css";
import "./motion.css";
import "./workspace.css";
import "./collection.css";
import "./study-flow.css";
import "./workspace-glass.css";
import "./workbench.css";
import "./ink.css";
import type { Metadata } from "next";
import { AuthGate } from "@/components/auth-gate";
import { Shell } from "@/components/shell";

// Resolve the runtime capability without a client-side health request.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL("https://anvyrith.dpdns.org"),
  title: "ANVYRITH: ask your PDF, see the exact line",
  authors: [
    { name: "Harsh", url: "https://www.linkedin.com/in/codenameharsh07/" },
  ],
  description:
    "Ask a PDF in English, Hindi or Hinglish and check the answer on the page it came from.",
  openGraph: {
    type: "website",
    siteName: "ANVYRITH",
    images: [{ url: "/share.jpg", width: 1200, height: 630, alt: "" }],
  },
  twitter: { card: "summary_large_image" },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await account().catch(() => undefined);
  const profile = {
    enabled: configured,
    id: user?.id || "",
    expired: user === undefined,
    connected: !!(user && (await personal(user.id).catch(() => null))),
  };
  return (
    <html lang="en">
      <body>
        <AuthGate
          profile={profile}
          cloud={
            user === null
              ? process.env.ANVYRITH_GUEST_FREE?.trim() === "confirmed" &&
                Boolean(process.env.ANVYRITH_GEMINI_API_KEY?.trim())
              : profile.connected
          }
        >
          <Shell>{children}</Shell>
        </AuthGate>
      </body>
    </html>
  );
}
