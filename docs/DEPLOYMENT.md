# Production Deployment Guide — Ubuntu 24.04 LTS + Cloudflare Tunnel

## 1. Starting VPS Sizing (Small Team: 2–10 Users)

- **CPU:** 2 vCPU
- **RAM:** 4 GB (Compose `mem_limit` caps total stack well within 4 GB)
- **Storage:** 60–80 GB SSD (expand when storing photos, documents, or reports)
- **OS:** Ubuntu Server 24.04 LTS

> Obtain company approval for hosting provider and data residency policies before uploading actual operational or mining-site records.

## 2. Server Preparation (Ubuntu 24.04 LTS)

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

Install Docker following the official Docker Ubuntu repository instructions, then add your deploy user to the `docker` group.

## 3. Configure Cloudflare Tunnel (Zero Trust)

1. Open **Cloudflare Zero Trust → Networks → Tunnels → Create a tunnel**.
2. Choose **Cloudflared**, name the tunnel (e.g. `minecolabs-vps`), and copy the **Tunnel Token**.
3. Under **Public Hostnames**, add two routes pointing to the internal Docker Compose service names:
   - `app.example.com` → Service Type `HTTP`, URL `web:3000`
   - `api.example.com` → Service Type `HTTP`, URL `api:4000`
4. Ensure **WebSockets** is enabled under **Cloudflare Dashboard → Network → WebSockets** (enabled by default on Cloudflare zones) so Socket.IO live sync works seamlessly.
5. *(Optional)* Add a **Cloudflare Access** application policy in front of `app.example.com` for an additional identity/device layer. Keep application-level JWT auth + RBAC active for all web, PWA, and mobile APK clients.

## 4. Deploy with Docker Compose

```bash
cp .env.example .env
nano .env
```

Set at minimum:
- `POSTGRES_PASSWORD` (strong random secret)
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (`openssl rand -hex 32`)
- `CORS_ORIGIN=https://app.example.com`
- `NEXT_PUBLIC_API_URL=https://api.example.com`
- `NEXT_PUBLIC_WS_URL=https://api.example.com`
- `CLOUDFLARE_TUNNEL_TOKEN=<your-token>`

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

## 5. Automated Off-Site Database Backups

The `db-backup` service runs `pg_dump` daily at `02:00 UTC`, compresses with `gzip`, and prunes local archives older than `BACKUP_RETENTION_DAYS`.

To sync backups to storage **separate from the VPS** (e.g. Cloudflare R2, AWS S3, Backblaze B2):

1. Create `infra/backup/rclone.conf` configured for your remote bucket (do **not** commit it to git).
2. Uncomment the `rclone.conf` volume mount in `docker-compose.yml` under `db-backup`.
3. Set `BACKUP_REMOTE_TARGET=r2:minecolabs-backups/pg` in `.env`.
4. Restart `db-backup` and test a manual backup run:
   ```bash
   docker compose up -d db-backup
   docker compose exec db-backup /usr/local/bin/backup.sh
   ```

## 6. Operational Security Checklist

- [ ] PostgreSQL port `5432` is NOT published in `docker-compose.yml` and blocked by UFW.
- [ ] All traffic flows over HTTPS via Cloudflare Tunnel.
- [ ] Seeded demo passwords have been replaced or removed.
- [ ] Roles (`TECHNICIAN`, `SUPERVISOR`, `ADMIN`) are assigned with least privilege.
- [ ] `.env` permissions are restricted (`chmod 600 .env`) and never committed to git.
- [ ] Automated off-site PostgreSQL backups are verified with a periodic restore test.
- [ ] Audit log retention and company hosting/data policies are approved before live site use.
