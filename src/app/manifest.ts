import type { MetadataRoute } from "next";
import { site } from "@/config/site";

/** /manifest.webmanifest — install metadata and the poster grey for the browser chrome. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${site.name} — ${site.tagline}`,
    short_name: site.shortName,
    description: site.description,
    start_url: "/",
    display: "standalone",
    background_color: "#cacac7",
    theme_color: "#cacac7",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/boreline-mark.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
