import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "NotebookLM – Quellen verstehen",
    template: "%s · NotebookLM",
  },
  description:
    "Quellengestützte Recherche, Chat mit Zitaten, Studio-Ausgaben und Audio-Übersichten – auf Deutsch.",
  applicationName: "NotebookLM",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body className={manrope.variable}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
