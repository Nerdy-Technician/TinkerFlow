import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { headers } from "next/headers";
import Script from "next/script";
import { themeScript } from "@/lib/theme";
import "./globals.css";

const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "TinkerFlow",
  description: "Upload an API spec and call it from a workflow.",
  icons: { icon: "/brand/icon.svg" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" className={`${plexSans.variable} ${plexMono.variable} h-full`} suppressHydrationWarning>
      <body className="min-h-full">
        <Script id="tinkerflow-theme" strategy="beforeInteractive" nonce={nonce}>
          {themeScript}
        </Script>
        {children}
      </body>
    </html>
  );
}
