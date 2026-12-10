/** Convert YYYY-MM-DD date inputs to an inclusive UTC created_at range. */
export function aiFieldBatchDateRangeToIso(input: {
  createdFrom: string;
  createdTo: string;
}): { from: string; to: string } | { error: string } {
  const fromMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.createdFrom.trim());
  const toMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.createdTo.trim());
  if (!fromMatch || !toMatch) {
    return { error: "Invalid date format." };
  }

  const from = Date.UTC(
    Number(fromMatch[1]),
    Number(fromMatch[2]) - 1,
    Number(fromMatch[3]),
    0,
    0,
    0,
    0,
  );
  const to = Date.UTC(
    Number(toMatch[1]),
    Number(toMatch[2]) - 1,
    Number(toMatch[3]),
    23,
    59,
    59,
    999,
  );

  if (!Number.isFinite(from) || !Number.isFinite(to) || from > to) {
    return { error: "Created date range is invalid." };
  }

  return {
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
  };
}
