import { defineRouting } from "next-intl/routing";

import { defaultLocale, locales } from "@/i18n/config";

export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: "as-needed",
  localeCookie: {
    name: "NEXT_LOCALE",
    maxAge: 60 * 60 * 24 * 365,
  },
  pathnames: {
    "/": "/",
    "/help": { en: "/help", fr: "/aide" },
    "/privacy": { en: "/privacy", fr: "/confidentialite" },
    "/terms": { en: "/terms", fr: "/conditions" },
    "/docs/api": "/docs/api",
    "/docs/mcp": "/docs/mcp",
    "/login": { en: "/login", fr: "/connexion" },
    "/account/mfa": { en: "/account/mfa", fr: "/compte/mfa" },
    "/register": { en: "/register", fr: "/inscription" },
    "/forgot-password": { en: "/forgot-password", fr: "/mot-de-passe-oublie" },
    "/onboarding": { en: "/onboarding", fr: "/prise-en-main" },
    "/onboarding/create": {
      en: "/onboarding/create",
      fr: "/prise-en-main/creer",
    },
    "/onboarding/join": {
      en: "/onboarding/join",
      fr: "/prise-en-main/rejoindre",
    },
    "/dashboard": { en: "/dashboard", fr: "/tableau-de-bord" },
    "/dashboard/operations": {
      en: "/dashboard/operations",
      fr: "/tableau-de-bord/operations",
    },
    "/dashboard/views": { en: "/dashboard/views", fr: "/tableau-de-bord/vues" },
    "/dashboard/views/standard": {
      en: "/dashboard/views/standard",
      fr: "/tableau-de-bord/vues/standard",
    },
    "/dashboard/views/dashboards": {
      en: "/dashboard/views/dashboards",
      fr: "/tableau-de-bord/vues/dashboards",
    },
    "/dashboard/views/[id]": {
      en: "/dashboard/views/[id]",
      fr: "/tableau-de-bord/vues/[id]",
    },
    "/dashboard/views/standard/[viewId]": {
      en: "/dashboard/views/standard/[viewId]",
      fr: "/tableau-de-bord/vues/standard/[viewId]",
    },
    "/dashboard/chat": { en: "/dashboard/chat", fr: "/tableau-de-bord/chat" },
    "/dashboard/settings": {
      en: "/dashboard/settings",
      fr: "/tableau-de-bord/parametres",
    },
    "/dashboard/billing": {
      en: "/dashboard/billing",
      fr: "/tableau-de-bord/facturation",
    },
    "/dashboard/plugins": {
      en: "/dashboard/plugins",
      fr: "/tableau-de-bord/plugins",
    },
    "/onboarding/payment": {
      en: "/onboarding/payment",
      fr: "/prise-en-main/paiement",
    },
    "/onboarding/plans": {
      en: "/onboarding/plans",
      fr: "/prise-en-main/offres",
    },
    "/onboarding/trial": {
      en: "/onboarding/trial",
      fr: "/prise-en-main/essai",
    },
    "/pricing": { en: "/plans", fr: "/plans" },
    "/pricing/[code]": { en: "/plans/[code]", fr: "/plans/[code]" },
    "/plans": { en: "/plans", fr: "/plans" },
    "/plans/[code]": { en: "/plans/[code]", fr: "/plans/[code]" },
    "/conversational-crm-smb": {
      en: "/conversational-crm-smb",
      fr: "/crm-conversationnel-pme",
    },
    "/ai-crm-smb": {
      en: "/ai-crm-smb",
      fr: "/crm-ia-pme",
    },
    "/siren-crm-enrichment": {
      en: "/siren-crm-enrichment",
      fr: "/enrichissement-siren-crm",
    },
    "/crm-mcp": { en: "/crm-mcp", fr: "/crm-mcp" },
    "/dashboard/objects": { en: "/dashboard/objects", fr: "/tableau-de-bord/objets" },
    "/dashboard/objects/[id]": {
      en: "/dashboard/objects/[id]",
      fr: "/tableau-de-bord/objets/[id]",
    },
    "/dashboard/fields": { en: "/dashboard/fields", fr: "/tableau-de-bord/champs" },
    "/dashboard/fields/[objectId]/[fieldApiName]": {
      en: "/dashboard/fields/[objectId]/[fieldApiName]",
      fr: "/tableau-de-bord/champs/[objectId]/[fieldApiName]",
    },
    "/dashboard/forms": {
      en: "/dashboard/forms",
      fr: "/tableau-de-bord/formulaires",
    },
    "/dashboard/forms/new": {
      en: "/dashboard/forms/new",
      fr: "/tableau-de-bord/formulaires/new",
    },
    "/dashboard/forms/[formId]": {
      en: "/dashboard/forms/[formId]",
      fr: "/tableau-de-bord/formulaires/[formId]",
    },
    "/dashboard/forms/[formId]/submissions": {
      en: "/dashboard/forms/[formId]/submissions",
      fr: "/tableau-de-bord/formulaires/[formId]/soumissions",
    },
    "/dashboard/members": { en: "/dashboard/members", fr: "/tableau-de-bord/membres" },
    "/dashboard/members/new": {
      en: "/dashboard/members/new",
      fr: "/tableau-de-bord/membres/new",
    },
    "/dashboard/members/user/[userId]": {
      en: "/dashboard/members/user/[userId]",
      fr: "/tableau-de-bord/membres/user/[userId]",
    },
    "/dashboard/members/invite/[inviteId]": {
      en: "/dashboard/members/invite/[inviteId]",
      fr: "/tableau-de-bord/membres/invite/[inviteId]",
    },
    "/dashboard/permissions": {
      en: "/dashboard/permissions",
      fr: "/tableau-de-bord/permissions",
    },
    "/dashboard/permissions/new": {
      en: "/dashboard/permissions/new",
      fr: "/tableau-de-bord/permissions/new",
    },
    "/dashboard/permissions/[profileId]": {
      en: "/dashboard/permissions/[profileId]",
      fr: "/tableau-de-bord/permissions/[profileId]",
    },
    "/dashboard/integrations": {
      en: "/dashboard/integrations",
      fr: "/tableau-de-bord/integrations",
    },
    "/dashboard/integrations/google": {
      en: "/dashboard/integrations/google",
      fr: "/tableau-de-bord/integrations/google",
    },
    "/dashboard/integrations/telegram": {
      en: "/dashboard/integrations/telegram",
      fr: "/tableau-de-bord/integrations/telegram",
    },
    "/dashboard/integrations/registry": {
      en: "/dashboard/integrations/registry",
      fr: "/tableau-de-bord/integrations/registry",
    },
    "/dashboard/import": { en: "/dashboard/import", fr: "/tableau-de-bord/import" },
    "/dashboard/import/history": {
      en: "/dashboard/import/history",
      fr: "/tableau-de-bord/import/historique",
    },
    "/dashboard/export": { en: "/dashboard/export", fr: "/tableau-de-bord/export" },
    "/dashboard/ai-and-agents": {
      en: "/dashboard/ai-and-agents",
      fr: "/tableau-de-bord/ia-et-agents",
    },
    "/dashboard/api": { en: "/dashboard/api", fr: "/tableau-de-bord/api" },
    "/dashboard/webhooks": {
      en: "/dashboard/webhooks",
      fr: "/tableau-de-bord/webhooks",
    },
    "/dashboard/logs": {
      en: "/dashboard/logs",
      fr: "/tableau-de-bord/journaux",
    },
    "/dashboard/approvals": {
      en: "/dashboard/approvals",
      fr: "/tableau-de-bord/approvals",
    },
    "/dashboard/personal": {
      en: "/dashboard/personal",
      fr: "/tableau-de-bord/personnel",
    },
    "/dashboard/personal/settings": {
      en: "/dashboard/personal/settings",
      fr: "/tableau-de-bord/personnel/parametres",
    },
    "/dashboard/personal/connect": {
      en: "/dashboard/personal/connect",
      fr: "/tableau-de-bord/personnel/connexion",
    },
    "/dashboard/personal/mcp": {
      en: "/dashboard/personal/mcp",
      fr: "/tableau-de-bord/personnel/mcp",
    },
    "/dashboard/personal/ai": {
      en: "/dashboard/personal/ai",
      fr: "/tableau-de-bord/personnel/ia",
    },
    "/admin": "/admin",
    "/admin/seo": "/admin/seo",
    "/admin/blog": "/admin/blog",
    "/admin/blog/new": "/admin/blog/new",
    "/admin/blog/[postId]": "/admin/blog/[postId]",
    "/admin/ai-prompts": "/admin/ai-prompts",
    "/admin/organizations": "/admin/organizations",
    "/admin/accounts": "/admin/accounts",
    "/admin/billing": "/admin/billing",
    "/admin/discount-codes": "/admin/discount-codes",
    "/admin/feedback": "/admin/feedback",
    "/admin/communications": "/admin/communications",
    "/admin/notifications": "/admin/notifications",
    "/admin/admins": "/admin/admins",
    "/admin/plugins": "/admin/plugins",
    "/blog": { en: "/blog", fr: "/blog" },
    "/blog/[slug]": { en: "/blog/[slug]", fr: "/blog/[slug]" },
    "/features": { en: "/features", fr: "/fonctionnalites" },
    "/features/[slug]": {
      en: "/features/[slug]",
      fr: "/fonctionnalites/[slug]",
    },
    "/use-cases/[slug]": {
      en: "/use-cases/[slug]",
      fr: "/cas-d-usage/[slug]",
    },
    "/verticals/[slug]": {
      en: "/verticals/[slug]",
      fr: "/secteurs/[slug]",
    },
  },
});

export type AppPathname = keyof typeof routing.pathnames;
