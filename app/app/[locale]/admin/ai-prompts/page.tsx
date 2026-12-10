import { PlatformAdminPageHeader } from "@/components/admin/platform-admin-page-header";
import { PlatformAdminPageShell } from "@/components/admin/platform-admin-page-shell";
import { PlatformAiPromptsEditor } from "@/components/admin/platform-ai-prompts-editor";
import { requirePlatformAdminPage } from "@/lib/admin/require-platform-admin";
import { listPlatformAiPromptSections } from "@/lib/ai/platform-ai-prompts";

export const metadata = {
  title: "AI prompts — Platform",
};

export const dynamic = "force-dynamic";

export default async function PlatformAiPromptsPage() {
  await requirePlatformAdminPage("aiPrompts");
  const sections = await listPlatformAiPromptSections();

  return (
    <PlatformAdminPageShell>
      <PlatformAdminPageHeader
        eyebrow="AI"
        title="Platform AI prompts"
        description="Edit Pilot system prompt layers for every workspace. Empty / reverted sections use the shipped code defaults. Workspace Setup → AI instructions and Personal → AI prefs still layer on top."
      />
      <PlatformAiPromptsEditor sections={sections} />
    </PlatformAdminPageShell>
  );
}
