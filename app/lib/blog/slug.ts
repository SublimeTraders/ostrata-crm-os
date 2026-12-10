export function slugifyBlog(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96) || "post";
}

export function ensureUniqueSlug(base: string, existing: Set<string>): string {
  const root = slugifyBlog(base);
  if (!existing.has(root)) return root;
  let i = 2;
  while (existing.has(`${root}-${i}`)) {
    i += 1;
  }
  return `${root}-${i}`;
}
