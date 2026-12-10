export function splitRecipientName(recipientName: string): { firstName: string; lastName: string } {
  const trimmed = recipientName.trim().replace(/\s+/g, " ");
  if (!trimmed) {
    return { firstName: "", lastName: "" };
  }
  const parts = trimmed.split(" ");
  if (parts.length === 1) {
    return { firstName: parts[0]!, lastName: "Owner" };
  }
  return {
    firstName: parts[0]!,
    lastName: parts.slice(1).join(" "),
  };
}
