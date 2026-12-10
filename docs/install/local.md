# Local development install

For contributors working on overlays, docs, or installer scripts.

## Prerequisites

- Node.js 18+ (22 recommended)
- Docker (optional, for full stack)
- Access to generate `app/` via `npm run sync` when upstream is available

## Layout reminder

`app/` is **generated**. Edit `overlay/files/`, `overlay/stubs/`, and root tooling — not a hand-maintained tree under `app/`. See [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Steps

```bash
git clone https://github.com/SublimeTraders/ostrata-crm-os.git
cd ostrata-crm-os
cp overlay/files/.env.example app/.env.local   # after sync, or keep root .env
# Fill Supabase + NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

If `app/package.json` exists:

```bash
cd app
npm ci
npm run dev
```

Open `http://localhost:3000/setup`.

## Installer without starting Compose

```bash
node scripts/install.mjs --skip-start
```

## Tests

CI runs `npm test` in `app/` when `package-lock.json` is present. Locally:

```bash
cd app && npm test
```
