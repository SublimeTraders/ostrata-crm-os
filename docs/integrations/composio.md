# Composio

Composio provides managed OAuth for Gmail, Google Calendar, Outlook, and Google Drive.

## Environment

```bash
COMPOSIO_API_KEY=
COMPOSIO_AUTH_CONFIG_GMAIL=ac_...
COMPOSIO_AUTH_CONFIG_GOOGLECALENDAR=ac_...
COMPOSIO_AUTH_CONFIG_OUTLOOK=ac_...
COMPOSIO_AUTH_CONFIG_GOOGLEDRIVE=ac_...
```

Callback URL pattern:

```text
{NEXT_PUBLIC_SITE_URL}/api/integrations/composio/callback
```

Register that exact URL in your Composio auth configs.

## Setup tips

1. Create a Composio project and API key
2. Create auth configs per tool; copy the `ac_…` IDs into `.env`
3. Restart the app container after changing env
4. Connect accounts from the Ostrata workspace integrations UI

Skip all of these during `./install.sh` unless you need integrations on day one.
