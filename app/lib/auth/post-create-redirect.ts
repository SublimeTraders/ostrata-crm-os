/** Ostrata CRM OS — skip commercial plan picker after workspace create. */
export function resolvePostCreateRedirect(input: {
  locale: string;
  organizationId?: string;
  hasPricingCart?: boolean;
}): string {
  const locale = input.locale || "en";
  return `/${locale}/dashboard`;
}
