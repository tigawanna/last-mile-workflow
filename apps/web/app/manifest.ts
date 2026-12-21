import type { MetadataRoute } from "next";

/** Served at /manifest.webmanifest. Icons come from the brand set in `public/`. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Last Mile Workflow",
    short_name: "Last Mile",
    description:
      "Capture rent payment proof from WhatsApp, verify it with your team, and reconcile it against the bank statement.",
    start_url: "/",
    display: "standalone",
    background_color: "#0f100f",
    theme_color: "#0f100f",
    icons: [
      {
        src: "/web-app-manifest-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/web-app-manifest-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
