# Dependency security notes

## `xlsx` (SheetJS community build)

The synced app may still depend on `xlsx@0.18.x` from npm. That package has known security advisories. Until the overlay swaps it for the official SheetJS distribution (or a maintained fork):

- Prefer importing CSV when possible
- Do not pass untrusted workbooks to parsers on internet-facing endpoints without sandboxing
- Track upgrades in release notes

CI runs `npm audit` advisories as a soft signal; high/critical findings should block releases once a safe replacement is wired.
