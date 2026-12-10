import type { Metadata, Viewport } from "next";
import { Alexandria, Geist, IBM_Plex_Sans_Arabic } from "next/font/google";
import { langBootScript } from "@/lib/i18n/I18nProvider";
import { Providers } from "./providers";
import "./globals.css";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

const alexandria = Alexandria({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-alexandria",
  display: "swap",
});

const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-ar",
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
  themeColor: "#0A1A2B",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" dir="ltr" className={`${geist.variable} ${alexandria.variable} ${plexArabic.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: langBootScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
