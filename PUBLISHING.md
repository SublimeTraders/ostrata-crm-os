# Publishing Ostrata CRM OS

## Create the GitHub repository (one-time)

The local repo is ready. Create the public remote under the SublimeTraders account:

```bash
# After `gh auth login` (or from github.com → New repository):
gh repo create SublimeTraders/ostrata-crm-os \
  --public \
  --description "Open-source, self-hostable AI CRM. Prefer a managed version? Use the hosted Ostrata CRM at ostrata.io" \
  --homepage "https://ostrata.io" \
  --source "/Users/logicalorange/Documents/Project OSTRATA/Ostrata CRM OS" \
  --remote origin \
  --push
```

Then enable (GitHub Settings):
- Secret scanning + push protection
- Private vulnerability reporting
- Ruleset on `main`: require PR, code-owner review, no force push, no bypass for admins
- Tag protection for `v*`
- Actions: require approval for fork PRs; default GITHUB_TOKEN read-only

## Sync a new upstream release

```bash
# Tag must be on private main:
node scripts/sync-upstream.mjs --ref vX.Y.Z
# Bootstrap only:
node scripts/sync-upstream.mjs --ref <sha> --allow-sha
```

Open a PR from a `sync/vX` branch — never push regenerated `app/` straight to main without review.
