"use client";

import {
  PLATFORM_ADMIN_PERMISSION_KEYS,
  type PlatformAdminPermissionKey,
  type PlatformAdminPermissions,
} from "@/lib/admin/platform-admin-permissions";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

const LABELS: Record<PlatformAdminPermissionKey, string> = {
  organizations: "Organizations",
  accounts: "Accounts",
  pricing: "Pricing",
  discountCodes: "Discount codes",
  feedback: "Feedback & bugs",
  seo: "Site SEO",
  blog: "Blog",
  aiPrompts: "AI prompts",
  communications: "Communications",
  admins: "Platform admins",
  aiCredits: "AI credit balances",
};

type PlatformAdminPermissionsPickerProps = {
  value: PlatformAdminPermissions;
  grantorPermissions: PlatformAdminPermissions;
  onChange: (next: PlatformAdminPermissions) => void;
  disabled?: boolean;
};

export function PlatformAdminPermissionsPicker({
  value,
  grantorPermissions,
  onChange,
  disabled = false,
}: PlatformAdminPermissionsPickerProps) {
  return (
    <fieldset className="flex flex-col gap-[length:var(--space-3)]" disabled={disabled}>
      <legend className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
        Page access
      </legend>
      {PLATFORM_ADMIN_PERMISSION_KEYS.map((key) => {
        const canGrant = grantorPermissions[key];
        if (!canGrant) {
          return null;
        }
        return (
          <div
            key={key}
            className="flex items-center justify-between gap-[length:var(--space-4)] rounded-[length:var(--radius-sm)] border border-[var(--border-1)] px-[length:var(--space-3)] py-[length:var(--space-2)]"
          >
            <Label htmlFor={`perm-${key}`} className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
              {LABELS[key]}
            </Label>
            <Switch
              id={`perm-${key}`}
              checked={value[key]}
              onCheckedChange={(checked) => onChange({ ...value, [key]: checked })}
            />
          </div>
        );
      })}
    </fieldset>
  );
}

export function emptyPlatformAdminPermissions(): PlatformAdminPermissions {
  return {
    organizations: false,
    accounts: false,
    pricing: false,
    discountCodes: false,
    feedback: false,
    seo: false,
    blog: false,
    aiPrompts: false,
    communications: false,
    admins: false,
    aiCredits: false,
  };
}
