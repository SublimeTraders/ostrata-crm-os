# Telegram

Optional Telegram bot integration.

## Environment

```bash
TELEGRAM_BOT_TOKEN=
TELEGRAM_WEBHOOK_SECRET=
TELEGRAM_BOT_USERNAME=
NEXT_PUBLIC_TELEGRAM_BOT_USERNAME=
```

## Setup

1. Create a bot with [@BotFather](https://t.me/BotFather) and copy the token
2. Set a strong random `TELEGRAM_WEBHOOK_SECRET`
3. Point the Telegram webhook at your public Ostrata origin (see app route docs in the release you run)
4. Restart the app and verify inbound updates in `./ostrata logs`

Telegram requires a publicly reachable HTTPS endpoint — localhost alone is not enough unless you use a tunnel for development.
