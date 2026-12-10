# Upgrading

See **[docs/operations/upgrading.md](docs/operations/upgrading.md)** for the full procedure.

Short version:

```bash
./ostrata update
# or
git pull
docker compose pull
docker compose --profile external up -d   # or --profile bundled
```

Always backup first (`./ostrata backup`), read the [CHANGELOG](CHANGELOG.md), and run `./ostrata doctor` after the upgrade.
