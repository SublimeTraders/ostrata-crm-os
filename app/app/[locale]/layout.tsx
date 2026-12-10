import { headers } from "next/headers";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { ChatGptAdsPixel } from "@/components/analytics/ChatGptAdsPixel";
import { CookieConsentBanner } from "@/components/analytics/CookieConsentBanner";
import { GoogleAnalytics } from "@/components/analytics/GoogleAnalytics";
import { MetaPixel } from "@/components/analytics/MetaPixel";
import { MetaSignupConversionBeacon } from "@/components/analytics/MetaSignupConversionBeacon";
import { LocaleDocument } from "@/components/i18n/locale-document";
import { PwaRegister } from "@/components/pwa/pwa-register";
import SiteShell from "@/components/site/SiteShell";
import { locales } from "@/i18n/config";
import { routing } from "@/i18n/routing";
import { isPlatformSignupEnabled } from "@/lib/admin/platform-settings";
import { getFreeSeatPoolSize } from "@/lib/billing/platform-billing-plan";
import {
  getAuthProvidersFromUser,
  userCanChangePassword,
} from "@/lib/admin/auth-user-providers";
import { isWorkspaceAdminRole } from "@/lib/workspace/membership";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";
import {
  backfillOrganizationMemberNamesIfMissing,
  resolvePersonalProfileFields,
} from "@/lib/workspace/organization-member-profile";
import { canAccessDashboardFeature } from "@/lib/workspace/permission-profiles";
import { loadSetupGuideSnapshot } from "@/lib/setup-guide/progress";
import type { SetupGuideInitialState } from "@/components/setup-guide/setup-guide-provider";
import { resolveRequestUser } from "@/lib/auth/resolve-request-user";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { toLogicalPathname } from "@/lib/i18n/auth-paths";

import "../globals.css";
import "../locale-switcher.css";

/** Setup guide / product tour only after trial + MFA, on /dashboard. */
async function shouldLoadSetupGuide(): Promise<boolean> {
  const headerList = await headers();
  const candidates = [
    headerList.get("x-invoke-path"),
    headerList.get("next-url"),
    headerList.get("x-url"),
    headerList.get("x-middleware-request-url"),
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const pathname = candidate.startsWith("/")
        ? candidate
        : new URL(candidate).pathname;
      const logical = toLogicalPathname(pathname);
      if (
        logical.startsWith("/onboarding") ||
        logical.startsWith("/account/mfa") ||
        logical.startsWith("/register") ||
        logical.startsWith("/login")
      ) {
        return false;
      }
    } catch {
      continue;
    }
  }
  return true;
}

export const metadata: Metadata = {
  title: "OSTRATA — AI-Piloted Headless CRM",
  description:
    "Define your schemas. Chat to create, search, and update records. No forms, no rigid vendor model.",
  applicationName: "Ostrata",
  appleWebApp: {
    capable: true,
    title: "Ostrata",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icon-48.png", type: "image/png", sizes: "48x48" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover" as const,
  themeColor: "#1c1f25",
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!locales.includes(locale as (typeof locales)[number])) {
    notFound();
  }

  setRequestLocale(locale);
  const messages = await getMessages();

  const supabase = await createClient();
  const user = await resolveRequestUser(supabase);

  const [signupEnabled, freeSeatPoolSize] = await Promise.all([
    isPlatformSignupEnabled(),
    getFreeSeatPoolSize(),
  ]);
  let isPlatformAdmin = false;
  let isWorkspaceAdmin = false;
  let canAccessDashboards = true;
  let firstName: string | undefined;
  let lastName: string | undefined;
  let username: string | undefined;
  let phone: string | undefined;
  let timezone: string | undefined;
  let avatarUrl: string | undefined;
  let canChangePassword = false;
  let initialSetupGuide: SetupGuideInitialState = null;
  if (user) {
    canChangePassword = userCanChangePassword(getAuthProvidersFromUser(user));
    const { data: adminRow } = await supabase
      .from("platform_admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();
    isPlatformAdmin = !!adminRow;

    const { data: membership } = await supabase
      .from("organization_members")
      .select(
        "role, first_name, last_name, username, phone, timezone, avatar_path, organization_id, organizations ( name )",
      )
      .eq("user_id", user.id)
      .maybeSingle();
    isWorkspaceAdmin = membership ? isWorkspaceAdminRole(membership.role) : false;
    username = membership?.username?.trim() || undefined;

    if (membership?.organization_id) {
      const capabilities = await getMemberPermissionCapabilities(
        supabase,
        membership.organization_id,
        user.id,
      );
      canAccessDashboards = canAccessDashboardFeature(capabilities, "read");
    }

    const profile = resolvePersonalProfileFields({
      email: user.email,
      userMetadata: user.user_metadata,
      membership,
    });
    firstName = profile.firstName || undefined;
    lastName = profile.lastName || undefined;
    phone = profile.phone || undefined;
    timezone = membership?.timezone?.trim() || undefined;
    avatarUrl = profile.avatarUrl || undefined;

    const memberFirst = membership?.first_name?.trim() ?? "";
    const memberLast = membership?.last_name?.trim() ?? "";
    const organizationId = membership?.organization_id;
    const organizationName =
      membership &&
      typeof membership.organizations === "object" &&
      membership.organizations !== null &&
      "name" in membership.organizations &&
      typeof membership.organizations.name === "string"
        ? membership.organizations.name
        : null;

    if (
      organizationId &&
      organizationName &&
      (!memberFirst || !memberLast) &&
      profile.firstName &&
      profile.lastName
    ) {
      const service = createServiceRoleClient();
      await backfillOrganizationMemberNamesIfMissing(service, {
        user,
        organizationId,
        organizationName,
      });
    }

    if (organizationId && (await shouldLoadSetupGuide())) {
      const snapshot = await loadSetupGuideSnapshot({
        supabase,
        organizationId,
        userId: user.id,
        isWorkspaceAdmin,
      });
      initialSetupGuide = {
        organizationId: snapshot.organizationId,
        userId: snapshot.userId,
        isWorkspaceAdmin: snapshot.isWorkspaceAdmin,
        progress: snapshot.progress,
        liveFacts: snapshot.liveFacts,
      };
    }
  }

  return (
    <>
      <GoogleAnalytics />
      <MetaPixel />
      <ChatGptAdsPixel />
      <MetaSignupConversionBeacon />
      <PwaRegister />
      <NextIntlClientProvider locale={locale} messages={messages}>
        <LocaleDocument locale={locale}>
          <SiteShell
          initialUser={
            user
              ? {
                  id: user.id,
                  email: user.email ?? undefined,
                  firstName,
                  lastName,
                  username,
                  phone,
                  timezone,
                  canChangePassword,
                  avatarUrl,
                }
              : null
          }
          initialIsPlatformAdmin={isPlatformAdmin}
          initialIsWorkspaceAdmin={isWorkspaceAdmin}
          initialCanAccessDashboards={canAccessDashboards}
          initialSignupEnabled={signupEnabled}
          initialFreeSeatPoolSize={freeSeatPoolSize}
          initialSetupGuide={initialSetupGuide}
        >
          {children}
          <CookieConsentBanner />
          </SiteShell>
        </LocaleDocument>
      </NextIntlClientProvider>
    </>
  );
}
