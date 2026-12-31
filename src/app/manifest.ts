import type { MetadataRoute } from "next";

/** Lets a phone or computer install the site as an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Boardside",
    short_name: "Boardside",
    description: "Learn chess one lesson at a time, from your first move or from your level.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#12110f",
    theme_color: "#12110f",
    categories: ["education", "games"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
