# Email

Transactional email powers signup codes, invites, and notifications.

## Providers

Set `EMAIL_PROVIDER` to one of:

| Value | Behavior |
|-------|----------|
| `smtp` | Send via SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`). Requires `nodemailer` in the app image. |
| `brevo` | Brevo HTTP API (`BREVO_API_KEY`, `BREVO_SENDER_EMAIL`) |
| `console` | Log messages (and 6-digit codes) to stdout — fine for first boot |

If `EMAIL_PROVIDER` is unset: SMTP when `SMTP_HOST` is set, otherwise **console**.

## Autoconfirm

When no real delivery backend is configured, signup may autoconfirm users so you are not locked out. For production with SMTP/Brevo, keep confirmations on and set Supabase Auth accordingly.

Break-glass:

```bash
SUPABASE_SIGNUP_AUTOCONFIRM=true
```

## Testing

1. Set provider and restart the app container
2. Trigger a signup or password reset
3. For `console`, read `./ostrata logs`
4. Check `/api/health` — `checks.env.emailProvider` shows the resolved provider name
