/** Whether a field edit should call the record update API. */
export function shouldPersistFieldEdit(
  draftValues: Record<string, string>,
  editSnapshot: string | null,
): boolean {
  if (editSnapshot === null) {
    return false;
  }
  return JSON.stringify(draftValues) !== editSnapshot;
}
