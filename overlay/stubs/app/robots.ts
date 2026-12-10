import type { MetadataRoute } from "next";

import { absoluteUrl, getSiteOrigin } from "@/lib/site/site-origin";

export default function robots(): MetadataRoute.Robots {
  let host: string | undefined;
  try {
    host = new URL(getSiteOrigin()).host;
  } catch {
    host = undefined;
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/"],
        disallow: [
          "/dashboard/",
          "/admin/",
          "/api/",
          "/onboarding",
          "/welcome/",
          "/platform-invite/",
          "/join/",
          "/setup",
        ],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
    host,
  };
}
