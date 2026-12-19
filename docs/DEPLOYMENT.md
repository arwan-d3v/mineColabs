# Production Deployment Guide — Debian 12 / Ubuntu 24.04 LTS + Cloudflare Tunnel

## 1. Starting VPS Sizing (Small Team / Staging & Production)

- **CPU:** 2 vCPU
- **RAM:** 4 GB (Compose `mem_limit` caps total stack well within 4 GB)
- **Storage:** 60–80 GB SSD (expand when storing photos, documents, or reports)
- **OS:** Debian 12 (Bookworm) or Ubuntu Server 24.04 LTS

> Obtain company approval for hosting provider and data residency policies before uploading actual operational or mining-site records. For initial staging/UAT on VPS, use dummy/seeded data only.

## 2. Server Preparation (Debian 12 / Ubuntu 24.04 LTS)

Install Docker Engine + Docker Compose plugin and enable UFW firewall so no inbound application or database ports are reachable:

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y ca-certificates curl ufw

# Firewall: allow SSH only (Cloudflare Tunnel uses outbound HTTPS/QUIC)
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw enable
```

Install Docker following the official Docker repository instructions, then add your deploy user to the `docker` group.

## 3. Configure Cloudflare Tunnel (Zero Trust)

1. Open **Cloudflare Zero Trust → Networks → Tunnels → Create a tunnel**.
2. Choose **Cloudflared**, name the tunnel (e.g. `minecolabs-vps`), and copy the **Tunnel Token**.
3. Under **Public Hostnames**, add two routes pointing to the internal Docker Compose service names:
   - `app.example.com` → Service Type `HTTP`, URL `web:3000`
   - `api.example.com` → Service Type `HTTP`, URL `api:4000`
4. Ensure **WebSockets** is enabled under **Cloudflare Dashboard → Network → WebSockets** (enabled by default on Cloudflare zones) so Socket.IO live sync works seamlessly.
5. *(Recommended for Staging)* Add a **Cloudflare Access** application policy in front of `app.example.com` for an additional identity/device layer. Keep application-level JWT auth + RBAC active for all web, PWA, and mobile APK clients.

## 4. Deploy with Docker Compose

```bash
cp .env.example .env
chmod 600 .env
nano .env
```

Set at minimum:
- `POSTGRES_PASSWORD` — strong random secret (**avoid URL-reserved characters** `@ : / ? # % &` because it is interpolated into `DATABASE_URL`)
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (`openssl rand -hex 32`)
- `CORS_ORIGIN=https://app.example.com` (**required** — API fails fast in production if missing)
- `SITE_TIMEZONE=Asia/Makassar` (WITA / UTC+8, used for attendance, overnight shifts, and 16–15 payroll cutoff)
- `TRUST_PROXY=1` (ensures Express `req.ip` and rate limiting read client IP accurately behind Cloudflare Tunnel)
- `NEXT_PUBLIC_API_URL=https://api.example.com`
- `NEXT_PUBLIC_WS_URL=https://api.example.com`
- `CLOUDFLARE_TUNNEL_TOKEN=<your-token>` (**required** — passed via `TUNNEL_TOKEN` env to pinned `cloudflare/cloudflared:2025.1.0`)

Build and start the stack:

```bash
docker compose up -d --build
```

Verify containers are healthy:

```bash
docker compose ps
docker compose logs -f api web cloudflared
```

Create initial accounts (and immediately rotate seeded passwords or create real admin accounts):

```bash
docker compose exec api npm run prisma:seed
```

> **Note:** In `NODE_ENV=production`, default seeded credentials and autofill buttons are automatically hidden from `/login` and `/employees`.

## 5. Automated Off-Site Database Backups

The `db-backup` service runs `pg_dump` daily at `02:00 UTC` via `infra/backup/backup.sh` with `umask 077`, temporary dump files, non-empty validation, `gzip -t` integrity check, and stdout logging (visible via `docker compose logs db-backup`).

To sync backups to storage **separate from the VPS** (e.g. Cloudflare R2, AWS S3, Backblaze B2):

1. Create `infra/backup/rclone.conf` configured for your remote bucket (do **not** commit it to git).
2. Uncomment the `rclone.conf` volume mount in `docker-compose.yml` under `db-backup`.
3. Set `BACKUP_REMOTE_TARGET=r2:minecolabs-backups/pg` in `.env`.
4. Restart `db-backup` and test a manual backup run:
   ```bash
   docker compose up -d db-backup
   docker compose exec db-backup /usr/local/bin/backup.sh
   ```

## 6. Operational Security & Staging Smoke-Test Checklist

- [ ] PostgreSQL port `5432` is NOT published in `docker-compose.yml` and blocked by UFW.
- [ ] All traffic flows over HTTPS/WSS via Cloudflare Tunnel (`app.*` and `api.*`).
- [ ] `CORS_ORIGIN` matches the exact web origin and `TRUST_PROXY=1` is active.
- [ ] Seeded demo passwords have been replaced or removed; `/login` shows no autofill credentials in production.
- [ ] Granular RBAC roles (`SUPER_ADMIN`, `ADMIN`, `SUPERVISOR`, `FOREMAN`, `LEADER_TECHNICIAN`, `TECHNICIAN`, `GUEST`) are assigned with least privilege.
- [ ] `.env` permissions are restricted (`chmod 600 .env`) and never committed to git.
- [ ] Automated off-site PostgreSQL backups are verified with a periodic restore test.
- [ ] Staging smoke tests verified: login/refresh/rate-limit, WebSocket room isolation, clock-in/clock-out (including overnight shift in `Asia/Makassar`), ticket transitions/locks, and payroll profile validation.
- [ ] Audit log retention and company hosting/data policies are approved before live site use.
