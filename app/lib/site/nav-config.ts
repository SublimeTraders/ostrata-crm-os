import {
  ArrowRightLeft,
  Bot,
  Boxes,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  CreditCard,
  Code2,
  Columns3,
  Database,
  Download,
  FileText,
  Globe2,
  Import,
  KeyRound,
  Webhook,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  Mail,
  MessageSquareText,
  Newspaper,
  Phone,
  Play,
  Plug,
  Puzzle,
  Rocket,
  ScrollText,
  Settings,
  Shield,
  Sparkles,
  Store,
  StickyNote,
  TrendingUp,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";

import { API_DOCS_PUBLIC_PATH } from "@/lib/api/v1/docs-content";
import { HELP_PUBLIC_PATH } from "@/lib/help/constants";
import { FEATURED_FEATURE_IDS } from "@/lib/site/feature-pillars";

export type NavMegaItem = {
  id: string;
  title: string;
  description?: string;
  href: string;
  icon: LucideIcon;
  external?: boolean;
  /** When true, item is shown but not navigable (e.g. guest without dashboards). */
  disabled?: boolean;
  disabledReason?: string;
};

export type NavMegaSection = {
  key: string;
  label: string;
  items: NavMegaItem[];
  compact?: boolean;
};

export type NavMegaMenu = {
  id: string;
  label: string;
  sections: NavMegaSection[];
  footerAction?: {
    id: string;
    href: string;
    titleKey: string;
    title?: string;
  };
};

const CAPABILITY_ICONS: Record<string, LucideIcon> = {
  operations: Bot,
  views: LayoutGrid,
  dashboards: LayoutDashboard,
  notes: StickyNote,
  schema: Database,
  permissions: Shield,
  integrations: Plug,
  mcp: Bot,
  api: KeyRound,
  workspaces: Building2,
  "data-residency": Globe2,
  "ai-and-agents": Sparkles,
  "web-forms": FileText,
  webhooks: Webhook,
  "data-export": Download,
  "data-import": Import,
  "french-registry": Globe2,
};

function featureNavItem(id: string): NavMegaItem {
  return {
    id,
    title: id,
    description: id,
    href: `/features/${id}`,
    icon: CAPABILITY_ICONS[id] ?? Bot,
  };
}

const USE_CASE_NAV: NavMegaItem[] = [
  {
    id: "manage-deal-pipeline",
    title: "Manage deal pipeline",
    description: "Track stages from first touch to close",
    href: "/use-cases/manage-deal-pipeline",
    icon: TrendingUp,
  },
  {
    id: "log-calls-and-follow-ups",
    title: "Log calls and follow-ups",
    description: "Capture outcomes right after each conversation",
    href: "/use-cases/log-calls-and-follow-ups",
    icon: Phone,
  },
  {
    id: "run-weekly-pipeline-review",
    title: "Run weekly pipeline review",
    description: "Shared Live Views for standups the team trusts",
    href: "/use-cases/run-weekly-pipeline-review",
    icon: CalendarDays,
  },
  {
    id: "hand-off-deals-safely",
    title: "Hand off deals safely",
    description: "Pass won deals to CS with full context",
    href: "/use-cases/hand-off-deals-safely",
    icon: ArrowRightLeft,
  },
  {
    id: "prep-for-customer-meetings",
    title: "Prep for customer meetings",
    description: "Pull account context before every call",
    href: "/use-cases/prep-for-customer-meetings",
    icon: CalendarCheck,
  },
  {
    id: "onboard-new-hires",
    title: "Onboard new hires",
    description: "Get reps productive in your CRM from day one",
    href: "/use-cases/onboard-new-hires",
    icon: UserPlus,
  },
  {
    id: "sync-external-systems",
    title: "Sync external systems",
    description: "Bidirectional sync with billing, ERP, or custom apps via API",
    href: "/use-cases/sync-external-systems",
    icon: ArrowRightLeft,
  },
  {
    id: "capture-leads-with-forms",
    title: "Capture leads with forms",
    description: "Embed web forms and route submissions into your CRM",
    href: "/use-cases/capture-leads-with-forms",
    icon: FileText,
  },
  {
    id: "send-emails-from-operations",
    title: "Send emails from Operations",
    description: "Compose Gmail follow-ups with AI from record context",
    href: "/use-cases/send-emails-from-operations",
    icon: Mail,
  },
  {
    id: "enrich-company-records",
    title: "Enrich company records",
    description: "Fill French company fields from SIREN registry data",
    href: "/use-cases/enrich-company-records",
    icon: Building2,
  },
];

const VERTICAL_NAV: NavMegaItem[] = [
  {
    id: "startups",
    title: "Startups",
    description: "Founder-led sales before you have a playbook or RevOps",
    href: "/verticals/startups",
    icon: Rocket,
  },
  {
    id: "small-business",
    title: "Small business",
    description: "Small team, one pipeline, no full-time CRM admin",
    href: "/verticals/small-business",
    icon: Store,
  },
  {
    id: "freelancers",
    title: "Freelancers",
    description: "Clients, projects, catalog, and quotes for solo work",
    href: "/verticals/freelancers",
    icon: Briefcase,
  },
  {
    id: "conversational-crm-smb",
    title: "Conversational CRM for SMBs",
    description: "Complete guide to conversational CRM for industrial SMBs",
    href: "/conversational-crm-smb",
    icon: MessageSquareText,
  },
  {
    id: "ai-crm-smb",
    title: "AI CRM for SMBs",
    description: "Complete guide to AI-piloted CRM for small teams",
    href: "/ai-crm-smb",
    icon: Sparkles,
  },
];

export const PUBLIC_FEATURES_MENU: NavMegaMenu = {
  id: "features",
  label: "Features",
  footerAction: {
    id: "view-all-features",
    href: "/features",
    titleKey: "viewAllFeatures",
  },
  sections: [
    {
      key: "highlights",
      label: "Highlights",
      items: FEATURED_FEATURE_IDS.map(featureNavItem),
    },
    {
      key: "explore",
      label: "Explore",
      compact: true,
      items: [
        {
          id: "demo",
          title: "Try the demo",
          href: "/#demo",
          icon: Play,
        },
      ],
    },
  ],
};

export const PUBLIC_USE_CASES_MENU: NavMegaMenu = {
  id: "use-cases",
  label: "Use cases",
  sections: [
    {
      key: "byWorkflow",
      label: "By workflow",
      items: USE_CASE_NAV,
    },
    {
      key: "forTeams",
      label: "For teams",
      items: VERTICAL_NAV,
      compact: true,
    },
  ],
};

/** @deprecated Verticals live in PUBLIC_USE_CASES_MENU (For teams column) */
export const PUBLIC_VERTICALS_MENU: NavMegaMenu = PUBLIC_USE_CASES_MENU;

/** @deprecated Use PUBLIC_FEATURES_MENU and PUBLIC_USE_CASES_MENU (includes verticals) */
export const PUBLIC_PRODUCT_MENU: NavMegaMenu = PUBLIC_FEATURES_MENU;

export const PUBLIC_RESOURCES_MENU: NavMegaMenu = {
  id: "resources",
  label: "Resources",
  sections: [
    {
      key: "learn",
      label: "Learn",
      items: [
        {
          id: "blog",
          title: "AI CRM News",
          description: "News and insights on AI-powered CRM",
          href: "/blog",
          icon: Newspaper,
        },
        {
          id: "help",
          title: "Help center",
          description: "Guides for Operations, views, and setup",
          href: HELP_PUBLIC_PATH,
          icon: LifeBuoy,
        },
        {
          id: "api",
          title: "Documentation",
          description: "REST API and MCP reference",
          href: API_DOCS_PUBLIC_PATH,
          icon: Code2,
        },
      ],
    },
    {
      key: "legal",
      label: "Legal",
      compact: true,
      items: [
        {
          id: "privacy",
          title: "Privacy policy",
          href: "/privacy",
          icon: Shield,
        },
        {
          id: "terms",
          title: "Terms of service",
          href: "/terms",
          icon: FileText,
        },
      ],
    },
  ],
};

export const VIEWS_MENU: NavMegaMenu = {
  id: "views",
  label: "Views",
  sections: [
    {
      key: "views",
      label: "Views",
      items: [
        {
          id: "standard",
          title: "Standard views",
          description: "Shared lists and kanbans for CRM objects",
          href: "/dashboard/views/standard",
          icon: LayoutGrid,
        },
        {
          id: "live",
          title: "Live views",
          description: "AI-generated mini-apps over your data",
          href: "/dashboard/views",
          icon: Sparkles,
        },
        {
          id: "dashboards",
          title: "Dashboards",
          description: "Grid dashboards over your CRM data",
          href: "/dashboard/views/dashboards",
          icon: LayoutDashboard,
        },
      ],
    },
  ],
};

export const SETUP_MENU: NavMegaMenu = {
  id: "setup",
  label: "Setup",
  sections: [
    {
      key: "workspace",
      label: "Workspace",
      items: [
        {
          id: "settings",
          title: "Settings",
          description: "Workspace name, branding, and defaults",
          href: "/dashboard/settings",
          icon: Settings,
        },
        {
          id: "billing",
          title: "Billing",
          description: "Subscription, seats, and invoices",
          href: "/dashboard/billing",
          icon: CreditCard,
        },
        {
          id: "plugins",
          title: "Plugins",
          description: "Browse and manage extensions",
          href: "/dashboard/plugins",
          icon: Puzzle,
        },
        {
          id: "members",
          title: "Members",
          description: "Invite teammates and manage roles",
          href: "/dashboard/members",
          icon: Users,
        },
        {
          id: "approvals",
          title: "Approvals",
          description: "Join requests",
          href: "/dashboard/approvals",
          icon: ClipboardCheck,
        },
      ],
    },
    {
      key: "dataModel",
      label: "Data model",
      items: [
        {
          id: "objects",
          title: "Objects",
          description: "Custom record types and layouts",
          href: "/dashboard/objects",
          icon: Boxes,
        },
        {
          id: "fields",
          title: "Fields",
          description: "Field types, lookups, and validation",
          href: "/dashboard/fields",
          icon: Columns3,
        },
        {
          id: "forms",
          title: "Forms",
          description: "Embeddable web forms",
          href: "/dashboard/forms",
          icon: FileText,
        },
        {
          id: "import",
          title: "Data import",
          description: "Bulk import from CSV or Excel",
          href: "/dashboard/import",
          icon: Import,
        },
        {
          id: "export",
          title: "Data export",
          description: "Export records to CSV on demand or on a schedule",
          href: "/dashboard/export",
          icon: Download,
        },
        {
          id: "ai-and-agents",
          title: "AI and Agents",
          description: "Batch AI field generation",
          href: "/dashboard/ai-and-agents",
          icon: Sparkles,
        },
      ],
    },
    {
      key: "accessApi",
      label: "Access & API",
      items: [
        {
          id: "permissions",
          title: "Permissions",
          description: "Profiles that control object access",
          href: "/dashboard/permissions",
          icon: Shield,
        },
        {
          id: "integrations",
          title: "Integrations",
          description: "Google Calendar, Drive, and Telegram",
          href: "/dashboard/integrations",
          icon: Plug,
        },
        {
          id: "api",
          title: "API keys",
          description: "Scoped keys for external tools",
          href: "/dashboard/api",
          icon: KeyRound,
        },
        {
          id: "webhooks",
          title: "Webhooks",
          description: "Outbound events and inbound endpoints",
          href: "/dashboard/webhooks",
          icon: Webhook,
        },
        {
          id: "logs",
          title: "Logs",
          description: "User activity and MCP tool audit",
          href: "/dashboard/logs",
          icon: ScrollText,
        },
      ],
    },
  ],
};

/** Center/mobile mega menus: app nav whenever signed in, marketing otherwise. */
export function getSiteNavMegaMenus(options: {
  loggedIn: boolean;
  isWorkspaceAdmin: boolean;
}): NavMegaMenu[] {
  if (options.loggedIn) {
    return [VIEWS_MENU, ...(options.isWorkspaceAdmin ? [SETUP_MENU] : [])];
  }
  return [PUBLIC_FEATURES_MENU, PUBLIC_USE_CASES_MENU, PUBLIC_RESOURCES_MENU];
}

/** Footer / compact link lists derived from mega menu config */
export const PUBLIC_FEATURE_LINKS: { id: string; href: string }[] = [
  ...FEATURED_FEATURE_IDS.slice(0, 5).map((id) => ({ id, href: `/features/${id}` })),
  { id: "all-features", href: "/features" },
];

export const PUBLIC_USE_CASE_LINKS = USE_CASE_NAV.map((item) => ({
  label: item.title,
  href: item.href,
}));

export const PUBLIC_VERTICAL_LINKS = VERTICAL_NAV.map((item) => ({
  id: item.id,
  label: item.title,
  href: item.href,
}));
