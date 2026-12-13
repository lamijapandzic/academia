import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Seher",
    short_name: "Seher",
    description: "Vaktija, islamski kalendar, mubarek noći, dove i tesbih.",
    lang: "bs",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0e3b2e",
    theme_color: "#0e3b2e",
    categories: ["lifestyle", "education"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Long-press shortcuts on Android / desktop (the closest a PWA gets to widgets).
    shortcuts: [
      { name: "Vaktija", short_name: "Vaktija", url: "/prayer", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Kalendar", short_name: "Kalendar", url: "/calendar?view=upcoming", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Ramazan", short_name: "Ramazan", url: "/ramadan", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Tesbih", short_name: "Tesbih", url: "/tasbih", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
