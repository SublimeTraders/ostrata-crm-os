# Security Policy

## Supported versions

Security fixes are applied to the latest release on `main` and to tagged versions still marked supported in [CHANGELOG.md](CHANGELOG.md).

## Reporting a vulnerability

**Do not** open a public GitHub issue for security problems.

Please report privately:

1. GitHub Security Advisories for [SublimeTraders/ostrata-crm-os](https://github.com/SublimeTraders/ostrata-crm-os) (preferred), or
2. Email **security@ostrata.io** with a clear description, impact, and reproduction steps if available.

We will acknowledge receipt as soon as practical, assess severity, and coordinate a fix and disclosure timeline. Please give us reasonable time to ship a patch before public discussion.

## Scope

In scope: Ostrata CRM OS application code, Docker images published under `ghcr.io/sublimetraders/ostrata-crm-os`, installer/CLI scripts in this repository.

Out of scope: third-party services you connect (Supabase Cloud, Brevo, LLM providers, Composio, etc.) — report those to the respective vendors; misconfiguration of your own deployment without a product defect.
