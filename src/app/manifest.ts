import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Academia",
    short_name: "Academia",
    description: "Your academic life, intelligently organized.",
    start_url: "/overview",
    display: "standalone",
    background_color: "#F8F9FB",
    theme_color: "#F8F9FB",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-maskable.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
