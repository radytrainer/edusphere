# Deployment, backup and restore

## First installation

On a server with Docker and Docker Compose:

1. Copy the project to the server, then `cp .env.example .env`.
2. Edit `.env`:

   | Variable | Value |
   |---|---|
   | `POSTGRES_PASSWORD` | Long random letters and digits: `openssl rand -hex 24` |
   | `APP_URL` | The address people type, for example `https://students.example.edu.kh` |
   | `SITE_ADDRESS` | The same domain without `https://`, for example `students.example.edu.kh` |
   | `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The first administrator. The password must be changed at first sign-in |

   `DATABASE_URL`, `UPLOAD_DIR` and `TRUST_PROXY` are set by Compose.
3. Point the domain's DNS record at the server and open ports 80 and 443.
4. Run `docker compose up -d --build`.

Compose starts PostgreSQL, applies migrations and reference data, starts the app, then starts Caddy, which obtains and renews the HTTPS certificate. Only Caddy is reachable from outside.

For a trial without a domain, use `SITE_ADDRESS=":80"` and `APP_URL="http://localhost"`. Do not use plain HTTP for real student data: passwords would travel unencrypted.

The site opens with two public pages, the student map and the search, which show totals without names. To require sign-in for everything, switch off **Public pages** in Settings > School.

After signing in, remove `ADMIN_PASSWORD`'s real value from `.env` (any placeholder of 12 or more characters will do, since it is only read while no user exists).

## Updating

```bash
scripts/backup.sh
git pull            # or copy the new version
docker compose up -d --build
```

Migrations run automatically before the new version starts. The migration image is about 2.5 GB because it holds the build tools; `docker image prune` removes superseded versions.

## Backup

`scripts/backup.sh [folder]` writes two files that belong together: the database (`.dump`) and the uploaded photos and documents (`.uploads.tar.gz`). It deletes backups older than 30 days (`KEEP_DAYS`). Schedule it nightly:

```cron
0 1 * * * cd /opt/edusphere && scripts/backup.sh /var/backups/edusphere >> /var/log/edusphere-backup.log 2>&1
```

Backups contain personal data. Copy them to a second, encrypted location that only administrators can open, and keep `.env` in a password manager.

## Restore

```bash
scripts/restore.sh /var/backups/edusphere/edusphere-20261215-010000.dump
```

This **replaces all current data** after asking for confirmation. It stops the app, recreates the database, restores both files and starts the app again. Rehearse it on another machine once a term: a backup that has never been restored is not yet proven.

## Monitoring

- `GET /api/health` returns 200 while the app can reach its database.
- `docker compose logs -f app` shows errors. Users see a general message only.
- Settings > Audit log shows sign-ins, failed sign-ins and every change to records.

## Dependency warnings

`npm audit` reports problems in packages used by ExcelJS (`unzipper`, `glob`, `uuid`) and by the Prisma command line (`effect`). At the time of writing the app does not use the affected functions: ExcelJS only writes files here, and uploads are read by SheetJS. `npm audit fix --force` would install old, incompatible versions, so do not run it. Check again when updating.

## If the administrator is locked out

Eight wrong passwords block that email for 15 minutes. If the password is lost, another administrator can reset it in Settings > Users. Keep at least two administrators.
