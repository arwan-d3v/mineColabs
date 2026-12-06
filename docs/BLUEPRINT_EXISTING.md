# Blueprint Fungsional Existing — MineColabs

Dokumen ini memetakan **kondisi fungsional utuh yang saat ini sudah terbangun** di repository `MineColabs` sebagai acuan dasar sebelum masuk ke pembahasan mendalam dan iterasi fitur berikutnya.

---

## 1. Gambaran Umum & Arsitektur Sistem

MineColabs dibangun sebagai aplikasi kolaborasi operasional, pencatatan tiket lapangan (*field ticketing*), persetujuan berjenjang (*supervisor approval*), dan audit log real-time untuk tim kecil (2–10 orang) pada Cloud VPS (4 GB RAM / 2 vCPU, Ubuntu 24.04 LTS).

```mermaid
flowchart TD
    subgraph Clients["Client Applications"]
        D["Desktop Browser (Chrome / Firefox)"]
        A["Android (PWA / APK Wrapper)"]
        I["iOS (PWA)"]
    end

    subgraph Edge["Cloudflare Edge"]
        CF["Cloudflare DNS · HTTPS · Proxied WS · Optional Access"]
    end

    subgraph VPS["Cloud VPS — Docker Compose (Internal Bridge Network)"]
        CFd["cloudflared (Outbound Tunnel)"]
        Web["Next.js 15 / React 19 PWA (Port 3000 Private)"]
        API["NestJS REST + Socket.IO Gateway (Port 4000 Private)"]
        DB[("PostgreSQL 16 (Port 5432 Private)")]
        BK["db-backup (Daily pg_dump + gzip + optional rclone)"]
    end

    Offsite[("Off-Site Storage (S3 / R2 / B2 via rclone)")]

    D -->|HTTPS / WSS| CF
    A -->|HTTPS / WSS| CF
    I -->|HTTPS / WSS| CF
    CF <-->|Outbound Tunnel| CFd
    CFd -->|app.example.com| Web
    CFd -->|api.example.com| API
    API -->|Prisma ORM| DB
    BK -->|pg_dump 02:00 UTC| DB
    BK -.->|Optional Sync| Offsite
```

### Struktur Monorepo Existing
| Direktori / File | Peran |
| :--- | :--- |
| `packages/shared/src/index.ts` | Enum domain (`UserRole`, `TicketStatus`, `TicketPriority`, `AuditAction`), tipe DTO, dan konstanta event Socket.IO |
| `apps/api/src/` | Backend NestJS modular, Prisma ORM, JWT Auth + RBAC, Audit Service, Socket.IO Gateway |
| `apps/web/src/` | Frontend Next.js App Router + Tailwind CSS + PWA (`manifest.webmanifest`, `sw.js`) |
| `infra/backup/` | Container cron backup harian PostgreSQL + retensi lokal + sinkronisasi off-site `rclone` |
| `infra/cloudflare/` | Referensi konfigurasi ingress Cloudflare Tunnel |
| `docker-compose.yml` & `docker-compose.dev.yml` | Orkestrasi produksi (zero exposed host port) & override lokal (`127.0.0.1` only) |

---

## 2. Aktor & Matriks Hak Akses (RBAC)

Otorisasi dijalankan pada level aplikasi menggunakan `JwtAuthGuard` dan `RolesGuard` (`apps/api/src/common/guards/roles.guard.ts`), independen dari Cloudflare Access agar klien mobile APK/PWA tetap terlindungi.

