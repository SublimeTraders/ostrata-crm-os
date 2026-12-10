export const OSTRATA_EDITION = "self_hosted" as const;

export function isSelfHostedEdition(): boolean {
  return true;
}

export function commercialGatesEnabled(): boolean {
  return false;
}
