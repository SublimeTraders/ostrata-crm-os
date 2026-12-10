import type { NextConfig } from "next";
import { loadEnvConfig } from "@next/env";
import createNextIntlPlugin from "next-intl/plugin";
import path from "path";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

/**
 * Load `.env*` from this app and the repo root (monorepo).
 */
const cwd = process.cwd();
loadEnvConfig(path.resolve(cwd, ".."));
loadEnvConfig(cwd);

/** Same URL/key under both names so server and client builds stay in sync.*/
const supabaseUrl =
  process.env.SUPABASE_URL?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  process.env.SUPABASE_ANON_KEY?.trim();

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
        ],
      },
    ];
  },
  output: "standalone",
  productionBrowserSourceMaps: false,
  // App lives in `ostrata/`; parent repo may have env files but no npm workspace.
  serverExternalPackages: [
    "pdf-parse",
    "pdfjs-dist",
    "@napi-rs/canvas",
    "googleapis",
    "googleapis-common",
    "gaxios",
  ],
  // Production server actions default to 1MB; workspace avatars allow 2MB and record attachments 10MB.
  experimental: {
    serverActions: {
      bodySizeLimit: "12mb",
    },
    // Next 16.3.4 SSR reads this with no fallback. Missing object 500s every page
    // (`Cannot read properties of undefined (reading 'validationLevel')`).
    instantInsights: {
      validationLevel: "warning",
    },
  },
  turbopack: {
    root: cwd,
  },
  async redirects() {
    return [
      { source: "/signup", destination: "/register", permanent: false },
      { source: "/start", destination: "/register", permanent: false },
      { source: "/trial", destination: "/register", permanent: false },
      { source: "/fr/essai", destination: "/fr/inscription", permanent: false },
      { source: "/fr/demarrer", destination: "/fr/inscription", permanent: false },
      { source: "/fr/signup", destination: "/fr/inscription", permanent: false },
      { source: "/fr/start", destination: "/fr/inscription", permanent: false },
      { source: "/fr/trial", destination: "/fr/inscription", permanent: false },
      { source: "/pricing", destination: "/plans", permanent: true },
      { source: "/pricing/:code", destination: "/plans/:code", permanent: true },
      { source: "/fr/tarifs", destination: "/fr/plans", permanent: true },
      { source: "/fr/tarifs/:code", destination: "/fr/plans/:code", permanent: true },
      { source: "/dashboard/chat", destination: "/dashboard/operations", permanent: false },
      { source: "/dashboard/users", destination: "/dashboard/members", permanent: false },
      { source: "/dashboard/users/new", destination: "/dashboard/members/new", permanent: false },
      { source: "/dashboard/users/:userId", destination: "/dashboard/members/user/:userId", permanent: false },
      { source: "/use-cases/model-your-crm", destination: "/use-cases/manage-deal-pipeline", permanent: true },
      { source: "/use-cases/run-operations-with-ai", destination: "/use-cases/log-calls-and-follow-ups", permanent: true },
      { source: "/use-cases/build-live-views", destination: "/use-cases/run-weekly-pipeline-review", permanent: true },
      { source: "/use-cases/control-permissions", destination: "/use-cases/hand-off-deals-safely", permanent: true },
      { source: "/use-cases/integrate-your-stack", destination: "/use-cases/prep-for-customer-meetings", permanent: true },
      { source: "/use-cases/scale-workspaces", destination: "/use-cases/onboard-new-hires", permanent: true },
      { source: "/use-cases/manage-freelance-clients", destination: "/verticals/freelancers", permanent: true },
      { source: "/use-cases/track-freelance-projects", destination: "/verticals/freelancers", permanent: true },
      { source: "/use-cases/catalog-products-and-services", destination: "/verticals/freelancers", permanent: true },
      { source: "/use-cases/send-and-track-quotes", destination: "/verticals/freelancers", permanent: true },
    ];
  },
  async headers() {
    return [
      // Homepage - both EN (/) and FR (/fr)
      {
        source: "/",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400",
          },
        ],
      },
      {
        source: "/fr",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400",
          },
        ],
      },
      // Plans - EN and FR
      {
        source: "/plans",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=300, stale-while-revalidate=3600",
          },
        ],
      },
      {
        source: "/fr/plans",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=300, stale-while-revalidate=3600",
          },
        ],
      },
      // Features - EN and FR
      {
        source: "/features/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400",
          },
        ],
      },
      {
        source: "/fr/fonctionnalites/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400",
          },
        ],
      },
      // Use cases - EN and FR
      {
        source: "/use-cases/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400",
          },
        ],
      },
      {
        source: "/fr/cas-d-usage/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400",
          },
        ],
      },
      // Verticals - EN and FR
      {
        source: "/verticals/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400",
          },
        ],
      },
      {
        source: "/fr/secteurs/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400",
          },
        ],
      },
      // Help - EN and FR
      {
        source: "/help",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=1800, stale-while-revalidate=3600",
          },
        ],
      },
      {
        source: "/fr/aide",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=1800, stale-while-revalidate=3600",
          },
        ],
      },
      // Auth routes - force private no-store
      {
        source: "/login",
        headers: [
          {
            key: "Cache-Control",
            value: "private, no-store, no-cache, must-revalidate",
          },
        ],
      },
      {
        source: "/fr/connexion",
        headers: [
          {
            key: "Cache-Control",
            value: "private, no-store, no-cache, must-revalidate",
          },
        ],
      },
      {
        source: "/dashboard",
        headers: [
          {
            key: "Cache-Control",
            value: "private, no-store, no-cache, must-revalidate",
          },
        ],
      },
      {
        source: "/dashboard/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "private, no-store, no-cache, must-revalidate",
          },
        ],
      },
      {
        source: "/fr/tableau-de-bord",
        headers: [
          {
            key: "Cache-Control",
            value: "private, no-store, no-cache, must-revalidate",
          },
        ],
      },
      {
        source: "/fr/tableau-de-bord/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "private, no-store, no-cache, must-revalidate",
          },
        ],
      },
    ];
  },
  env: {
    ...(supabaseUrl
      ? { SUPABASE_URL: supabaseUrl, NEXT_PUBLIC_SUPABASE_URL: supabaseUrl }
      : {}),
    ...(supabaseAnonKey
      ? {
          SUPABASE_ANON_KEY: supabaseAnonKey,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: supabaseAnonKey,
        }
      : {}),
  },
};

export default withNextIntl(nextConfig);
