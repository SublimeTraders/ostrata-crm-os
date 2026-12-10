# Caddy with rate_limit module for /register, /forgot-password, /api/mcp.
FROM caddy:2-builder-alpine AS builder
RUN xcaddy build \
  --with github.com/mholt/caddy-ratelimit

FROM caddy:2-alpine
COPY --from=builder /usr/bin/caddy /usr/bin/caddy
