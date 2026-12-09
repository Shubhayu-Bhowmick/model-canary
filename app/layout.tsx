import type { Metadata } from "next";
import { Figtree, Newsreader, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  display: "swap",
});

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

const SITE = "https://model-canary.vercel.app";

const DESCRIPTION =
  "Hosted models change without a version bump. Canary runs a fixed set of prompts against them every six hours, scores the answers with code rather than an LLM, and uses a pinned control group to tell a real change from a measurement artefact.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: {
    default: "Model Canary — a regression test suite for hosted LLMs",
    template: "%s · Model Canary",
  },
  description: DESCRIPTION,
  applicationName: "Model Canary",
  keywords: [
    "LLM evaluation",
    "model drift",
    "regression testing",
    "LLM monitoring",
    "benchmark reproducibility",
    "eval harness",
    "prompt regression",
  ],
  authors: [{ name: "Shubhayu Bhowmick", url: "https://github.com/Shubhayu-Bhowmick" }],
  creator: "Shubhayu Bhowmick",
  openGraph: {
    type: "website",
    url: SITE,
    siteName: "Model Canary",
    title: "Model Canary — a regression test suite for hosted LLMs",
    description: DESCRIPTION,
    locale: "en_GB",
  },
  twitter: {
    card: "summary_large_image",
    title: "Model Canary — a regression test suite for hosted LLMs",
    description: DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
  alternates: { canonical: SITE },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${figtree.variable} ${newsreader.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-paper text-ink">{children}</body>
    </html>
  );
}
