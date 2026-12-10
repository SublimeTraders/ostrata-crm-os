import {
  Bot,
  Building2,
  Database,
  Download,
  FileText,
  Globe2,
  Import,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  StickyNote,
  Plug,
  Shield,
  Sparkles,
  Webhook,
  type LucideIcon,
} from "lucide-react";

export type FeaturePillarKey = "core" | "dataAutomation" | "connect" | "trust";

export type FeatureCatalogEntry = {
  id: string;
  pillar: FeaturePillarKey;
  featured?: boolean;
  icon: LucideIcon;
  /** navMenus.features.items.{id} */
  navItemId: string;
};

export const FEATURE_PILLAR_ORDER: FeaturePillarKey[] = [
  "core",
  "dataAutomation",
  "connect",
  "trust",
];

export const FEATURE_CATALOG: FeatureCatalogEntry[] = [
  { id: "operations", pillar: "core", featured: true, icon: Bot, navItemId: "operations" },
  { id: "views", pillar: "core", featured: true, icon: LayoutGrid, navItemId: "views" },
  { id: "dashboards", pillar: "core", icon: LayoutDashboard, navItemId: "dashboards" },
  { id: "notes", pillar: "core", featured: true, icon: StickyNote, navItemId: "notes" },
  { id: "schema", pillar: "core", icon: Database, navItemId: "schema" },
  { id: "permissions", pillar: "core", icon: Shield, navItemId: "permissions" },
  { id: "workspaces", pillar: "core", icon: Building2, navItemId: "workspaces" },
  { id: "data-import", pillar: "dataAutomation", icon: Import, navItemId: "data-import" },
  { id: "data-export", pillar: "dataAutomation", icon: Download, navItemId: "data-export" },
  { id: "web-forms", pillar: "dataAutomation", featured: true, icon: FileText, navItemId: "web-forms" },
  { id: "webhooks", pillar: "dataAutomation", icon: Webhook, navItemId: "webhooks" },
  {
    id: "ai-and-agents",
    pillar: "dataAutomation",
    featured: true,
    icon: Sparkles,
    navItemId: "ai-and-agents",
  },
  { id: "integrations", pillar: "connect", featured: true, icon: Plug, navItemId: "integrations" },
  { id: "french-registry", pillar: "connect", icon: Globe2, navItemId: "french-registry" },
  { id: "mcp", pillar: "connect", featured: true, icon: Bot, navItemId: "mcp" },
  { id: "api", pillar: "connect", featured: true, icon: KeyRound, navItemId: "api" },
  {
    id: "data-residency",
    pillar: "trust",
    featured: true,
    icon: Globe2,
    navItemId: "data-residency",
  },
];

export const FEATURED_FEATURE_IDS = FEATURE_CATALOG.filter((f) => f.featured).map((f) => f.id);

export function getFeaturesByPillar(pillar: FeaturePillarKey): FeatureCatalogEntry[] {
  return FEATURE_CATALOG.filter((f) => f.pillar === pillar);
}