| Fitur / Aksi | `TECHNICIAN` | `SUPERVISOR` | `ADMIN` | Catatan Implementasi |
| :--- | :---: | :---: | :---: | :--- |
| Login / Refresh / Logout / Profil | ✅ | ✅ | ✅ | JWT Access (15m) + Refresh (7d, rotasi) |
| Lihat Daftar & Detail Tiket | ✅ | ✅ | ✅ | Real-time update via Socket.IO |
| Buat Tiket Operasional Baru | ✅ | ✅ | ✅ | Kode otomatis format `MC-...` |
| Ubah Status (`OPEN` → `IN_PROGRESS` → `PENDING_APPROVAL`) | ✅ | ✅ | ✅ | Backend memblokir `TECHNICIAN` mengubah ke `APPROVED` |
| Tambah Catatan Lapangan / Komentar | ✅ | ✅ | ✅ | Disiarkan live ke room `operations` |
| Tugaskan (*Assign*) Tiket ke Teknisi | ❌ | ✅ | ✅ | Jika status masih `OPEN`, otomatis berubah ke `IN_PROGRESS` |
| Setujui (*Approve*) Tiket | ❌ | ✅ | ✅ | Mencatat `approverId` & `approvedAt`; ditolak jika `CLOSED` |
| Tutup (*Close*) Tiket | ⚠️ API* / ❌ UI | ✅ | ✅ | *Di UI tombol Close hanya tampil untuk Supervisor/Admin; di API `PATCH /tickets/:id` belum mengunci `CLOSED` khusus Supervisor/Admin* |
| Lihat Audit Log Operasional | ❌ | ✅ | ✅ | Halaman `/audit` & endpoint `GET /api/audit` |
| Buat User Baru & Ubah Role / Status Aktif | ❌ | ❌ | ✅ | Sudah ada di API (`POST /users`, `PATCH /users/:id/role`), UI belum dibuat |

---

## 3. Alur Kerja Fungsional (Workflows)

### 3.1 Siklus Hidup Tiket Operasional

```mermaid
stateDiagram-v2
    [*] --> OPEN : Teknisi / Supervisor buat tiket
    OPEN --> IN_PROGRESS : Start Work atau Assign Teknisi
    OPEN --> PENDING_APPROVAL : Submit for Approval
    IN_PROGRESS --> PENDING_APPROVAL : Submit for Approval
    OPEN --> APPROVED : Direct Approve (Supervisor/Admin)
    IN_PROGRESS --> APPROVED : Direct Approve (Supervisor/Admin)
    PENDING_APPROVAL --> APPROVED : Approve Ticket (Supervisor/Admin)
    OPEN --> CLOSED : Close Ticket
    IN_PROGRESS --> CLOSED : Close Ticket
    PENDING_APPROVAL --> CLOSED : Close Ticket
    APPROVED --> CLOSED : Close Ticket
    CLOSED --> [*]
```

### 3.2 Alur Autentikasi, Aksi Tiket, Audit & Live Sync

```mermaid
sequenceDiagram
    participant U as Client (Web / PWA)
    participant API as NestJS API
    participant DB as PostgreSQL
    participant WS as Socket.IO (/realtime)
    participant Peers as Other Logged-in Clients

    U->>API: POST /api/auth/login (email, password)
    API->>DB: Verifikasi bcrypt hash + simpan SHA-256 RefreshToken
    API->>DB: Catat AuditLog (USER_LOGIN)
    API-->>U: accessToken + refreshToken + user

    U->>WS: Connect /realtime (auth.token = accessToken)
    WS-->>U: Join room "operations" & "role:<ROLE>"

    U->>API: POST /api/tickets/:id/approve (Bearer accessToken)
    API->>DB: Update Ticket (APPROVED, approverId, approvedAt)
    API->>DB: Insert AuditLog (TICKET_APPROVED)
    API->>WS: Emit "ticket:approved" & "audit:logged"
    WS-->>Peers: Broadcast pembaruan langsung ke dashboard & audit log
    API-->>U: TicketDto terbaru
```

---

## 4. Model Data Existing (PostgreSQL + Prisma)

Didefinisikan pada `apps/api/prisma/schema.prisma`:

