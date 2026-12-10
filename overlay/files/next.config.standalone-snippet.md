# Next.js standalone output (Docker)

The production image (`docker/app.Dockerfile`) expects a Next.js **standalone**
build:

```js
/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  // …existing Ostrata config
};
```

`scripts/sync-upstream.mjs` runs `overlay/post-sync/ensure-standalone.mjs` after
copying overlay files. That script inserts `output: "standalone"` into
`app/next.config.ts` (or `.mjs` / `.js`) when missing.

If you edit `next.config` by hand, keep `output: "standalone"` so
`.next/standalone` is produced for the runner stage.
