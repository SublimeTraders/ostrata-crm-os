# Changelog

All notable changes to Ostrata CRM OS are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Installer (`install.sh`, `scripts/install.mjs`) with interactive and `--non-interactive` modes
- Operator CLI (`ostrata` / `scripts/ostrata-cli.mjs`): status, logs, update, backup, restore, create-admin, doctor, configure
- Bootstrap admin helper (`scripts/bootstrap-admin.mjs`)
- Self-hosting documentation under `docs/`
- Governance: CODEOWNERS, issue/PR templates, CI and release workflow stubs, Dependabot
- AGPL About page overlay (`overlay/files/app/[locale]/about/page.tsx`)