```mermaid
erDiagram
    User ||--o{ RefreshToken : "owns"
    User ||--o{ Ticket : "reports (reporterId)"
    User ||--o{ Ticket : "assigned (assigneeId)"
    User ||--o{ Ticket : "approves (approverId)"
    User ||--o{ TicketComment : "authors"
    User ||--o{ AuditLog : "performs (actorId)"
    Ticket ||--o{ TicketComment : "has"

    User {
        string id PK
        string email UK
        string fullName
        string passwordHash
        UserRole role
        boolean isActive
        datetime createdAt
        datetime updatedAt
    }

    RefreshToken {
        string id PK
        string tokenHash UK
        string userId FK
        datetime expiresAt
        datetime revokedAt
        datetime createdAt
    }

    Ticket {
        string id PK
        string code UK
        string title
        string description
        string siteArea
        TicketPriority priority
        TicketStatus status
        string reporterId FK
        string assigneeId FK
        string approverId FK
        datetime approvedAt
        datetime createdAt
        datetime updatedAt
    }

    TicketComment {
        string id PK
        string ticketId FK
        string authorId FK
        string body
        datetime createdAt
    }

    AuditLog {
        string id PK
        AuditAction action
        string entityType
        string entityId
        string actorId FK
        json metadata
        string ipAddress
        datetime createdAt
    }
```

