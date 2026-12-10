# Self-hosted Supabase (Auth / Storage / Realtime)

## Honest status for Ostrata CRM OS v0.1

The root `docker-compose.yml` **`bundled`** profile starts **Postgres + migrator + app + cron + caddy + backup**.

It does **not** ship a working Auth / Storage / Realtime / Kong stack. Assembling a
fragile copy of every Supabase microservice that silently fails signup or JWT
verification is worse than telling operators to use a known-good path.

### Recommended (happy path): `external` profile

1. Create a free project at [https://supabase.com](https://supabase.com).
2. Copy the project URL, anon key, and service role key into `.env`.
3. Set `COMPOSE_PROFILES=external` (and optionally `dev` for Mailpit).
4. Run migrations against the cloud DB (`DATABASE_URL` from Project Settings → Database).
5. `docker compose --profile external up -d --build`

### Bundled Postgres only

Use `COMPOSE_PROFILES=bundled` when you want local Postgres for development or
air-gapped experiments. You still need Auth somehow:

- Point the app at Supabase Cloud Auth while using local Postgres (advanced; not
  documented as supported), **or**
- Run the official Supabase Docker stack alongside Ostrata (below).

### Full Auth / Storage / Realtime: official Supabase Docker

Do **not** invent a parallel stack here. Use the upstream project:

- Source: [https://github.com/supabase/supabase/tree/master/docker](https://github.com/supabase/supabase/tree/master/docker)
- Docs: [https://supabase.com/docs/guides/self-hosting/docker](https://supabase.com/docs/guides/self-hosting/docker)

Suggested workflow:

```bash
# From a sibling directory (keeps Ostrata repo clean)
git clone --depth 1 https://github.com/supabase/supabase.git
cd supabase/docker
cp .env.example .env
# Edit secrets; prefer the same JWT_SECRET / ANON_KEY / SERVICE_ROLE_KEY
# as Ostrata's .env (npm run generate-secrets in the Ostrata repo).
docker compose up -d
```

Then set Ostrata `.env` to the Kong / API URL from that stack and use:

```bash
COMPOSE_PROFILES=external
docker compose --profile external up -d --build
```

`docker-compose.supabase.yml` in this folder is a **pointer / include stub**, not
a maintained fork of upstream. Prefer cloning `supabase/docker` directly so you
receive security fixes.

### Studio

Root compose profile `studio` can start Supabase Studio bound to `127.0.0.1`
only. It is **not** exposed through Caddy by default — keep it off the public
internet.
