import type { Metadata, Viewport } from "next";
import { Alexandria, Geist, Geist_Mono } from "next/font/google";
import { langBootScript } from "@/lib/i18n/I18nProvider";
import { Providers } from "./providers";
import "./globals.css";

// Latin text and UI. Variable: every weight from one file.
const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

// Ticket numbers, counters, times and statistics.
const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

// Arabic, variable, set lighter than its default colour (see globals.css).
const alexandria = Alexandria({
  subsets: ["arabic"],
  variable: "--font-alexandria",
  display: "swap",
});

export const metadata: Metadata = {
  title: "GEDAMAK — File d’attente numérique",
  description: "Prenez votre ticket à distance, suivez votre tour en direct et présentez-vous au bon moment.",
  applicationName: "GEDAMAK",
  openGraph: {
    title: "GEDAMAK — قدّامك",
    description: "Votre temps compte. Attendez autrement. · وقتك مهم، وانتظارك أصبح أكثر ذكاءً.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#041020",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" dir="ltr" className={`${geist.variable} ${geistMono.variable} ${alexandria.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: langBootScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
