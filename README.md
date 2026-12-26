# MineColabs

Real-time operational collaboration, field ticketing, approval workflows, and audit platform built for small operational teams.

## Architecture

```
Desktop (Chrome/Firefox) · Android (PWA/APK) · iOS (PWA)
                         │
                         ▼  HTTPS / Proxied WebSockets
        Cloudflare (DNS · HTTPS · Tunnel · Access)
                         │  Outbound tunnel from VPS (zero public app/DB ports)
                         ▼
┌────────────────────────────────────────────────────────────────────┐
│  Cloud VPS — Ubuntu Server 24.04 LTS (Docker Compose)              │
│                                                                    │
│  ├── web (Next.js / React PWA)            — private port 3000      │
│  ├── api (NestJS REST + Socket.IO WS)     — private port 4000      │
│  ├── postgres (PostgreSQL 16)             — private port 5432      │
│  ├── cloudflared (Cloudflare Tunnel)      — outbound only          │
│  └── db-backup (daily pg_dump + rclone)   — local + off-site sync  │
└────────────────────────────────────────────────────────────────────┘
```

## Monorepo Structure

```
.
├── apps/
│   ├── api/                 # NestJS backend (Auth/JWT, RBAC, Tickets, Audit, Socket.IO, Prisma)
│   └── web/                 # Next.js App Router dashboard + PWA (manifest & service worker)
├── packages/
│   └── shared/              # Shared TypeScript enums, DTO interfaces, and WebSocket event names
├── infra/
│   ├── backup/              # Automated PostgreSQL pg_dump + optional rclone off-site sync
│   └── cloudflare/          # Cloudflare Tunnel ingress reference config
├── docs/
│   └── MINECOLABS_MASTER_BLUEPRINT_CHANGELOG_FORECAST.md  # Master Blueprint, Changelog, Typing History, Deployment & Forecast Plan
├── docker-compose.yml       # Production stack (zero exposed host ports)
├── docker-compose.dev.yml   # Local development override (127.0.0.1 only)
└── .env.example             # Environment variable template
```

## Quick Start (Local Development with Docker)

1. Create your environment file:
   ```bash
   cp .env.example .env
   ```
   Set strong values for `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET` in `.env`.

2. Start the full stack locally (binds only to `127.0.0.1`):
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
   ```

3. Seed the initial users and sample operational tickets (in a second terminal):
   ```bash
   docker compose exec api npm run prisma:seed
   ```

4. Open the dashboard at `http://localhost:3000` (API health: `http://localhost:4000/api/health`).

### Seeded Local Accounts (6+1 Public Roles — Change Passwords Before Production!)
- **Super Admin:** `superadmin@minecolabs.local` / `ChangeMe123!`
- **Admin:** `admin@minecolabs.local` / `ChangeMe123!`
- **Supervisor:** `supervisor@minecolabs.local` / `ChangeMe123!`
- **Foreman:** `foreman@minecolabs.local` / `ChangeMe123!`
- **Leader Technician:** `leader@minecolabs.local` / `ChangeMe123!`
- **Technician:** `tech@minecolabs.local` / `ChangeMe123!`
- **Guest (Public):** `guest@minecolabs.local` / `ChangeMe123!` (atau akses publik tanpa login di `/public`)

## Core Security & Operational Features

- **Private Database & Services:** Production `docker-compose.yml` never publishes port `5432`, `4000`, or `3000` to the host.
- **Application-Level Auth + RBAC:** JWT access/refresh token rotation with SHA-256 hashed refresh tokens, bcrypt password hashing, and role guards (`TECHNICIAN`, `SUPERVISOR`, `ADMIN`) so mobile APK/PWA clients stay protected independently of Cloudflare Access.
- **Immutable Audit Trail:** Every login, user/role change, ticket creation, update, assignment, comment, and supervisor approval is written to `AuditLog` and streamed to supervisors/admins.
- **Live Updates:** Authenticated Socket.IO `/realtime` namespace works over Cloudflare proxied WebSockets.
- **Automated Backups:** Daily compressed `pg_dump` backups with retention pruning and optional `rclone` off-site upload.

See [docs/MINECOLABS_MASTER_BLUEPRINT_CHANGELOG_FORECAST.md](docs/MINECOLABS_MASTER_BLUEPRINT_CHANGELOG_FORECAST.md) for the complete Master Blueprint, Changelog, Typing History, VPS & Cloudflare Tunnel Deployment Guide, and Forecast Roadmap.
