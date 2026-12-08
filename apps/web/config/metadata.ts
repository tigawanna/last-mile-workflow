import type { Metadata, Viewport } from "next";

const siteUrl = "https://lastmile.app"; 

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),

  title: {
    default: "Last Mile | WhatsApp Payment Capture and Reconciliation",
    template: "%s | Last Mile",
  },

  description:
    "Last Mile turns forwarded WhatsApp payment messages into structured records. Payments are auto captured, human verified, and reconciled against bank statements every month.",

  applicationName: "Last Mile",

  keywords: [
    "WhatsApp payment capture",
    "payment message parsing",
    "payment reconciliation",
    "mobile money reconciliation",
    "receipt OCR",
    "payment confirmation automation",
    "M-Pesa",
    "M-Pesa payments",
    "Kenya payments",
    "mobile money",
    "rent collection software",
    "tenant payment tracking",
    "payment webhooks",
    "accounting software integration",
    "WhatsApp Business API",
    "human in the loop verification",
    "bank statement matching",
    "accounts receivable automation",
    "property management software",
    "fintech workflow automation",
  ],

  authors: [{ name: "Last Mile", url: siteUrl }],
  creator: "Last Mile",
  publisher: "Last Mile",
  category: "finance",

  alternates: {
    canonical: "/",
  },

  openGraph: {
    type: "website",
    locale: "en_KE",
    url: siteUrl,
    siteName: "Last Mile",
    title: "Last Mile | WhatsApp Payment Capture and Reconciliation",
    description:
      "Capture payment confirmations from WhatsApp automatically, emit webhooks to your accounting software, track every payment, and reconcile monthly against bank records.",
  },

  twitter: {
    card: "summary_large_image",
    title: "Last Mile | WhatsApp Payment Capture and Reconciliation",
    description:
      "Parse WhatsApp payment confirmations automatically, sync to accounting via webhooks, and reconcile monthly with bank records.",
  },

  appleWebApp: {
    capable: true,
    title: "Last Mile",
    statusBarStyle: "default",
  },

  formatDetection: {
    telephone: false,
    email: false,
    address: false,
  },

  referrer: "origin-when-cross-origin",

  verification: {
    google: "REPLACE_WITH_GOOGLE_SITE_VERIFICATION_CODE",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};
