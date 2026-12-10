# Google OAuth

Two different Google setups appear in Ostrata installs.

## 1. Supabase Auth — “Sign in with Google”

Configured in the **Supabase dashboard** (Authentication → Providers → Google), not via Ostrata app env vars.

1. Create OAuth credentials in Google Cloud Console
2. Authorized redirect URI: Supabase callback URL from the provider settings
3. Paste Client ID / Secret into Supabase
4. Ensure Ostrata `NEXT_PUBLIC_SITE_URL` is listed in Supabase redirect URLs

## 2. Legacy / direct Google integrations

For older Gmail/Calendar/Drive paths that talk to Google APIs directly:

```bash
GOOGLE_INTEGRATIONS_CLIENT_ID=
GOOGLE_INTEGRATIONS_CLIENT_SECRET=
```

**Prefer [Composio](composio.md)** for Gmail, Calendar, Outlook, and Drive in new installs.

## Checklist

- Matching origins between Google, Supabase, and `NEXT_PUBLIC_SITE_URL`
- HTTPS in production (Google rejects most `http://` redirect URIs except localhost)
- Rotate secrets if leaked; never commit them
