export async function buildPilotGoogleConnectionContext(input: {
  organizationId: string;
  userId: string;
}): Promise<string> {
  const { buildComposioConnectionContext } = await import(
    "@/lib/integrations/composio/context-provider"
  );
  return buildComposioConnectionContext(input);
}
