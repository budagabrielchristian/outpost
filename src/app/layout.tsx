import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Suspense } from "react";
import { SettingsProvider, THEME_BOOT_SCRIPT } from "@/lib/settings";
import { SidebarView } from "@/components/shell/Sidebar";
import { ViewerSidebar } from "@/components/shell/ViewerSidebar";
import { SessionProvider } from "@/lib/data/session";
import { OnboardingGate } from "@/components/shell/OnboardingGate";
import { SpotlightTracker } from "@/components/fx/SpotlightTracker";
import { LessonWatcher } from "@/components/shell/LessonWatcher";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Outpost", template: "%s · Outpost" },
  description: "Train chess with your coach: play bots, learn openings, solve puzzles.",
  // Link previews (WhatsApp, Discord, X) need full image URLs.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  openGraph: { siteName: "Outpost", type: "website" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full">
        <SettingsProvider>
          <SessionProvider>
          <div className="flex min-h-dvh">
            <Suspense fallback={<SidebarView viewer={null} authEnabled={false} pathname="" />}>
              <ViewerSidebar />
            </Suspense>
            <main className="min-w-0 flex-1 pt-12 pb-20 md:pt-0 md:pb-0">{children}</main>
            <Suspense fallback={null}>
              <OnboardingGate />
            </Suspense>
            <Suspense fallback={null}>
              <LessonWatcher />
            </Suspense>
          </div>
          </SessionProvider>
        </SettingsProvider>
        <SpotlightTracker />
        <div className="grain" aria-hidden />
      </body>
    </html>
  );
}
