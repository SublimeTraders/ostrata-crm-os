# Contributing to Ostrata CRM OS

Thanks for helping improve Ostrata CRM OS. This repository is the **open-source distribution** of Ostrata. Please read this before opening a PR.

## Developer Certificate of Origin (DCO)

By contributing, you certify that your contribution is covered by the [Developer Certificate of Origin](https://developercertificate.org/) (DCO) version 1.1.

Sign every commit:

```bash
git commit -s -m "Your message"
```

Unsigned commits may be rejected.

## Owner review

All changes require review from the repository owners (`@SublimeTraders` via [CODEOWNERS](.github/CODEOWNERS)). Do not merge your own PRs unless you are an owner acting under the project’s merge policy.

## Fork workflow

1. Fork [SublimeTraders/ostrata-crm-os](https://github.com/SublimeTraders/ostrata-crm-os)
2. Create a feature branch from `main`
3. Make focused commits (`git commit -s`)
4. Open a PR against `main` and fill out the PR template
5. Ensure CI is green and address review feedback

## Important: `app/` is generated

The `app/` directory is produced by the upstream sync / overlay pipeline (`npm run sync` → `scripts/sync-upstream.mjs`). **Do not hand-edit `app/` as the source of truth.**

Contribute by changing:

| Area | Where to edit |
|------|----------------|
| OSS-only files & replacements | `overlay/files/` |
| Stubs for dropped commercial code | `overlay/stubs/` |
| Allow / drop / scrub maps | `overlay/*.json` |
| Installer, CLI, docs, Docker, governance | repo root paths outside `app/` |
| DB migrator / OSS migrations | `db/` |

After overlay changes, regenerate and verify locally when you have upstream access; CI may skip the app build when `app/` is empty.

## Code of conduct

Participation is governed by [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Security

Report vulnerabilities privately per [SECURITY.md](SECURITY.md) — not in public issues.
