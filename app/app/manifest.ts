import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OSTRATA",
    short_name: "Ostrata",
    description:
      "Define your schemas. Chat to create, search, and update records. No forms, no rigid vendor model.",
    start_url: "/",
    scope: "/",
    id: "/",
    display: "standalone",
    background_color: "#1c1f25",
    theme_color: "#1c1f25",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