### Data Awal (Seed Existing — `apps/api/prisma/seed.ts`)
- **3 Akun Default:** `admin@minecolabs.local`, `supervisor@minecolabs.local`, `tech@minecolabs.local` (password awal: `ChangeMe123!`).
- **3 Contoh Tiket:** `MC-1001` (Conveyor Belt #3 — `HIGH`, `IN_PROGRESS`), `MC-1002` (Dewatering pump #2 — `CRITICAL`, `PENDING_APPROVAL`), `MC-1003` (Radio repeater battery — `MEDIUM`, `OPEN`).

---

## 5. Katalog Modul Backend & Kontrak API Existing

Seluruh endpoint REST berada di bawah prefix `/api`:

| Modul | Method & Path | Auth / Role | Fungsi Utama | Audit Action |
| :--- | :--- | :--- | :--- | :--- |
| **Health** | `GET /api/health` | Publik | Cek koneksi DB (`SELECT 1`) untuk Docker healthcheck | — |
| **Auth** | `POST /api/auth/login` | Publik | Verifikasi kredensial, keluarkan JWT access + refresh token | `USER_LOGIN` |
| **Auth** | `POST /api/auth/refresh` | Publik | Rotasi refresh token ter-hash | — |
| **Auth** | `POST /api/auth/logout` | Publik | Revoke refresh token | — |
| **Auth** | `GET /api/auth/me` | JWT | Profil user aktif | — |
| **Users** | `GET /api/users` | JWT | Daftar semua user (untuk penugasan tiket) | — |
| **Users** | `POST /api/users` | `ADMIN` | Membuat akun user baru (bcrypt cost 12) | `USER_CREATED` |
| **Users** | `PATCH /api/users/:id/role` | `ADMIN` | Mengubah role / status `isActive` | `USER_ROLE_CHANGED` |
| **Tickets** | `GET /api/tickets` | JWT | Daftar tiket (`?status=&priority=`) | — |
| **Tickets** | `GET /api/tickets/:id` | JWT | Detail tiket beserta komentar | — |
| **Tickets** | `POST /api/tickets` | JWT | Buat tiket baru + broadcast WS | `TICKET_CREATED` |
| **Tickets** | `PATCH /api/tickets/:id` | JWT | Update tiket/status + broadcast WS | `TICKET_UPDATED` / `TICKET_SUBMITTED_FOR_APPROVAL` / `TICKET_CLOSED` |
| **Tickets** | `PATCH /api/tickets/:id/assign` | `SUPERVISOR`, `ADMIN` | Tugaskan teknisi + auto `IN_PROGRESS` dari `OPEN` | `TICKET_ASSIGNED` |
| **Tickets** | `POST /api/tickets/:id/approve` | `SUPERVISOR`, `ADMIN` | Setujui tiket, catat `approverId` & `approvedAt` | `TICKET_APPROVED` |
| **Tickets** | `POST /api/tickets/:id/comments` | JWT | Tambah catatan lapangan/komentar | `TICKET_COMMENTED` |
| **Audit** | `GET /api/audit` | `SUPERVISOR`, `ADMIN` | Ambil riwayat audit (`?limit=50&entityId=`, maks 200) | — |

**WebSocket Namespace `/realtime`:** `ticket:created`, `ticket:updated`, `ticket:assigned`, `ticket:approved`, `ticket:commented`, `audit:logged`.

---

## 6. Peta Antarmuka Frontend & PWA (`apps/web`)

| Route | Akses | Fungsionalitas Existing |
| :--- | :--- | :--- |
| `/login` | Publik | Form login, error handling, hint akun seed lokal |
| `/` | Semua Role | KPI strip (Open, In Progress, Pending Approval, Active Critical), status Live Sync WS, filter status, daftar tiket, modal buat tiket |
| `/tickets/[id]` | Semua Role | Detail tiket, field notes/komentar, aksi workflow berbasis role, dropdown assignment (Supervisor/Admin), live sync |
| `/audit` | `SUPERVISOR`, `ADMIN` | Tabel audit log kronologis dengan pembaruan live |

- **API Client:** Auto `Bearer` header + *silent refresh* 1x saat `401`.
- **PWA:** `manifest.webmanifest`, `icon.svg`, `sw.js` (*network-first* untuk aset shell; tidak pernah cache `/api` dan `/socket.io`).

---

## 7. Infrastruktur, Keamanan & Resource Existing

- **Produksi (`docker-compose.yml`):** 5 container (`postgres` 1024m, `api` 768m, `web` 768m, `cloudflared` 256m, `db-backup` 256m) — total limit ~3.07 GB untuk VPS 4 GB RAM, **0 port publik**.
- **Lokal (`docker-compose.dev.yml`):** Port 5432, 4000, 3000 diikat ketat ke `127.0.0.1` dan `cloudflared` dinonaktifkan.
- **Keamanan:** `helmet`, CORS, rate limiting (`120/menit`), `ValidationPipe` ketat, bcrypt (cost 12), refresh token SHA-256 + rotasi, pembacaan `cf-connecting-ip`, backup `pg_dump` + `gzip -9` (`chmod 600`) + opsional `rclone` off-site.

---

## 8. Peta Gap & Topik Pembahasan Mendalam

1. **Media & Bukti Lapangan:** Upload foto sebelum/sesudah, dokumen PDF, kompresi gambar, dan pilihan storage (VPS vs Cloudflare R2/S3).
2. **Offline-First di Area Sinyal Lemah:** Antrean offline (IndexedDB) untuk pembuatan tiket/catatan lapangan dan sinkronisasi ulang otomatis.
3. **Workflow Approval & State Machine Ketat:** Aksi *Reject / Request Rework* + alasan, multi-level approval, penguncian status `CLOSED` di backend.
4. **Master Data Operasional:** Terstruktur untuk *Site/Pit*, *Equipment/Unit ID*, *Kategori*, *Shift*, dan *Departemen* (saat ini `siteArea` masih teks bebas).
5. **Admin UI & Keamanan Lanjutan:** Halaman manajemen user (`/users`), reset/ganti password, middleware verifikasi JWT Cloudflare Access, dan strategi penyimpanan token (`HttpOnly cookie` vs `localStorage`).
6. **Notifikasi & Eskalasi:** Push notification (Web Push / FCM), integrasi Telegram/WhatsApp/Email, dan SLA tiket `CRITICAL`.
7. **Reporting & Export:** Rekap shift harian, metrik MTTR/downtime, export Excel/PDF.
8. **Distribusi Mobile Android:** PWA murni vs TWA (*Trusted Web Activity*) vs Capacitor APK.
