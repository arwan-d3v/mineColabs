# MineColabs — Master Blueprint, Changelog, Typing History & Forecast Plan

**Single Source of Truth (`/docs`)**  
**Versi Dokumen:** `3.2.0` (Konsolidasi Penuh — **MineColabs v2.0 + v2.2 Real-Time Site Network Monitoring: Auto-Prune LibreNMS Nodes, LAN/WLAN/MESH Topology & Manual Link Manager, Client LAN/WLAN Breakdown, Inline Node Editor & Local Site Collector Technical Guide · 27/27 Unit Test PASS**)  
**Tanggal Pembaruan:** `2026-12-29`  
**Repository:** `colabs-tools` (`MineColabs — Mining FMS Collaboration Platform`)  
**Dokumen Pendamping Resmi di `/docs`:** [`LOCAL_SITE_COLLECTOR_TECHNICAL_GUIDE.md`](./LOCAL_SITE_COLLECTOR_TECHNICAL_GUIDE.md) *(Panduan Requirement, Arsitektur, Instalasi & Troubleshooting Local VPS / Mini-Server Collector Site)*  
**Menggabungkan & Menggantikan:** `BLUEPRINT_EXISTING.md`, `FEATURE_BLUEPRINT.md`, `UI_GUIDELINES.md`, `DEPLOYMENT.md`, `AUDIT_END_TO_END_AND_BENCHMARK.md`

> **Status Eksekusi Saat Ini:**  
> - **Git `origin/main`:** P0–Fase F + v1.4 + v1.5–v1.5.4 + **MineColabs v2.0 Tuntas 100%** (`0509419`, `41da336`, `6e1fc6d`, `6b71388`, `3bcb909`) + **MineColabs v2.1–v2.2 Real-Time Site Network Monitoring & Local Site Collector Tuntas 100%** (skema `MonitoringSite`/`NetworkAsset`/`NetworkLink` dengan `@@unique([siteId, librenmsDeviceId])`, `linkType` `LAN`/`WLAN`/`MESH`, `signalDbm`, `isManual`, `Ticket.networkAssetId`; 40 granular permissions; `MonitoringModule` lengkap dengan Auto-Prune node terhapus di LibreNMS saat `full sync`, preservasi link manual, `POST/DELETE /api/monitoring/links`, `DELETE /api/monitoring/assets/:id`, Watchdog 120s + CRITICAL Alert & Sound Notifier; peta interaktif `/monitoring` berbasis `leaflet` watermark-free Dark Topology / Satellite / Terrain dengan stacking fix `isolate z-0`, diferensiasi visual link **LAN/WLAN/MESH** + filter toggle + modal **Kelola Link**, popup breakdown client **All | LAN | WLAN**, inline **Edit Node** + tipe `MESH`, & Map-to-Ticket; Main Dashboard Widget #9 `NETWORK_HEALTH_PULSE`; bridge 3-mode `scripts/librenms-bridge/bridge.mjs` + stack 5-container `docker-compose.librenms-full.yml`; panduan teknis instalasi [`LOCAL_SITE_COLLECTOR_TECHNICAL_GUIDE.md`](./LOCAL_SITE_COLLECTOR_TECHNICAL_GUIDE.md); & **27/27 Unit Test Lokal LULUS** + verifikasi live produksi HTTPS).  
> - **Live Produksi & Siap Pull di VPS Debian 12:** `git pull && docker compose up -d --build`.

---

## Daftar Isi

1. [Bagian 1 — Master Blueprint Existing (Arsitektur, Workflows, Typing, API, UI & Deployment)](#bagian-1--master-blueprint-existing)
2. [Bagian 2 — Master Changelog & Typing Detail History (Kronologis Lengkap)](#bagian-2--master-changelog--typing-detail-history)
3. [Bagian 3 — Matriks Penutupan Audit & Spesifikasi Lengkap 11 Segmen Fungsional](#bagian-3--matriks-penutupan-audit--spesifikasi-11-segmen-fungsional)
4. [Bagian 4 — Status Penyelesaian Roadmap, Rollout & Plan Optimasi PWA/APK (v1.5)](#bagian-4--status-penyelesaian-roadmap-rollout--plan-optimasi-pwaapk-v15)

---

# Bagian 1 — Master Blueprint Existing

## 1.1 Arsitektur Sistem Aktual & Target Terintegrasi

MineColabs berjalan sebagai monorepo fullstack (**NestJS + Prisma/PostgreSQL 16 + Next.js 15 PWA + `@minecolabs/shared`**) dengan isolasi jaringan private di belakang **Cloudflare Tunnel** (zero exposed host ports di produksi).

```mermaid
flowchart TD
    subgraph Clients["Multi-Platform Clients (Split Rendering: Desktop vs Mobile PWA/APK)"]
        Desk["Desktop Browser (Chrome / Firefox / Edge)"]
        PWA["Mobile PWA (iOS / Android Touch-First Split View)"]
        APK["Android Native APK (Capacitor 6 · apps/mobile)"]
    end

    subgraph Edge["Cloudflare Edge (Zero Trust)"]
        CF["Cloudflare DNS · HTTPS · Proxied WSS · Optional Access"]
    end

    subgraph VPS["Cloud VPS (Debian 12 / Ubuntu 24.04 · Docker Compose Private Network)"]
        CFd["cloudflared:2025.1.0 (Outbound Tunnel via TUNNEL_TOKEN)"]
        Web["@minecolabs/web — Next.js 15 / React 19 PWA (:3000 Private)"]
        API["@minecolabs/api — NestJS REST + Socket.IO Gateway (:4000 Private)"]
        DB[("PostgreSQL 16 (:5432 Private · Asia/Makassar Logic)")]
        BK["db-backup (Daily 02:00 UTC · umask 077 · gzip -t · rclone)"]
    end

    Offsite[("Off-Site Storage (R2 / S3 / B2 via rclone)")]

    Desk & PWA & APK -->|HTTPS / WSS| CF
    CF <-->|Outbound QUIC/HTTPS| CFd
    CFd -->|app.*| Web
    CFd -->|api.*| API
    API -->|Prisma ORM| DB
    BK -->|pg_dump| DB
    BK -.->|Optional Off-Site Sync| Offsite
```

### Struktur Monorepo Aktual

| Path | Peran & Tanggung Jawab |
| :--- | :--- |
| `packages/shared/src/index.ts` | 26 domain enums + `BatchImportTarget`, 25 granular `PERMISSIONS`, `ROLE_META`, `BATCH_IMPORT_SPECS`, seluruh kontrak DTO shared (Auth, RBAC, Org, Employee, Master, Ticket WO, Workforce, Training, KPI, Payroll, Media Attachment, Offline Sync, Fleet/P2H, Multi-Channel Notifications, Batch Import), re-export engine murni |
| `packages/shared/src/engines.ts` | Pure zero-enum engines: PP 35/2021 Overtime, PP 58/2023 PPh 21 TER A/B/C, Payroll Totals & BPJS/THR/Rounding, `escapeCsvCell`, `mergeDowntimeIntervalsHours`, `computeWeightedCompositeIndex`, `detectMediaMagicBytes`, `sanitizeMediaFilename`, `computeSyncBackoffMs`, `evaluateOptimisticConflict`, `evaluatePrestartSafetyInterlock`, `evaluateExpiryAlertTier`, `detectCsvDelimiter`, `parseDelimitedText`, `normalizeImportHeaderKey`, `parseFlexibleImportDate` |
| `packages/shared/test/core-engines.test.mjs` | Unit test otomatis lokal berbasis `node:test` (**16/16 test**: payroll, CSV, KPI, Decimal snapshot, magic bytes, filename sanitization, S3 SigV4, backoff & optimistic locking, P2H Safety Interlock, expiry tiers H-60/H-30/H-7, multi-sheet OOXML `.xlsx` chart builder, & Batch Import CSV/date parser) |
| `apps/api/src/` | 19 modul NestJS (`ImportsModule`, `FleetModule`, `NotificationsModule`, `MediaModule`, `SyncModule`, plus `GET /kpi/export/xlsx` OOXML multi-sheet chart generator) + Prisma + `timezone.util.ts` (`Asia/Makassar`) + `IdempotencyInterceptor` + Socket.IO Gateway |
| `apps/api/prisma/schema.prisma` | 45 model relasional + 26 enum PostgreSQL (`Decimal(14,2)`, `onDelete: Restrict`, `PayrollRun`/`PayrollRunItem`, `MediaAttachment`, `ClientMutationLog`, `Vehicle`, `Prestart*`, `VehicleDefectReport`, `PushSubscription`, `UserNotification`) |
| `apps/web/src/` | 19 route Next.js App Router (`/kpi/print` Executive BI Studio baru), COLLABS Industrial Tactile Glass UI, Bilingual (`useI18n`), Device Split (`useDevice`), Feedback Queue (`useFeedback`), Offline-First IndexedDB & Auto-Sync (`useOfflineSync`, `SyncStatusPill`, `sw.js` v5 Web Push), Field Media Gallery (`TicketMediaSection`), Notification Center (`NotificationBell` + `capacitor-bridge.ts`), Export Studio (`HD PNG`, `PDF A4`, & `.xlsx`) |
| `apps/mobile/` | Workspace **Capacitor 6 Android Native APK** (`capacitor.config.ts`, Camera, Geolocation, Network, Filesystem, FCM Push Notifications, SplashScreen, StatusBar, offline fallback `www/index.html`, & panduan build APK) |
| `.github/workflows/ci.yml` & `apps/web/e2e/` | GitHub Actions **CI/CD Quality Gate** (Shared Unit Tests, Prisma Validate & API Build, Web `tsc` & Next Build, Playwright E2E Smoke Suite) |
| `infra/backup/` & `infra/cloudflare/` | Backup PostgreSQL aman (`umask 077`, temp file, `gzip -t`, stdout log) & konfigurasi tunnel |
| `docs/MINECOLABS_MASTER_BLUEPRINT_CHANGELOG_FORECAST.md` | Dokumen Master Blueprint, Changelog, Typing History, Deployment & Forecast Plan |
| `docs/LOCAL_SITE_COLLECTOR_TECHNICAL_GUIDE.md` | Panduan Teknis, Hardware/Network Requirements, Instalasi Docker LibreNMS + Bridge & Troubleshooting Local Site Collector (Mini-VPS) |

---

## 1.2 Alur Kerja Inti (Workflow Diagrams)

### A. State Machine Siklus Work Order (`TicketStatus` — Terkunci di Backend `$transaction`)

```mermaid
stateDiagram-v2
    [*] --> QUEUED : Buat WO Baru (MC-xxxx)
    QUEUED --> WAITING_PERMIT : Butuh Permit / LOTO
    QUEUED --> IN_PROGRESS : Start Work / Assign Teknisi
    WAITING_PERMIT --> IN_PROGRESS : Permit Terbit
    IN_PROGRESS --> WAITING_PART : Tunggu Sparepart (Hold Timer)
    WAITING_PART --> IN_PROGRESS : Part Tersedia (Resume Repair)
    IN_PROGRESS --> PENDING_APPROVAL : Submit Work Done & Man-Hours
    PENDING_APPROVAL --> REWORK_REQUIRED : Reject / Request Rework (Alasan Wajib)
    REWORK_REQUIRED --> IN_PROGRESS : Perbaikan Ulang (Hitung Redo Index)
    PENDING_APPROVAL --> APPROVED : Approve SPV/Admin (Tampil: Completed)
    APPROVED --> CLOSED : Close Final (Terminal Lock)
    QUEUED --> CANCELLED : Cancel (Terminal Lock)
    CLOSED --> [*]
    CANCELLED --> [*]
```

### B. Alur Auth, Rotasi Token, Aksi Operasional, Audit & Isolasi WebSocket

```mermaid
sequenceDiagram
    participant U as Client (Desktop / PWA / APK)
    participant API as NestJS API (Throttle + Trust Proxy)
    participant DB as PostgreSQL ($transaction)
    participant WS as Socket.IO (/realtime)
    participant Peers as Authorized Peers Only

    U->>API: POST /api/auth/login (email, password)
    API->>DB: Verify bcrypt(12) + dummy timing guard + SHA-256 RefreshToken
    API->>DB: Record AuditLog (USER_LOGIN)
    API-->>U: accessToken (15m) + refreshToken (exp claim) + user

    U->>WS: Connect /realtime (dynamic auth callback: token)
    API->>DB: Verify JWT + user.isActive + load permissions
    WS-->>U: Join "role:<ROLE>", "user:<ID>", + "tickets" (if ticket:read), + "audit" (if audit:read)

    U->>API: POST /api/tickets/:id/transition (Bearer accessToken)
    API->>DB: Atomic $transaction (check terminal state, increment activeRepair/holdWait, sync Equipment)
    API->>DB: Insert AuditLog (tanpa broadcast ipAddress ke WS)
    API->>WS: Emit "ticket:updated" -> room "tickets", "audit:logged" -> room "audit"
    WS-->>Peers: Live update sesuai hak akses masing-masing
```

---

## 1.3 Typing & Domain Model Reference (Detail Tipe, Enum & Skema DB)

### A. 26 Domain Enums (`packages/shared` & `prisma/schema.prisma`)

| Enum | Nilai | Keterangan Domain |
| :--- | :--- | :--- |
| `RoleCode` | `SUPER_ADMIN`, `ADMIN`, `SUPERVISOR`, `FOREMAN`, `LEADER_TECHNICIAN`, `TECHNICIAN`, `GUEST` | Hierarki 6+1 role (level 100 → 10) |
| `TicketStatus` | `QUEUED`, `WAITING_PERMIT`, `IN_PROGRESS`, `WAITING_PART`, `PENDING_APPROVAL`, `REWORK_REQUIRED`, `APPROVED`, `CLOSED`, `CANCELLED` | State machine Work Order FMS (9 status) |
| `TicketPriority` | `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` | Prioritas tiket & SLA |
| `WorkType` | `BREAKDOWN`, `CORRECTIVE`, `PREVENTIVE`, `SAFETY`, `GENERAL` | Klasifikasi pekerjaan & trigger MTBF |
| `EquipmentStatus` | `RUNNING`, `BREAKDOWN`, `MAINTENANCE`, `STANDBY`, `DECOMMISSIONED` | Status operasional unit/aset |
| `MaterialRequestStatus` | `REQUESTED`, `WAITING_PART`, `ISSUED`, `USED`, `RETURNED` | Status suku cadang pada Work Order |
| `EmploymentType` | `PERMANENT`, `CONTRACT`, `VENDOR`, `INTERN` | Jenis ikatan kerja karyawan |
| `EmploymentStatus` | `ACTIVE`, `ON_LEAVE`, `SUSPENDED`, `RESIGNED` | Status aktif kepegawaian |
| `LeaveType` | `ANNUAL`, `SICK`, `ROSTER_OFF`, `EMERGENCY`, `UNPAID` | Jenis pengajuan cuti/izin |
| `LeaveStatus` | `PENDING`, `APPROVED`, `REJECTED` | Alur persetujuan cuti |
| `AttendanceStatus` | `PRESENT`, `LATE`, `HALF_DAY`, `ABSENT`, `LEAVE`, `OFF` | Status kehadiran harian |
| `TrainingCategory` | `HSE_MANDATORY`, `TECHNICAL_OEM`, `PERMIT`, `LEADERSHIP` | Kategori sertifikasi (termasuk `HSE-KIMPER`) |
| `ScheduleCategory` | `FIELD_SHIFT`, `NON_STAFF_OFFICE`, `STAFF_OFFICE` | Kategori jadwal operasional |
| `RosterPositionGroup` | `SPV`, `FM`, `NST`, `OFFICE` | Pengelompokan matriks roster & coverage (SPV/FM 60d, NST 90d) |
| `CompensationRequestStatus` | `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED` | Alur pengajuan perubahan profil kompensasi |
| `MediaCategory` | `BEFORE`, `PROGRESS`, `AFTER`, `DOCUMENT` | Label tahap dokumentasi foto & dokumen PDF lapangan |
| `MediaEntityType` | `TICKET`, `ATTENDANCE`, `PRESTART`, `EQUIPMENT`, `GENERAL` | Entitas target lampiran media (termasuk bukti foto P2H) |
| `VehicleStatus` | `READY`, `GROUNDED_DO_NOT_OPERATE`, `IN_MAINTENANCE`, `STANDBY`, `DECOMMISSIONED` | Status operasional sarana & Safety Interlock P2H |
| `PrestartItemSeverity` | `CRITICAL_NO_GO`, `MAJOR`, `MINOR` | Tingkat keparahan item checklist P2H & defect sarana |
| `PrestartCheckResult` | `PASS`, `FAIL`, `NA` | Hasil pemeriksaan per item checklist P2H |
| `PrestartOverallStatus` | `PASS`, `PASS_WITH_MINOR`, `GROUNDED_NO_GO` | Hasil akhir inspeksi P2H |
| `DefectReportStatus` | `OPEN`, `WO_CREATED`, `IN_REPAIR`, `RESOLVED` | Status siklus laporan defect sarana |
| `NotificationSeverity` | `INFO`, `WARNING`, `CRITICAL` | Tingkat urgensi notifikasi multi-channel |
| `NotificationCategory` | `TICKET_CRITICAL`, `TICKET_ASSIGNED`, `TICKET_APPROVAL`, `TICKET_SLA`, `FLEET_GROUNDED`, `FLEET_COMPLIANCE`, `TRAINING_EXPIRY`, `SYSTEM` | Kategori routing & deduplikasi notifikasi |
| `PushChannel` | `WEB_PUSH`, `FCM_ANDROID` | Kanal registrasi push subscription (PWA Web Push & Android FCM) |
| `AuditAction` | `USER_LOGIN`, ..., `MEDIA_UPLOADED`, `MEDIA_DELETED`, `VEHICLE_CREATED`, `VEHICLE_UPDATED`, `PRESTART_SUBMITTED`, `VEHICLE_GROUNDED`, `VEHICLE_RESTORED`, `DEFECT_REPORTED`, `BATCH_IMPORT_EXECUTED` | Jejak audit penuh lintas modul (**42 action** sinkron penuh antara Prisma & Shared) |

### B. 25 Granular RBAC Permissions (`PERMISSIONS`) & 6+1 Role Hierarchy

| Domain | Permission Codes |
| :--- | :--- |
| **Public** | `public:read` |
| **Ticketing / WO** | `ticket:read`, `ticket:create`, `ticket:update`, `ticket:assign`, `ticket:approve`, `ticket:close`, `ticket:comment` |
| **Operational Masters** | `master:read`, `master:write` |
| **Workforce & Roster** | `workforce:read`, `workforce:write`, `workforce:approve` |
| **Payroll & Compensation** | `payroll:self` (semua karyawan — strict pribadi), `payroll:admin` (khusus Admin HR & Super Admin) |
| **KPI & Reporting** | `kpi:read` |
| **Employees & Org** | `employee:read`, `employee:write`, `org:read`, `org:write` |
| **Governance & Audit** | `user:read`, `user:write`, `rbac:read`, `rbac:write`, `audit:read` |

### C. 45 Prisma Models (9 Domain Relasional)

| Domain | Models | Catatan Kunci |
| :--- | :--- | :--- |
| **1. Auth & RBAC (5)** | `User`, `RefreshToken`, `Role`, `Permission`, `RolePermission` | `User.avatarUrl` (circle-cropped WebP/JPEG), SHA-256 `RefreshToken` dengan rotasi atomik + reuse detection + manajemen/revoke sesi per user |
| **2. Organisasi & Employee (5)** | `Site`, `Department`, `Section`, `Position`, `Employee` | Hierarki 1-to-1 opsional `Employee ↔ User`, self-relation `supervisorId`, guard `Position.defaultRoleCode = SUPER_ADMIN` |
| **3. Operational Masters (3)** | `Equipment`, `TicketCategory`, `MaterialCatalog` | Master aset tambang (`Equipment.serialNumber @unique`), proteksi soft-deactivate jika masih direferensikan WO aktif |
| **4. Ticketing & Work Orders (6)** | `Ticket`, `TicketStatusHistory`, `TicketMaterial`, `TicketManpower`, `TicketWorkDone`, `TicketComment` | Pemisahan `activeRepairMinutes` vs `holdWaitMinutes`, `Ticket.version` optimistic locking, state machine terkunci di transaksi, terminal lock (`CLOSED`/`CANCELLED`), anti self-approval, collision-safe `Ticket.code`, `TicketManpower` `onDelete: Restrict`, index FK lengkap |
| **5. Workforce, Roster & HSE (12)** | `ShiftTemplate`, `WorkCyclePattern`, `RosterPeriod`, `EmployeeRosterOverride`, `EmployeeRosterAssignment`, `LeaveRequest`, `AttendanceLog`, `OnCallSchedule`, `OnCallCallout`, `TrainingCatalog`, `EmployeeTrainingRecord`, `AuditLog` | `RosterPeriod.isClosed` ditegakkan di seluruh write endpoint; `AttendanceLog` & `EmployeeTrainingRecord` `onDelete: Restrict`; `verifiedWorkHours` & `verifiedOvertimeHrs`; sinkron 2 arah `HSE-KIMPER`; index `AuditLog.actorId` |
| **6. Private Payroll & Compensation (4)** | `EmployeeCompensationProfile`, `CompensationChangeRequest`, `PayrollRun`, `PayrollRunItem` | Kolom IDR `Decimal(14,2)`, `onDelete: Restrict` historis, cutoff 16–15, 3 mode data (`hybrid`, `forecast`, `actual_verified`), HR verification lock, Change Request Diff Queue, **Immutable Frozen Payroll Snapshot** (`PayrollRun` + `PayrollRunItem`) |
| **7. Field Media & Offline Sync (2)** | `MediaAttachment`, `ClientMutationLog` | Metadata foto/PDF lapangan (`BEFORE`/`PROGRESS`/`AFTER`/`DOCUMENT`, GPS geotag, `sha256`, `storageDriver` `local`/`s3`, `thumbStorageKey`, `clientMutationId @unique`) + registry idempotency per user untuk replay antrean offline |
| **8. Fleet / Sarana & P2H (6)** | `Vehicle`, `PrestartTemplate`, `PrestartItem`, `PrestartInspection`, `PrestartInspectionAnswer`, `VehicleDefectReport` | `Vehicle.hullNumber @unique`, kepatuhan STNK/KIR/Asuransi/Commissioning, cek SIMPER/KIMPER, **Safety Interlock** (`GROUNDED_DO_NOT_OPERATE`), Auto-WO (`VehicleDefectReport.ticketId @unique`), & auto-restore `READY` saat WO selesai |
| **9. Multi-Channel Notifications (2)** | `PushSubscription`, `UserNotification` | Registry perangkat Web Push VAPID & FCM Android + kotak masuk alert persisten per user dengan `@@unique([userId, dedupeKey])` anti-spam |

---

## 1.4 Katalog Modul Backend API & 19 Frontend Routes

### A. 19 Modul Backend REST (`/api/*`) & WebSocket (`/realtime`)

| Modul | Prefix Endpoint Utama | Fungsi & Guard Kunci |
| :--- | :--- | :--- |
| **Health** | `GET /api/health` | Cek konektivitas DB (`SELECT 1`); kembalikan HTTP `503 Service Unavailable` terstruktur bila DB unreachable |
| **Auth** | `POST /auth/login`, `/refresh`, `/logout`, `GET /auth/me`, `GET/PATCH /auth/profile`, `POST /auth/change-password` | `@Throttle` ketat login (10/mnt) & refresh (30/mnt), rotasi token `$transaction` + reuse detection, self-profile & circle avatar |
| **Users** | `GET/POST /users`, `PATCH /users/:id/role`, `GET /users/:id/sessions`, `POST /users/:id/revoke-sessions`, `DELETE /users/:id/sessions/:sessionId` | Enforcing `ROLE_RANK`, blokir self-demotion, revoke `RefreshToken` + `disconnectUser` WS saat role/status/sesi dicabut |
| **RBAC** | `GET /rbac/roles`, `GET /rbac/permissions`, `PATCH /rbac/roles/:id/permissions` | Permission matrix dinamis 6+1 role |
| **Organization** | `/org/sites`, `/org/departments`, `/org/sections`, `/org/positions`, `/org/tree` | Struktur organisasi & org hierarchy, guard `Position.defaultRoleCode = SUPER_ADMIN` |
| **Employees** | `GET/POST/PATCH /employees`, `PATCH /employees/:id/status` | Direktori karyawan, relasi atasan, link akun `User` tervalidasi |
| **Masters** | `/masters/equipment`, `/masters/categories`, `/masters/materials` | Master aset (`serialNumber @unique`), failure mode, sparepart catalog + proteksi soft-deactivate bila masih dipakai WO aktif |
| **Tickets** | `GET/POST/PATCH /tickets` (`?limit=&offset=`), `/:id/assign`, `/:id/transition`, `/:id/materials`, `/:id/manpower`, `/:id/work-done`, `/:id/comments` | State machine atomik `$transaction`, timer active repair vs hold wait, sync status `Equipment`, terminal state lock, anti self-approval, collision-safe `Ticket.code`, validasi query enum & pagination |
| **Workforce** | `/workforce/shifts`, `/patterns`, `/periods`, `PATCH /periods/:id/close`, `/roster`, `/roster/assign`, `/roster/overrides/bulk`, `/kimper/toggle`, `/leaves`, `/attendance/*` (`clock-in`, `clock-out`, `manual`, `:id/verify`), `/on-call/*`, `/training/*` | Timezone `Asia/Makassar`, shift malam 24h `clockOut`, `RosterPeriod.isClosed` guard, 120d calendar horizon, 2-way KIMPER, IDOR guard |
| **Payroll** | `GET/PUT /payroll/me/profile`, `GET /payroll/me/statement`, `DELETE /payroll/me/change-requests/:requestId`, `GET /payroll/hr/summary`, `GET /payroll/hr/employee/:id/statement`, `PUT /payroll/hr/employee/:id/profile`, `POST /payroll/hr/employee/:id/verify`, `GET /payroll/hr/change-requests`, `POST /payroll/hr/change-requests/:id/review`, `POST /payroll/hr/runs/freeze`, `DELETE /payroll/hr/runs/:periodId` | Strict private `PAYROLL_SELF` vs `PAYROLL_ADMIN`, `O(1)` batched `getHrSummary`, single shared `computeStatementFromPreloaded`, `verifiedOvertimeHrs`, deterministic THR, **Immutable Frozen Payroll Snapshot** |
| **KPI** | `GET /kpi/dashboard`, `GET /kpi/export/xlsx` | `departmentId` consistent filter, full `days * workRatio`, merged overlapping downtime intervals, non-inflated weighted composite, & **Multi-Sheet Excel `.xlsx` ber-chart native** (4 sheet: Executive Summary + Chart, Technician Scorecard, Equipment Reliability, WO Breakdown) |
| **Public** | `GET /public/overview` | Ringkasan publik dengan in-memory TTL cache 30 detik + single-flight deduplication |
| **Audit** | `GET /audit` | Riwayat kronologis `AuditLog` (`PERMISSIONS.AUDIT_READ`) |
| **Media** | `GET /media`, `POST /media/upload`, `GET /media/:id/signed-url`, `DELETE /media/:id`, `GET /media/download/:id` | Validasi *magic bytes* (JPG/PNG/WebP/HEIC/HEIF/PDF), konversi `HEIC/HEIF → WebP` + thumbnail 480px (`heic-convert` + `sharp`), abstraksi `StorageService` (Local Volume HMAC signed URL & S3-compatible SigV4 presigned URL untuk R2/MinIO/S3), GPS geotag, idempotency `clientMutationId` |
| **Sync** | `GET /sync/bootstrap`, Global `IdempotencyInterceptor` (`X-Client-Mutation-Id`) | Snapshot baca offline terfilter RBAC (Master, Tiket aktif, Roster & Absensi pribadi), eksekusi *at-most-once* berbasis `ClientMutationLog`, optimistic locking `409 SYNC_CONFLICT` pada Work Order, serta `clientTimestamp` untuk Clock-In/Out offline |
| **Fleet** | `GET /fleet/overview`, `GET/POST/PATCH /fleet/vehicles`, `POST /fleet/vehicles/:id/restore`, `GET/POST/DELETE /fleet/templates`, `GET/POST /fleet/prestarts`, `GET /fleet/prestarts/:id`, `GET/POST /fleet/defects` | Auto-seed template P2H tambang `P2H-LV-MINING`, cek SIMPER/KIMPER, Safety Interlock (`GROUNDED_DO_NOT_OPERATE`), Auto-WO pada defect `CRITICAL_NO_GO`/`MAJOR`, & auto-restore `READY` saat WO selesai (`APPROVED`/`CLOSED`) |
| **Notifications** | `GET /notifications`, `GET /notifications/vapid-public-key`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`, `POST/DELETE /notifications/subscriptions`, `POST /notifications/scan-alerts` | Multi-channel dispatcher (DB + WS `notification:created` + Web Push VAPID + FCM Android), trigger real-time WO CRITICAL/Assigned/Approval/Rework/Fleet Grounded, & scanner periodik/manual SLA + expiry H-60/H-30/H-7 |
| **Imports** | `GET /imports/template/:target`, `POST /imports/execute` | **Unified Batch Import Engine** (6 target: `EMPLOYEES`, `VEHICLES`, `EQUIPMENT`, `MATERIALS`, `CATEGORIES`, `TRAINING_RECORDS`), strict RBAC per target, O(1) preloaded lookup, alias header ID/EN, Dry-Run validation preview, 2-pass atomic `$transaction` (termasuk link hierarki `supervisorCode`), & audit `BATCH_IMPORT_EXECUTED` |
| **Realtime** | WS `/realtime` (`ticket:*`, `audit:logged`, `fleet:updated`, `notification:created`) | Isolasi room `tickets`, `audit`, & `user:<ID>` per permission, verifikasi `isActive`, dynamic CORS & token callback |

### B. Inventaris 19 Frontend Routes (`apps/web/src/app`)

| Route | Akses / Permission | Mode Layout | Fitur Utama |
| :--- | :--- | :--- | :--- |
| `/login` | Publik | Responsive Center Card | Login email/password + **Show/Hide Password toggle**, hidden demo credentials di produksi |
| `/public` | Publik / `GUEST` | Responsive Public Portal | Ringkasan operasional publik & struktur umum |
| `/` | `ticket:read` | Desktop + Mobile | FMS Work Orders Board (Queue, Outstanding, Hold, Approval, Closed), Live WS sync, Create WO Modal (**offline IndexedDB cache & Outbox queue**) |
| `/tickets/[id]` | `ticket:read` | Desktop + Mobile | Detail WO, State Machine Transitions (**optimistic locking**), Material/Manpower/Work Done, **6. Field Photos & Documents** (Kamera/HEIC/PDF + GPS + Lightbox + Offline Blob Outbox), Comments |
| `/tickets/[id]/print` | `ticket:read` | Print A4 Portrait | Printable Work Order Sheet lengkap dengan blok tanda tangan & lampiran bukti foto lapangan |
| `/fleet` | `ticket:read` | Desktop + Mobile | **Fleet / Sarana & P2H Prestart Control**: Fleet Units + STNK/KIR/Asuransi/Commissioning H-60/H-30/H-7 badges, Interactive P2H Form + live Safety Interlock preview + offline Outbox + photo upload, Defect Reports & Auto-WO links, P2H Templates |
| `/fleet/prestart/[id]/print` | `ticket:read` | Print A4 Portrait | **Printable Form P2H A4**: header unit, status SIMPER/KIMPER, stempel PASS / GROUNDED NO-GO, tabel checklist, Auto-WO defect, foto bukti & 3 kolom tanda tangan |
| `/workforce` | `workforce:read` | **True Split Rendering** (`DesktopWorkforceView` / `MobileWorkforceView`) | Roster Matrix (Day 1–60 SPV/FM, 1–90 NST, Fixed Off, Pre-RR Alert, Fatigue Guard, 2-Way KIMPER, Coverage Matrix), Period Lock (`Tutup Buku`/`Buka Kunci`), Custom Shift & 90D Weekly Rotation, Leaves, Attendance (**Offline Pit Clock-In/Out dengan `clientTimestamp` & GPS** + SPV Verification), On-Call, Training Matrix, **IndexedDB Read Cache** |
| `/workforce/print` | `workforce:read` | Export Studio A4 Landscape | Roster Export Studio: **2-Way Toggle HD PNG (2x/3x) & PDF A4 Landscape**, Legend & Sign-off Blocks |
| `/compensation` | `payroll:self` | Desktop + Mobile | **My Compensation** (strict pribadi), 3 Mode Data (`Hybrid` / `Forecast` / `Actual Verified`), Daily Timesheet & Overtime Breakdown, What-If Simulator, Self-Edit / Change Request Submission |
| `/compensation/hr` | `payroll:admin` | Desktop + Mobile | **HR Payroll Summary** (Admin HR & Super Admin), Batch Payroll Table, Change Request Diff Review Queue (Approve/Reject), Verified Toggle, CSV Export (sanitized `escapeCsvCell`) |
| `/compensation/print` | `payroll:self` / `payroll:admin` | Export Studio A4 Portrait/Landscape | Payslip & HR Summary Export Studio: **2-Way Toggle HD PNG (2x/3x) & PDF A4**, `table-fixed`, dinamis `paidWorkHours` footer |
| `/kpi` | `kpi:read` | Split Desktop Table / Mobile Clay Cards | Performance Ratio Index (tanpa zero-denominator inflation), Attendance Ratio, WO Completion, Redo/FTFR, MTTR/MTBF/Availability (merged downtime), Wrench Time, Training Compliance, **CSV & Multi-Sheet Excel (`.xlsx`) Export**, & link ke Executive PDF Studio |
| `/kpi/print` | `kpi:read` | Export Studio A4 Landscape | **Executive BI Export Studio**: SVG Charts (Core KPI Indices & WO Status Distribution), Equipment Reliability & Top 10 Technician Tables, **2-Way Toggle HD PNG (2x/3x) & PDF A4 Landscape**, Direct Excel `.xlsx` download, & Executive Sign-off |
| `/employees` | `employee:read` | Desktop + Mobile | Direktori Karyawan, Org Chart & Reporting Hierarchy, Link ke User Account, & **Batch Import CSV Karyawan** |
| `/masters` | `master:read` | Desktop + Mobile | CRUD Equipment/Alat Berat, Failure Categories, Material Catalog, & **Batch Import CSV Multi-Target** (auto-sinkron dengan tab aktif) |
| `/profile` | Authenticated (All Roles) | Desktop + Mobile | **Self-Profile**: edit nama/kontak/darurat, **Circle Avatar Cropper** (drag pan + zoom in/out + slider + 256×256 WebP/JPEG), ubah password mandiri |
| `/admin/rbac` | `rbac:read` / `user:read` | Desktop + Mobile | Manajemen User, Role & Permission Matrix (dengan Confirm Pop-Up untuk perubahan role/status & badge status akurat) |
| `/audit` | `audit:read` | Desktop + Mobile | Audit Trail kronologis real-time (isolasi room WS khusus pemegang `audit:read`) |

---

## 1.5 Standar Desain UI/UX (`COLLABS UI GUIDELINES v1.0`)

- **Core Tokens:**
  - *Light Theme:* App `#F2F5F9`, Surface `#FFFFFF`, Secondary `#E9EEF4`, Primary Text `#172333`, Secondary Text `#66768A`, Accent `#2478D4`, Border `#DCE3EB`.
  - *Dark Theme:* App `#111820`, Surface `#1B2632`, Secondary `#253342`, Primary Text `#F0F4F8`, Secondary Text `#A3B1C0`, Accent `#66AFFF`, Border `#344454`.
- **Typography:** `IBM Plex Sans` + `IBM Plex Mono`, wajib `tabular-nums` untuk counter, jam kerja, nominal IDR, timestamp, dan metrik KPI.
- **Corner Radius:** `6px` small controls (`rounded-ctrl`), `10px` standard cards (`rounded-card`), `14px` large panels (`rounded-panel`), `16px` floating overlays (hindari pill berlebihan).
- **Materials (*Industrial Tactile Glass*):**
  - *Skeuomorphism:* Tactile buttons, toggles, switches, active sidebar items.
  - *Claymorphism:* Dashboard stat cards, summary widgets, mobile cards, sidebar containers.
  - *Liquid Glass:* Sticky header bar, `GlassModal` Portal overlays, `FeedbackProvider` frosted confirm pop-up & floating banners (dengan fallback opaque; **jangan dipakai di tabel data padat**).
- **Documented Alignments (Rule 11.15):**
  - Backend Prisma `TicketStatus` menegakkan 9 status (`QUEUED`, `WAITING_PERMIT`, `IN_PROGRESS`, `WAITING_PART`, `PENDING_APPROVAL`, `REWORK_REQUIRED`, `APPROVED`, `CLOSED`, `CANCELLED`), dengan `Outstanding` dihitung sebagai backlog non-terminal aktif dan `APPROVED` ditampilkan sebagai `Completed`. Status FMS tambahan (`Waiting for Labor`, `Specialist Required`, `Escalated`) dapat ditambahkan langsung ke enum yang sama pada fase berikutnya.
- **Aturan Bilingual & UX Resilience:**
  - Judul halaman & label navigasi menu tetap dalam **EN**; sub-konten, petunjuk, peringatan, dan dialog default **ID** dengan toggle ID/EN via `useI18n()`.
  - `GlassModal` Portal (`document.body`) + ref-counted body scroll lock + Escape guard; `FeedbackProvider` antrean confirm + capture-phase Escape + toast timer cleanup; longest-prefix active sidebar matcher (`navConfig.ts`); sanitasi CSV `escapeCsvCell` di seluruh ekspor.

---

## 1.6 Panduan Deployment Produksi, Backup & Security Checklist (Debian 12 / Ubuntu 24.04)

### A. Spesifikasi VPS & Persiapan Firewall
- **Sizing:** 2 vCPU · 4 GB RAM · 60–80 GB SSD · Debian 12 (Bookworm) atau Ubuntu Server 24.04 LTS.
- **Stack Container (`docker-compose.yml`):** `postgres` (1024m), `api` (768m), `web` (768m), `cloudflared:2025.1.0` (256m), `db-backup` (256m) — total limit ≤ 3.07 GB, **0 port publik**.

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y ca-certificates curl ufw

# Firewall: izinkan SSH saja (Cloudflare Tunnel memakai outbound HTTPS/QUIC)
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw enable
```

### B. Konfigurasi Cloudflare Tunnel (Zero Trust)
1. Buka **Cloudflare Zero Trust → Networks → Tunnels → Create a tunnel** (pilih `Cloudflared`, salin **Tunnel Token**).
2. Tambahkan dua **Public Hostnames** yang mengarah ke nama service internal Docker Compose:
   - `app.example.com` → Service Type `HTTP`, URL `web:3000`
   - `api.example.com` → Service Type `HTTP`, URL `api:4000`
3. Pastikan **WebSockets** aktif di **Cloudflare Dashboard → Network → WebSockets** untuk Socket.IO live sync.
4. *(Opsional Staging)* Tambahkan policy **Cloudflare Access** di depan `app.example.com` sambil tetap mempertahankan JWT Auth + RBAC level aplikasi untuk web, PWA, dan mobile APK.

### C. Deploy & Seed via Docker Compose

```bash
cp .env.example .env
chmod 600 .env
nano .env
```

Variabel `.env` wajib:
- `POSTGRES_PASSWORD` — rahasia acak kuat (**hindari karakter reserved URL** `@ : / ? # % &` karena disisipkan ke `DATABASE_URL`)
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (`openssl rand -hex 32`)
- `CORS_ORIGIN=https://app.example.com` (**wajib** — API fail-fast di produksi jika kosong)
- `SITE_TIMEZONE=Asia/Makassar` (WITA / UTC+8 — dipakai untuk absensi, shift malam, dan cutoff payroll 16–15)
- `TRUST_PROXY=1` (akurasi `req.ip` & rate limiting di balik Cloudflare Tunnel)
- `NEXT_PUBLIC_API_URL=https://api.example.com` & `NEXT_PUBLIC_WS_URL=https://api.example.com`
- `CLOUDFLARE_TUNNEL_TOKEN=<token>` (**wajib** — dikirim via env `TUNNEL_TOKEN` ke `cloudflare/cloudflared:2025.1.0`)
- *(Media Storage — Fase D1)* `STORAGE_DRIVER=local` (default, tersimpan di Docker volume `media_uploads:/app/uploads` dengan signed URL HMAC-SHA256) atau `STORAGE_DRIVER=s3` dengan `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (Cloudflare R2 / MinIO / AWS S3 via pure Node SigV4), `MEDIA_MAX_BYTES=15728640`, `MEDIA_SIGNED_URL_TTL_SEC=900`.
- *(Multi-Channel Push — Fase E, opsional)* `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (untuk background Web Push PWA; generate via `npx web-push generate-vapid-keys`), serta `FCM_SERVER_KEY` & `FCM_ENDPOINT` (untuk Android APK push di Fase F).

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f api web cloudflared

# Seed akun awal (segera ganti password default!)
docker compose exec api npm run prisma:seed
```

> **Catatan Produksi:** Pada `NODE_ENV=production`, kredensial demo (`ChangeMe123!`) dan tombol autofill otomatis disembunyikan di `/login` dan `/employees`.  
> **Catatan Workflow Lokal Saat Ini:** Pengembangan & pengujian Fase B+ dilakukan **lokal tanpa rebuild Docker Compose** sampai perubahan di-commit & di-push ke GitHub untuk di-pull di VPS Debian.

### D. Automated Off-Site PostgreSQL Backup (`db-backup`)
Service `db-backup` menjalankan `pg_dump` harian pukul `02:00 UTC` via `infra/backup/backup.sh` dengan `umask 077`, file temp, validasi non-empty, uji integritas `gzip -t`, dan log ke stdout container (`docker compose logs db-backup`). Untuk sinkronisasi off-site (Cloudflare R2 / AWS S3 / Backblaze B2):
1. Buat `infra/backup/rclone.conf` (jangan di-commit ke git).
2. Aktifkan volume mount `rclone.conf` di `docker-compose.yml` pada service `db-backup`.
3. Set `BACKUP_REMOTE_TARGET=r2:minecolabs-backups/pg` di `.env`.
4. Uji manual:
   ```bash
   docker compose up -d db-backup
   docker compose exec db-backup /usr/local/bin/backup.sh
   ```

### E. Operational Security & Staging Smoke-Test Checklist
- [ ] Port PostgreSQL `5432`, API `4000`, Web `3000` tidak dipublikasikan di `docker-compose.yml` & diblokir UFW.
- [ ] Seluruh trafik melalui HTTPS/WSS via Cloudflare Tunnel (`app.*` dan `api.*`).
- [ ] `CORS_ORIGIN` cocok dengan origin web aktual & `TRUST_PROXY=1` aktif.
- [ ] Password akun seed sudah diganti/dihapus; `/login` tidak menampilkan autofill di produksi.
- [ ] Role RBAC granular (`SUPER_ADMIN` s/d `GUEST`) ditetapkan sesuai *least privilege*.
- [ ] `.env` dibatasi `chmod 600` dan tidak pernah di-commit ke Git.
- [ ] Backup off-site PostgreSQL teruji dengan simulasi *restore* berkala.
- [ ] Smoke test staging terverifikasi: login/refresh/rate-limit, isolasi room WS, clock-in/clock-out (termasuk shift malam `Asia/Makassar`), transisi/lock tiket, lock periode tutup buku, dan validasi profil payroll.
- [ ] Kebijakan retensi audit log & residensi data perusahaan disetujui sebelum data site riil diunggah.

---

# Bagian 2 — Master Changelog & Typing Detail History

## 2.1 Timeline Rilis & Commit Lengkap

| Versi / Commit | Tanggal (WITA) | Fase / Tema | Ringkasan Perubahan & Detail Typing History |
| :--- | :--- | :--- | :--- |
| **`424c82e`** | 2026-12-06 21:01 | **v0.1 — Initial Fullstack Scaffold** | Scaffold monorepo (`apps/api`, `apps/web`, `packages/shared`), Docker Compose + Cloudflare Tunnel + `db-backup`. **Typing awal:** 4 enum (`UserRole` 3 role, `TicketStatus` 4 status, `TicketPriority`, `AuditAction`), 5 model Prisma (`User`, `RefreshToken`, `Ticket`, `TicketComment`, `AuditLog`), 4 route frontend (`/login`, `/`, `/tickets/[id]`, `/audit`), PWA dasar (`manifest.webmanifest`, `sw.js`). |
| **`2077569`** | 2026-12-06 21:52 | **v0.2 — RBAC 6+1, Org & Employee** | Migrasi dari 3 role statis ke **6+1 Granular RBAC** (`RoleCode`, `Role`, `Permission`, `RolePermission`, `PermissionsGuard`). Penambahan struktur organisasi (`Site`, `Department`, `Section`, `Position`), entitas `Employee` (1-to-1 opsional ke `User`, self-relation `supervisorId`), portal `/public`, `/employees`, `/admin/rbac`. **Typing:** tambah `PERMISSIONS`, `ROLE_META`, `EmploymentType`, `EmploymentStatus`, `OrgTreeDto`, `EmployeeDto`. |
| **`9af0e38`** | 2026-12-07 22:27 | **v0.3 — Theme Palette & Docker Fixes** | Penerapan tema Blue-White + Dark Mode palette dan perbaikan Dockerfile build monorepo. |
| **`56aabf5`** | 2026-12-10 14:31 | **v0.4 — COLLABS UI Guidelines v1.0** | Adopsi penuh sistem desain *Industrial Tactile Glass* (`ClayCard`, `Panel`, `GlassModal`, `AppShell`, `IBM Plex Sans`/`Mono` `tabular-nums`, token CSS Light/Dark). |
| **`d8cfa0a`** | 2026-12-13 15:25 | **v0.5 — Phase 1B WO & Phase 2A Workforce/KPI** | **Work Order Lengkap:** perluasan `TicketStatus` menjadi 9 status state-machine + `WorkType`, `EquipmentStatus`, `MaterialRequestStatus`; model baru `Equipment`, `TicketCategory`, `MaterialCatalog`, `TicketStatusHistory`, `TicketMaterial`, `TicketManpower`, `TicketWorkDone`; halaman `/masters` & `/tickets/[id]/print`. **Workforce & KPI:** model `ShiftTemplate`, `WorkCyclePattern`, `EmployeeRosterAssignment`, `LeaveRequest`, `AttendanceLog`, `OnCallSchedule`, `OnCallCallout`, `TrainingCatalog`, `EmployeeTrainingRecord`; halaman `/workforce` & `/kpi`. **Typing:** tambah `KpiDashboardDto`, `TechnicianKpiRowDto`, `EquipmentReliabilityRowDto`, `TrainingMatrixResponseDto`. |
| **`df3da01`** | 2026-12-19 16:40 | **v0.6 — Mining Roster, Bilingual, Export Studio & Payroll Module** | **Workforce Mining Operations:** model `RosterPeriod`, `EmployeeRosterOverride`; enum `ScheduleCategory` & `RosterPositionGroup` (`SPV`/`FM` 60d, `NST` 90d, `OFFICE`/`NS-OFF`); custom shift hours (Foreman+), 90-day weekly shift checklist, fixed weekly off, Pre-RR H-7 alert, NS→DS fatigue guard, 2-way `HSE-KIMPER` sync, Coverage Matrix (Day/Night SPV/FM/NST/KIMPER/PENGAWAS), true Desktop/Mobile split rendering, **Bilingual ID/EN (`useI18n`)**, **FeedbackProvider** (loading progress & frosted confirm pop-up), **Roster Export Studio** (`HD PNG 2x/3x` & `PDF A4 Landscape`). **Private Payroll & Compensation (Cutoff 16–15):** model `EmployeeCompensationProfile`, `CompensationChangeRequest`, enum `CompensationRequestStatus`; shared engine PP 35/2021 + PP 58/2023 TER A/B/C + BPJS + THR + pembulatan Rp 100; live sync Roster ↔ Clock-In/Out ↔ Foreman/SPV Attendance Verification (`isVerifiedBySpv`, `verifiedWorkHours`, `verifiedOvertimeHrs`) ↔ On-Call ↔ Payroll (3 data modes: `hybrid`, `forecast`, `actual_verified`); halaman `/compensation` (+ What-If Simulator), `/compensation/hr` (+ Change Request Diff Approval Queue), `/compensation/print` (`HD PNG` & `PDF A4`). **Typing:** tambah `PERMISSIONS.PAYROLL_SELF`, `PERMISSIONS.PAYROLL_ADMIN`, `PtkpStatus`, `CompensationProfileDto`, `PayrollDailyRowDto`, `PayrollStatementDto`, `HrPayrollSummaryDto`, `CompensationChangeRequestDto`, `PayrollDataMode`, `PayrollDailySource`. |
| **`14adc24`** | 2026-12-19 23:17 | **v0.7 — P0 Security & Integrity Hardening** | Penutupan seluruh temuan **Critical & P0 High** audit (lihat rincian Tabel 2.2 di bawah). **Typing/Util:** tambah `apps/api/src/common/utils/timezone.util.ts` (`Asia/Makassar`), strict validator `@Min(0)`/`@Max(...)` pada `UpsertCompensationProfileDto`, anti-`NaN`/`Infinity` di engine shared. |
| **`c7cc358`** | 2026-12-20 13:10 | **v0.8 — Fase A: UX Polish, Auth Resilience & Self-Profile** | Single-flight refresh lock (`api.ts`), `mc:auth-expired` + `refreshMe()` (`auth-context.tsx`), dynamic Socket.IO auth callback (`socket.ts`); `GlassModal` Portal + ref-counted body scroll lock + Escape guard (`Surface.tsx`), `FeedbackProvider` confirm queue + capture-phase Escape + toast timer cleanup; longest-prefix active nav matcher (`navConfig.ts`), `sw.js` v3 cross-origin skip, `next.config.ts` security headers, `escapeCsvCell` anti CSV formula injection di `/kpi` & `/compensation/hr`, RBAC & Ticket delete Confirm Pop-Ups, fix badge `"Disabled"`, **Show/Hide Password** di `/login`; **Self-Profile Module** (`User.avatarUrl`, `GET/PATCH /api/auth/profile`, `POST /api/auth/change-password`, `/profile`, `AvatarCropModal`, `UserAvatar`); pecah 3-way circular DI NestJS (`RbacService ↔ AuditService ↔ RealtimeGateway`) via `@Inject(forwardRef(...))`. **Typing:** tambah `UpdateProfileDto`, `ChangePasswordDto`, `UserProfileDto`, `UserSummary.avatarUrl`, `escapeCsvCell()`. |
| **`57bfbbc`** | 2026-12-27 07:15 | **v0.9 — Fase B: Stability, Scalability & Business Accuracy** | **Payroll Scalability & Accuracy:** refactor `getHrSummary()` dari N+1 ke `O(1)` batched queries + berbagi `computeStatementFromPreloaded()` dengan `buildStatementForEmployee()`; batch-load `reviewers` & `profiles` di `listHrChangeRequests()`; hormati `AttendanceLog.verifiedOvertimeHrs`; `tenureMonths` THR deterministik terhadap `roster.to`; isi `paidWorkHours` + fix footer `Jam Dibayar` di `/compensation/print`. **Workforce Period Lock & Horizon:** `assertDatesNotInClosedPeriod()` & `assertRangeNotInClosedPeriod()` pada roster override, clock-in/out, absensi manual, verifikasi SPV, callout, dan approval cuti; endpoint `PATCH /api/workforce/periods/:id/close` + `SetRosterPeriodClosedDto`; tombol **Tutup Buku / Buka Kunci** + badge `CLOSED` + Frosted Glass Confirm Pop-Up di `PeriodPlannerModal`; selaraskan batas `getRosterCalendar` `93 → 120` hari. **KPI Accuracy & UI Sync:** filter `departmentId` pada `attendanceLog`, `ticketManpower`, `onCallCallout`; hapus cap 14 hari pada `expectedScheduled`; ekstrak `packages/shared/src/engines.ts` + tambah `mergeDowntimeIntervalsHours()` & `computeWeightedCompositeIndex()`; tampilkan `—` tanpa inflasi `100%` / `NaN` di `/kpi`. **Docs & Local Tests:** konsolidasi `/docs` menjadi 1 file master + `packages/shared/test/core-engines.test.mjs` (**6/6 PASS** via `node --test`). |
| **`32a56f0`** | 2026-12-27 07:25 | **v1.0 — Fase C: Data Integrity, Payroll Snapshot, Business Guards & Sessions** | **Fase C1 (Schema & Payroll Snapshot):** model baru `PayrollRun` & `PayrollRunItem` (total 35 model Prisma) untuk **Immutable Frozen Payroll Snapshot** (`POST /payroll/hr/runs/freeze`, `DELETE /payroll/hr/runs/:periodId`, otomatis mengunci `RosterPeriod.isClosed = true`, otomatis menyajikan arsip beku pada `/compensation` & `/compensation/hr`); migrasi 10 kolom finansial IDR `EmployeeCompensationProfile` dari `Float` → `Decimal(14,2)` dengan koersi aman `toNum()`; `onDelete: Restrict` pada tabel historis (`TicketManpower`, `AttendanceLog`, `EmployeeTrainingRecord`, `CompensationChangeRequest`, `PayrollRunItem`); `@unique` `Equipment.serialNumber`; index FK baru pada `Ticket` & `AuditLog`; guard aman `PRISMA_USE_MIGRATIONS` pada `docker-entrypoint.sh`. **Fase C2 (Business Guards, Scale & Sessions):** blokir *self-approval* tiket (dengan break-glass `SUPER_ADMIN`), collision-safe `Ticket.code` retry (`randomBytes` + `P2002` retry), validasi query enum & pagination (`limit`/`offset`) pada `GET /tickets`, guard `Position.defaultRoleCode = SUPER_ADMIN`, proteksi soft-deactivate `Equipment`/`TicketCategory`/`MaterialCatalog` yang masih direferensikan WO aktif, `HealthController` HTTP `503` terstruktur, TTL cache 30 detik + single-flight pada `GET /public/overview`, manajemen & revoke sesi user (`GET /users/:id/sessions`, `POST /users/:id/revoke-sessions`, `DELETE /users/:id/sessions/:sessionId`) + tombol **Cabut Sesi** di `/admin/rbac`, UI banner & tombol **Bekukan / Buka Snapshot** di `/compensation/hr` & `/compensation`, serta null-safety `ticket.reporter?.fullName` di `/tickets/[id]/print`. **Typing & Tests:** tambah `PayrollSnapshotMetaDto`, `UserSessionDto`, `FreezePayrollRunDto`; **7/7 unit test lokal PASS** + verifikasi statis 35 model & ekspor shared. |
| **`f6c2f85`** | 2026-12-27 15:05 | **v1.1 — Fase D: Field Media Pipeline & Offline-First Auto-Sync Engine** | **Fase D1 (Field Media Pipeline — Segmen 1):** model baru `MediaAttachment` + enum `MediaCategory` (`BEFORE`/`PROGRESS`/`AFTER`/`DOCUMENT`) & `MediaEntityType` (`TICKET`/`ATTENDANCE`/`PRESTART`/`EQUIPMENT`/`GENERAL`) + `AuditAction` (`MEDIA_UPLOADED`, `MEDIA_DELETED`, parity 35/35); `MediaModule` (`/api/media/*`) dengan validasi *magic bytes* (`detectMediaMagicBytes` untuk JPG/PNG/WebP/HEIC/HEIF/PDF), sanitasi nama file (`sanitizeMediaFilename`), pipeline konversi server-side `HEIC/HEIF → WebP` + thumbnail 480px (`heic-convert` & `sharp` di `optionalDependencies`), abstraksi `StorageService` (Local Volume `media_uploads:/app/uploads` + HMAC-SHA256 `timingSafeEqual` signed URLs, serta pure Node AWS **S3 SigV4** PUT/DELETE/Presigned GET untuk Cloudflare R2 / MinIO / AWS S3), `helmet` `crossOriginResourcePolicy: cross-origin` untuk `<img src>` lintas subdomain, serta komponen UI `TicketMediaSection` (kamera lapangan `capture="environment"`, GPS geotag, filter kategori, Lightbox `GlassModal`, confirm delete, dan lampiran foto di `/tickets/[id]/print`). **Fase D2 (Offline-First IndexedDB & Auto-Sync — Segmen 2):** model `ClientMutationLog` + global `IdempotencyInterceptor` (`X-Client-Mutation-Id`, scoped per `userId`, header `X-Idempotency-Replayed`), `Ticket.version` + `evaluateOptimisticConflict()` returning `409 SYNC_CONFLICT` pada `update`/`transition`, `ClockActionDto.clientTimestamp` (validasi rentang -72j s/d +5m) untuk Clock-In/Out *blank-spot* di pit, `GET /api/sync/bootstrap` snapshot baca terfilter RBAC, IndexedDB native wrapper `offline-db.ts` (`readCache`, `outbox` dengan dukungan `Blob`, `meta`, pembersihan cache saat ganti user), `OfflineSyncProvider` dengan *exponential backoff* (`computeSyncBackoffMs`), `SyncStatusPill` & Queue Drawer di `DesktopShell`/`MobileShell` (Resolusi Konflik: *Keep Server* / *Force My Change* / *Retry* / *Discard*), integrasi offline di `/`, `/tickets/[id]`, `/workforce`, serta upgrade `sw.js` v4 (*stale-while-revalidate* `/_next/static/`). **Typing & Tests:** tambah `MediaCategory`, `MediaEntityType`, `MediaAttachmentDto`, `SyncBootstrapDto`, `OfflineMutationKind`, `OfflineOutboxStatus`, `DetectedMediaFile`, `ApiError`; **11/11 unit test lokal PASS** + verifikasi 37 model, 18 enum, dan 224 ekspor `@minecolabs/shared`. |
| **`f871e69`** | 2026-12-27 15:20 | **v1.2 — Fase E: Fleet / Sarana, P2H Safety Interlock & Multi-Channel Push** | **Segmen 10 (Fleet / Sarana, P2H & Defect Report):** 6 model Prisma baru (`Vehicle`, `PrestartTemplate`, `PrestartItem`, `PrestartInspection`, `PrestartInspectionAnswer`, `VehicleDefectReport`) + 5 enum (`VehicleStatus`, `PrestartItemSeverity`, `PrestartCheckResult`, `PrestartOverallStatus`, `DefectReportStatus`) + 6 `AuditAction` baru (parity 41/41); `FleetModule` (`/api/fleet/*`) dengan auto-seed template tambang `P2H-LV-MINING`, pengecekan otomatis SIMPER/KIMPER dari `EmployeeTrainingRecord`, **Safety Interlock** `evaluatePrestartSafetyInterlock()` (`CRITICAL_NO_GO` gagal → `GROUNDED_DO_NOT_OPERATE` + Auto-WO CRITICAL; `MAJOR` gagal → Auto-WO HIGH), **Auto-Restore** unit ke `READY` di `TicketsService.transition()` ketika seluruh WO defect kritis unit selesai (`APPROVED`/`CLOSED`), halaman baru `/fleet` (4 tab + live Safety Interlock banner + offline Outbox `PRESTART_SUBMIT` + foto `entityType=PRESTART` + compliance chips STNK/KIR/Asuransi/Commissioning) & `/fleet/prestart/[id]/print` (Form P2H A4). **Segmen 6 (Multi-Channel Notifications):** 2 model baru (`PushSubscription`, `UserNotification` ber-`dedupeKey`) + 3 enum (`NotificationSeverity`, `NotificationCategory`, `PushChannel`); `NotificationsModule` (`/api/notifications/*`) mengirimkan alert ke DB + Socket.IO `user:<ID>` (`notification:created`) + **Web Push VAPID** (`web-push` di `optionalDependencies`) + **FCM Android**, terhubung otomatis pada WO `CRITICAL`/Assign/Approval/Rework & Unit Grounded, plus **SLA & Expiry Scanner** (`evaluateExpiryAlertTier` H-60/H-30/H-7/EXPIRED untuk WO SLA, sertifikat Training/KIMPER, dan dokumen Sarana); `NotificationBell` & Drawer di `DesktopShell`/`MobileShell` + `sw.js` v5 (`push` & `notificationclick`). **Typing & Tests:** tambah 8 enum + 11 DTO (`VehicleDto`, `PrestartTemplateDto`, `PrestartInspectionDto`, `VehicleDefectReportDto`, `FleetOverviewDto`, `UserNotificationDto`, `NotificationInboxDto`, dll.); **13/13 unit test lokal PASS** + verifikasi 45 model, 26 enum, 41 `AuditAction`, dan 265 ekspor `@minecolabs/shared`. |
| **`967b193`** | 2026-12-27 15:30 | **v1.3 — Fase F: Executive BI Export (`.xlsx`/PDF Charts), Android APK & CI/CD** | **Segmen 7 (Executive BI Export):** generator **Excel `.xlsx` multi-sheet ber-chart native** zero-dependency (`apps/api/src/kpi/xlsx-builder.util.ts`: 4 sheet `Executive Summary` + embedded DrawingML Bar Chart, `Technician Scorecard`, `Equipment Reliability`, `WO Status Breakdown`, sanitasi formula injection), endpoint `GET /api/kpi/export/xlsx`, `apiFetchBlob()` dengan single-flight 401 refresh di `api.ts`, tombol **Excel (`.xlsx`)** & **PDF Eksekutif & Chart** di `/kpi`, serta halaman baru `/kpi/print` (Executive BI Export Studio dengan SVG Charts, tabel reliability & scorecard, **HD PNG 2x/3x** & **PDF A4 Landscape**). **Segmen 8 (Android Native APK — Capacitor 6):** workspace `apps/mobile/` (`package.json`, `capacitor.config.ts`, Camera/Geolocation/Network/Filesystem/PushNotifications/SplashScreen/StatusBar, `www/index.html`, `README.md`), isolasi root `workspaces` (`packages/*`, `apps/api`, `apps/web`) agar Docker build tetap ramping, serta runtime `capacitor-bridge.ts` yang otomatis mendaftarkan token FCM Android (`channel: FCM_ANDROID`) ke `NotificationsController` saat dibuka di APK. **CI/CD Quality Gate:** `.github/workflows/ci.yml` (4 job: Shared Unit Tests, Prisma Validate & API Build, Web `tsc` & Next Build, Playwright E2E Smoke Suite), `apps/web/playwright.config.ts`, `apps/web/e2e/smoke.spec.ts`, & update `apps/web/tsconfig.json`. **Tests:** **14/14 unit test lokal PASS** (termasuk uji dekompresi ZIP/OOXML `.xlsx`, validasi native chart XML, & proteksi formula injection). |
| **`002d461`** | 2026-12-27 15:45 | **v1.4 — Unified Batch Import Engine (6 List Modules) & Fleet Seed** | **Shared Parser & Specs:** tambah `detectCsvDelimiter()` (auto-deteksi `,`, `;` Excel Indonesia, & `\t` clipboard paste), `parseDelimitedText()` (RFC 4180 + UTF-8 BOM + quoted multiline), `normalizeImportHeaderKey()`, `parseFlexibleImportDate()` (`YYYY-MM-DD`, `DD/MM/YYYY`, `DD-MM-YYYY` + validasi kalender), `BatchImportTarget`, `BATCH_IMPORT_SPECS`, & `AuditAction.BATCH_IMPORT_EXECUTED` (parity 42/42). **Backend (`ImportsModule` `/api/imports/*`):** validasi & commit atomik `$transaction` (max 500 baris/batch) dengan O(1) preloaded lookup, strict RBAC per target, mode `UPSERT` vs `SKIP_EXISTING`, opsi `skipInvalidRows`, deteksi duplikat internal & DB (`email`, `serialNumber`, `hullNumber`, `partNumber`), 2-pass `supervisorCode` hierarchy link pada `EMPLOYEES`, auto-hitung `expiresAt` dari `validityMonths` pada `TRAINING_RECORDS`, serta sample 3 unit sarana (`LV-001`, `LV-002`, `BUS-01`) di `prisma/seed.ts`. **Frontend UI/UX:** komponen reusable `BatchImportModal.tsx` (3 langkah: Template UTF-8 BOM + Upload/Paste → Dry-Run Validation Preview + Unduh Error CSV → Frosted Confirm Pop-Up & Progress Commit) terintegrasi konsisten di `/employees`, `/fleet`, `/masters` (Equipment/Materials/Categories), & `/workforce` (Training/KIMPER). **Tests:** **16/16 unit test lokal PASS** + verifikasi 42 `AuditAction`, 142 file TS/TSX, & 290 ekspor `@minecolabs/shared`. |
| **`3e19cc4`** | 2026-12-27 17:30 | **v1.5 — PWA & Android Native APK UI/UX Optimization** | **P0 Mobile & WebAPK:** generate PNG ikon nyata (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`) + shortcut **`Fleet & P2H`** (`/fleet?shell=pwa`) di `manifest.webmanifest` & `layout.tsx`; upgrade `sw.js` ke **`minecolabs-shell-v6`** (`SKIP_WAITING` + precache PNG); simplifikasi Top Bar `MobileShell.tsx` menjadi 3 kontrol operasional utama (`NotificationBell`, `SyncStatusPill`, `UserAvatar`) sambil memindahkan `LanguageToggle` & `ThemeToggle` ke slide-up sheet **Menu**; pindahkan Offline Warning Strip (`feedback-context.tsx`) ke atas Bottom Navigation Dock (`mobile-safe-offset z-[45]`); tambah guard `@media (pointer: coarse)` `16px` anti auto-zoom iOS Safari & zero-flash pre-hydration rule untuk `[data-mc-shell='desktop']` di `globals.css`. **P1 Native APK & PWA Lifecycle:** tambah `@capacitor/app` & `@capacitor/haptics` di `apps/mobile/package.json`; perluas `capacitor-bridge.ts` (`syncNativeStatusBar`, `triggerHaptic`, `setupAndroidBackButton` dengan tutup modal/sheet → `history.back()` → double-tap exit); sinkronkan `ThemeProvider` ke native StatusBar & `<meta name="theme-color">`; tambah `PwaProvider` (`pwa-context.tsx`) + update `PwaRegister.tsx` untuk tangkap `beforeinstallprompt` (tombol 1-tap **"Instal"** + tip iOS Safari di Mobile Menu) dan banner frosted **"Versi Baru Tersedia — Muat Ulang"**. **P2 Field Ergonomics & Mobile Cards:** target sentuh `≥44px` + haptic pada P2H `PASS`/`FAIL`/`NA` & Submit (`/fleet`), Clock-In/Out + native GPS (`/workforce`), tombol transisi WO (`/tickets/[id]`), & footer `BatchImportModal`; konversi tabel padat **Defect Reports** (`/fleet`), **Equipment/Categories/Materials** (`/masters`), serta **Manpower & Materials** (`/tickets/[id]`) menjadi **Mobile Clay Card Views** (`isMobileLayout`). **Build & Tests:** retry hardening `apps/web/Dockerfile`, update Playwright `smoke.spec.ts` v6, & **17/17 unit test lokal PASS** (termasuk verifikasi dimensi PNG & integritas manifest/SW/APK). |
| **`420a99c`** | 2026-12-28 09:25 | **v1.5.1 — Notification Center Contrast, Queueing Tabs & Native Browser/PWA Push** | **High-Contrast & Wide Field of View:** perluas `NotificationBell.tsx` ke `max-w-4xl` (`max-h-[58vh]` desktop / `56dvh` mobile), naikkan kontras `.frosted-dialog` (`96%` surface opacity) di `globals.css`, tambah left severity stripe 5px (`CRITICAL`/`WARNING`/`INFO`), badge status (`UNREAD`/`READ`), serta tombol cepat **Tandai Dibaca** & **Buka Detail**. **3 Tab & Priority Queue Engine:** tambah `sortNotificationsQueue()` di `packages/shared/src/engines.ts` untuk memisahkan tab **`All`**, **`Unread`**, dan **`Read`**; antrean `All` & `Unread` menempatkan outstanding berdasarkan prioritas (`CRITICAL → WARNING → INFO`) dan waktu terbaru di atas (**pertama masuk paling bawah**), dilengkapi highlight pill **Hari, Tanggal & Waktu** (`Calendar` + `Clock` tabular mono + indikator *Hari Ini* & waktu relatif). **Koneksi Push Native Device (Desktop Browser / PWA / APK):** tombol **Aktifkan Push** kini langsung meminta izin `Notification.requestPermission()` & menghubungkan notifikasi OS bawaan Desktop Browser / PWA (`ServiceWorkerRegistration.showNotification` + fallback `new Notification`), tetap auto-upgrade ke background Web Push VAPID bila key server tersedia, auto-trigger OS popup untuk alert real-time Socket.IO, dan menyediakan tombol **Test Notif Device**. **Tests:** **18/18 unit test lokal PASS**. |
| **`9acb5d0`** | 2026-12-28 10:15 | **v1.5.2 — Desktop Monitoring Console, Per-Tab Day/Date/Priority Sort & Unified Native Pop-Up Permission** | **Shared Queue Engine (`packages/shared/src/engines.ts` & `index.ts`):** tambah `NotificationSortMode` (`'priority' \| 'date' \| 'day'`) pada `sortNotificationsQueue()` dengan dukungan custom `dayKeyFn` lokal; tab `ALL`, `UNREAD`, dan `READ` masing-masing memiliki sort independen (`Priority`, `Date`, `Day`); notifikasi pertama masuk selalu di bagian bawah, item yang ditandai dibaca di `ALL`/`UNREAD` otomatis turun ke bawah divider **"Sudah Dibaca / Read"** di tab `ALL` dan naik ke posisi `#1` paling atas di tab `READ` (default `date` = `readAt DESC`). **Backend (`notifications.service.ts`):** ubah `getInbox()` memakai `orderBy: [{ isRead: 'asc' }, { createdAt: 'desc' }]` dan naikkan batas `limit` ke `200` (fetch `120`) agar notifikasi `UNREAD` tidak pernah terpotong riwayat lama. **Desktop Monitoring UI & Color Highlights (`NotificationBell.tsx`, `Surface.tsx`):** perluas modal ke `max-w-6xl` + `h-[min(88vh,860px)]` dengan pinned header & scroll list penuh (`dialogClassName` & `bodyClassName` pada `GlassModal`), tambah **Severity Monitor Strip** (`CRITICAL`/`WARNING`/`INFO` clickable filter), kolom pencarian cepat, Day Group Headers untuk sort `Day`, serta highlight warna kontras terpisah untuk **Priority** (merah + pulse dot / amber / biru), **Day** (hijau *Hari Ini*, amber *Kemarin*, slate), **Date** (info/biru), dan **Time** (merah/amber untuk alert baru `<15m` / `CRITICAL`). **Unified Native Pop-Up Permission (Desktop Web / PWA / Capacitor APK):** tambah **Proactive Pre-Permission Pop-Up** (frosted portal `z-[85]` dengan snooze 24 jam & *"Jangan tanya lagi"*) yang mendeteksi otomatis Desktop Browser, Mobile/Desktop PWA, iOS Safari (panduan *Share → Add to Home Screen*), serta Android APK Capacitor; perluas `capacitor-bridge.ts` (`getNativePushPermissionState()`, `createChannel('minecolabs_alerts', importance: 5)`, `pushNotificationReceived`, `pushNotificationActionPerformed`, `requestIfPrompt`) dan bump `sw.js` ke `minecolabs-shell-v7` + sinkronisasi `smoke.spec.ts`. **Verification:** **18/18 unit test PASS**, Docker build `api` + `web` clean (zero TS/Next errors), dan verifikasi live endpoint `localhost:3000/fleet`, `sw.js` v7, serta `localhost:4000/api/notifications` LULUS. |
| **`a3d68d8`** | 2026-12-28 11:00 | **v1.5.3 — Field Media Multi-Photo Upload, Checklist, Auto-Hide Progress/Error Pop-Up & A4 Print Appendix** | **Dev Signed URL Fix (`docker-compose.dev.yml`, `media.controller.ts`):** set `PUBLIC_API_URL: http://localhost:4000` untuk `api` lokal + fallback cerdas `resolveApiBaseUrl()` yang mengabaikan placeholder `*.example.com` saat diakses dari `localhost`/`127.0.0.1` sehingga thumbnail & foto cetak tampil 100% di lokal maupun produksi Cloudflare Tunnel. **Real-Time XHR Upload Engine (`apps/web/src/lib/api.ts`):** tambah `apiUploadWithProgress()` berbasis `XMLHttpRequest` (`xhr.upload.onprogress` `0% → 100%`, timeout & network error detection, single-flight 401 refresh retry). **Multi-Photo Staging, Checklist & Auto-Hide Pop-Up (`TicketMediaSection.tsx`):** aktifkan `multiple` picker + area *drag-and-drop* + append kamera lapangan, **Staging Checklist** (centang/lepas per file, *Pilih Semua*, *Bulk Stage Selector*, validasi ukuran/format instan, & caption per file), **Gallery Checklist** (hapus massal & tombol **Cetak X Terpilih** via `?mediaIds=...`), GPS non-blocking 2 detik via `getCurrentPositionNativeAware`, serta **Floating Progress & Error Pop-Up** (frosted portal `z-[92]` dengan progress bar total & per file, countdown **auto-hide 3,6 detik** saat sukses, dan tetap terbuka + tombol **Coba Lagi Gagal** bila ada error). **Structured A4 Print Appendix (`packages/shared/src/engines.ts`, `/tickets/[id]/print/page.tsx`, `globals.css`):** tambah `groupMediaAttachmentsForPrint()` yang mengelompokkan semua foto tanpa batas 6 item (`BEFORE → PROGRESS → AFTER` kronologis) & memisahkan PDF ke tabel dokumen terstruktur; pisahkan Section 6 menjadi **Dedicated Photo & Document Evidence Appendix** dengan smart A4 page-break preview divider, kontrol toolbar (*Lampiran*, *2-Kolom Besar / 3-Kolom Ringkas*, *Checklist Filter*), `loading="eager"` resolusi penuh `att.url` + re-measure `onLoad`, dan CSS `.wo-print-photo-card` (`break-inside: avoid`) + `.wo-print-stage-heading` (`break-after: avoid`) agar foto tidak terpotong di kertas A4. **Verification:** **19/19 unit test PASS**, Docker build `api` + `web` clean, dan E2E live test upload PNG/PDF + signed download HTTP 200 + penolakan spoofed file HTTP 400 + `/tickets/[id]/print` HTTP 200 LULUS. |
| **`f3e0261`** | 2026-12-28 11:13 | **v1.5.3.1 — Desktop IP Geolocation Accuracy Tolerance & Bulk Stage Select Fix** | Naikkan `@Max(5_000_000)` pada `UploadMediaDto.gpsAccuracyM` (`media.dto.ts`) + sanitasi & clamp koordinat di `getCurrentPositionNativeAware()` (`capacitor-bridge.ts`) agar geolocation berbasis IP/Wi-Fi pada desktop (`accuracy > 100 km`) tetap berhasil terunggah tanpa HTTP 400; perbaiki tinggi dropdown `Tahap Massal` & format akurasi `km` pada lightbox di `TicketMediaSection.tsx`. |
| **`e2183ef`** | 2026-12-28 11:25 | **v1.5.4 — Media Delete RBAC (Foreman+) & Explicit Select All / Deselect All Checklist** | **Shared & Backend RBAC (`packages/shared/src/engines.ts`, `media.service.ts`, `media.controller.ts`, `media.dto.ts`):** tambah `MEDIA_DELETE_ALLOWED_ROLES` & `canRoleDeleteMedia()` (`FOREMAN`, `SUPERVISOR`, `ADMIN`, `SUPER_ADMIN`); kunci `DELETE /api/media/:id` dan endpoint baru **`POST /api/media/bulk-delete`** (`BulkDeleteMediaDto`, audit trail per file + realtime `TICKET_UPDATED`) hanya untuk **Foreman ke atas** (Technician & Leader Technician tetap dapat unggah foto lapangan & cetak selektif, namun ditolak `403 Forbidden` saat mencoba hapus). **Frontend Checklist & RBAC UI (`/tickets/[id]/page.tsx`, `TicketMediaSection.tsx`):** teruskan prop `canDelete` berbasis `canRoleDeleteMedia(user.role)`, sembunyikan aksi hapus tunggal & massal untuk role di bawah Foreman (dengan badge info *Hapus file khusus Foreman ke atas*), serta tampilkan tombol eksplisit **`Tandai Semua`** (`Select All`) & **`Deselect All`** lengkap dengan counter terpilih pada Checklist Galeri (hapus massal / cetak selektif) maupun Antrean Unggah. **Verification:** **20/20 unit test PASS**, Docker build `api` + `web` clean, dan live RBAC E2E test (`Technician` upload `201` / delete `403` / bulk-delete `403`; `Leader Technician` delete `403` / bulk-delete `403`; `Foreman` bulk-delete `201`) LULUS. |
| **`93619e3`** | 2026-12-28 11:36 | **v1.5.4.1 — Profile Avatar Cropper Original Aspect Ratio Fix** | Perbaiki race condition `onLoad` pada `data:` URL di `AvatarCropModal.tsx` dengan `Image` probe deterministik sehingga foto profil tampil 100% pada rasio asli (tanpa stretch 1:1) dan tombol Simpan langsung aktif; tambah tombol cepat **Utuh (Fit)** & **Isi Lingkaran**, wheel zoom non-passive, serta badge dimensi asli. |
| **`0509419`** | 2026-12-28 12:12 | **v2.0-A — Super Admin RBAC Control Center (38 Granular Permissions, Per-User Overrides, Dashboard POV & Lookups)** | **Schema & Shared (`schema.prisma`, `packages/shared`):** tambah enum `PermissionOverrideEffect` (`GRANT`/`REVOKE`), model `UserPermissionOverride`, kolom `Role.dashboardConfig` & `User.dashboardConfig`, `AuditAction.USER_PERMISSIONS_UPDATED` & `DASHBOARD_CONFIG_UPDATED`, 13 permission granular baru (total **38 permissions**: `dashboard:view`, `ticket:print`, `media:upload/delete`, `fleet:read/prestart/defect/manage`, `workforce:roster_view/attendance_self/training_view`, `import:execute`, `kpi:export`), serta engine `resolveEffectivePermissions()` & `resolveEffectiveDashboardConfig()`. **Backend (`rbac.service.ts`, `rbac.controller.ts`, `auth.service.ts`, `jwt.strategy.ts`, `realtime.gateway.ts`, `fleet.controller.ts`, `media.service.ts`, `tickets.service.ts`):** auto-sync 38 permission & pengetatan default POV `TECHNICIAN` (15 izin: tanpa `employee:read`/`org:read`/`master:read`/`kpi:read`/`media:delete`) & `LEADER_TECHNICIAN` (16 izin) saat startup; `getEffectiveUserAccess()` aktif serentak di Login, JWT Guard, & WebSocket; endpoint `PUT /api/rbac/roles/:code/dashboard`, `PUT /api/rbac/users/:userId/overrides`, & `GET /api/tickets/lookups` agar form WO teknisi tetap berfungsi penuh tanpa izin HR/Master. **Frontend (`/admin/rbac`, `auth-context.tsx`, `DesktopShell.tsx`, `MobileShell.tsx`, `navConfig.ts`, `page.tsx`, `/tickets/[id]/page.tsx`):** Control Center 3 tab (**Role POV, Users & Dashboard**, **Matriks Modul + Preset 1-Klik**, **Akun & Sesi**), daftar user di dalam tiap role lengkap dengan modal **Customize User** (`Inherit` / `+ Grant` / `- Revoke` + Custom Dashboard override per user), serta **Live Preview POV Banner** untuk Super Admin. **Verification:** **22/22 unit test PASS**, Docker build `api` + `web` clean, dan live E2E test (38 perms, Technician/Leader `403` di `/employees` & `200` di `/tickets/lookups` + `/fleet/overview`, per-user GRANT/REVOKE + Custom Dashboard override & reset) LULUS. |
| **`41da336`** | 2026-12-28 12:25 | **v2.0-B — Collapsible Sidebar Dropdowns, Desktop Compact Rail & Sticky Contextual Module Action Bar (Desktop/PWA/APK)** | **Nav Config & Pure Helper (`navConfig.ts`):** tambah `NavGroupId` (`operations`/`workforce`/`governance`), `icon`, `defaultOpen`, kontrak `ShellActionItem`, serta pure helper `resolveOpenNavGroups()` (auto-expand grup rute aktif + simpan preferensi buka/tutup per grup); update izin navigasi Fleet (`FLEET_READ`) & Workforce (`WORKFORCE_READ \|\| WORKFORCE_ROSTER_VIEW`). **Desktop Shell (`DesktopShell.tsx`):** grup dropdown *collapsible* di side menu bar (`localStorage` `mc_nav_groups_open`), tombol **Compact Icon Rail** (`PanelLeftClose`/`PanelLeftOpen`, `mc_sidebar_collapsed`), serta **Sticky Top Bar** (`sticky top-0 z-30`) 2 baris: Baris 1 global bar (termasuk pintasan `+ Buat WO` `/?newWo=1` untuk role berizin `ticket:create`) + Baris 2 **Sticky Contextual Module Action Bar** (`aria-label="Module quick actions"`). **Mobile PWA & Capacitor APK (`MobileShell.tsx`):** grup dropdown *collapsible* identik di slide-up sheet **Menu** (`min-h-[44px]` + haptics), **Dynamic Bottom Navigation Dock** (`grid-cols-2..5` menyesuaikan tab berizin RBAC tanpa ruang kosong), serta **Floating Contextual Module Action Rail** (`mobile-safe-offset z-[38]`, hingga 2 tombol aksi utama + menu overflow `•••`). **Module Action Wiring:** pasang `<AppShell actions={...}>` pada 5 modul inti: `/` (`+ Buat Work Order` auto-open via `?newWo=1`, `Fleet & P2H`, `Muat Ulang`), `/tickets/[id]` (`Print WO (A4)` berizin `TICKET_PRINT`, `Foto & Dokumen` scroll `#sec-6-media`, `Refresh`, `Daftar WO`), `/fleet` (`Isi P2H Sekarang`, `Lapor Defect`, `Tambah Sarana`, `Batch Import CSV` dengan RBAC `FLEET_*`), `/workforce` (`Roster`, `Attendance`, `Training & KIMPER`, `Export Roster`, `Import KIMPER CSV`), dan `/kpi` (`Export Excel (.xlsx)`, `PDF Eksekutif & Chart` berizin `KPI_EXPORT`, `Muat Ulang`). **Verification:** **23/23 unit test PASS**, Docker build `web` clean (zero TS/Next errors), dan verifikasi HTTP 200 live routes (`/`, `/fleet`, `/workforce`, `/kpi`, `/admin/rbac`) LULUS. |
| **`6e1fc6d`** / **`6b71388`** | 2026-12-28 13:15 | **v2.0-C — Customizable Main Dashboard First View (`/`), `/tickets` Split, Post-Login Landing & Workforce Attendance First View** | **Shared Helpers (`packages/shared/src/engines.ts` & `index.ts`):** tambah `isDashboardWidgetAllowed()`, `filterDashboardWidgetsForPermissions()` (menjaga urutan widget Super Admin sekaligus menyaring widget tanpa izin RBAC), serta `resolvePostLoginRoute()` (mengarahkan login sesuai `dashboardConfig.defaultLandingRoute` Role/Per-User dengan fallback aman). **Work Orders Route Split (`/tickets`):** pindahkan papan penuh *Work Order & Job Queue Control* ke `apps/web/src/app/tickets/page.tsx` (Socket.IO live sync, offline IndexedDB cache/outbox, `?newWo=1`, & Sticky Contextual Action Bar), update tautan di `navConfig.ts` (`Main Dashboard` `/` + `FMS Work Orders` `/tickets`), `DesktopShell.tsx` (`+ Buat WO` → `/tickets?newWo=1` + tombol cepat `Lihat Main Dashboard` di banner POV Preview), `MobileShell.tsx` (4 tab mobile utama `Home`/`Orders`/`Fleet`/`Roster`), `/tickets/[id]/page.tsx`, & `manifest.webmanifest`. **Modular Main Dashboard First View (`/` + `MainDashboardWidgets.tsx`):** bangun 8 widget modular responsif (`MY_TODAY_SHIFT` + 1-Tap Clock-In/Out, `MY_ASSIGNED_WO`, `OPS_WO_PULSE`, `FLEET_SAFETY_BOARD`, `TEAM_ATTENDANCE_LIVE`, `KPI_EXEC_MINI`, `EXPIRY_COMPLIANCE_WATCH`, `QUICK_ACTION_TILES`); arahkan `/login` via `resolvePostLoginRoute()`. **Workforce First View (`6b71388`):** jadikan tab **`Attendance`** sebagai default first view dan tab #1 sebelum **`Roster`** di Desktop, Mobile PWA/APK, maupun Sticky Action Bar. **Verification:** **24/24 unit test PASS**, Docker build clean, & live routes HTTP 200 LULUS. |
| **`3bcb909`** | 2026-12-28 13:38 | **v2.0-D — Sound Notifier Multi-Platform (Desktop/PWA/APK), Compact Mobile Notification Center & Workforce Console Hardening** | **Shared Sound Policy (`packages/shared/src/engines.ts` & `index.ts`):** tambah `NotificationSoundMode` (`'ALL' \| 'CRITICAL_WARNING' \| 'MUTE'`), `ALLOWED_NOTIFICATION_SOUND_MODES`, dan `shouldPlayNotificationSound()`. **Offline Web Audio Synthesizer (`apps/web/src/lib/sound-notifier.ts`):** bangun synthesizer Web Audio zero-dependency (bekerja 100% offline di pit/PWA/APK) dengan 3 profil nada prioritas (`CRITICAL` 2-pulse dual-tone alarm `880→1175→880Hz`, `WARNING` chime `659→784Hz`, `INFO` ping `587Hz`), `unlockNotificationAudio()` di dalam user gesture + auto-unlock pada interaksi pertama, serta persistensi `mc_notif_sound_mode`. **Capacitor Android APK Sound Channel (`capacitor-bridge.ts`):** tambah dukungan `sound: 'default'` pada `createChannel` dan buat channel alarm khusus `minecolabs_critical` (`importance: 5`, `sound: 'default'`, `vibration: true`) di samping `minecolabs_alerts` agar suara alarm berbunyi di foreground, background, maupun lock-screen Android. **Notification Center & Mobile UX (`NotificationBell.tsx`, `Surface.tsx`):** integrasikan checkbox izin suara ke **Pre-Permission Pop-Up** (*"Izinkan Pop-Up & Suara"*), tambah kontrol suara (`Semua`/`Kritis`/`Senyap` + `Test Suara` di Desktop; 1-tap toggle ringkas di Mobile), trigger nada otomatis saat Socket.IO `NOTIFICATION_CREATED` & Capacitor foreground push; **optimasi khusus Mobile**: naikkan sheet Notification Center ke `h-[95dvh] max-h-[95dvh]`, padatkan header kontrol menjadi 3 baris ultra-ringkas (+ search collapsible), hilangkan subtitle panjang & tombol **`Test Pop-Up`** di mobile sehingga area scroll daftar notifikasi meningkat ~3× lebih lega. **Workforce Console Fix (`workforce/page.tsx`):** guard pemanggilan `/employees` dengan `PERMISSIONS.EMPLOYEE_READ` (nol 403 di console Technician) & perbaiki tautan `Export Roster` ke `/workforce/print`. **Verification:** **25/25 unit test PASS**, Docker build `web` clean, dan verifikasi HTTP 200 seluruh live routes (`/`, `/tickets`, `/fleet`, `/workforce`, `/workforce/print`, `/kpi`, `/profile`, `/admin/rbac`) LULUS. |
| **`c650948`** | 2026-12-28 16:08 | **v2.1 (A–C) — Real-Time Site Network Monitoring Module, Interactive Leaflet Map, Map-to-Ticket, Dashboard Widget #9 & 3-Mode Collector Bridge** | **Schema, Shared & RBAC 40 Permissions (`schema.prisma`, `packages/shared`, `rbac.service.ts`):** tambah model `MonitoringSite`, `NetworkAsset`, `NetworkLink`, relasi `Ticket.networkAssetId`, `AuditAction.NETWORK_ASSET_UPDATED`, `NotificationCategory.NETWORK_MONITORING`, `SOCKET_EVENTS.NETWORK_UPDATE` & `SITE_HEARTBEAT`, engine `evaluateNetworkNodeHealth()` & `isCollectorHeartbeatStale()`, permission `monitoring:read` (aktif default seluruh role operasional) & `monitoring:manage` (default Foreman+), serta backfill non-destruktif saat startup. **Backend NestJS (`apps/api/src/monitoring/`, `realtime.gateway.ts`, `tickets.service.ts`):** `POST /api/monitoring/ingest` (`x-agent-token` `timingSafeEqual`, `@SkipThrottle()`, preservasi koordinat pin manual, deteksi transisi `UP→DOWN` → CRITICAL Alert + Sound Notifier ber-dedupe 15m), `GET /api/monitoring/topology`, `PATCH /api/monitoring/assets/:id`, **Heartbeat Watchdog 120 detik** (`site:heartbeat` + CRITICAL Alert Collector Disconnected), serta isolasi Socket.IO room `network-map` di namespace `/realtime`. **Frontend Custom Site Map (`NetworkMapClient.tsx`, `NetworkMap.tsx`, `/monitoring`, `MainDashboardWidgets.tsx`, `/tickets`, `/admin/rbac`):** peta interaktif `leaflet` (`ssr: false`) bergaya Dark Glassmorphism dengan Floating Layer Switcher 3 mode (**Topology Dark** default, **Satellite Esri**, **Terrain OpenTopoMap**), marker pulsing `DOWN` + link `dashArray`, popup metrik (**Ping**, **Jitter**, **Clients** + daftar client expand), tombol **Pin Peta** (`monitoring:manage`), tombol **Buat Tiket Gangguan** (*Map-to-Ticket* pre-fill `/tickets?newWo=1&...`), slide-up Node Sheet mobile, serta **Main Dashboard Widget #9 (`NETWORK_HEALTH_PULSE`)**. **On-Premise Bridge 3-Mode (`scripts/librenms-bridge/`):** `bridge.mjs` zero-dependency (Node 20+ native `fetch`, Fast 15s / Full 180s) mendukung `--mode=librenms`, `--mode=local-probe` (scan nyata gateway/ARP/uplink langsung dari laptop rumahan), & `--mode=simulate`, lengkap dengan `.env.example`, `docker-compose.collector.yml`, & `README.md`. **Verification:** **26/26 unit test PASS**, Docker build `api` + `web` clean, dan live E2E test (`401` invalid token, 40 RBAC permissions, `simulate` 6 node + 6 link + `DOWN` trigger CRITICAL alert, `local-probe` dari laptop lokal, `PATCH /assets/:id`, & HTTP 200 `/monitoring`) LULUS. |
| **`3854466`** / **`6cf28e3`** | 2026-12-29 12:36 | **v2.1.1 — Watermark-Free Dark Topology Map, Per-Site Device ID Isolation, Full LibreNMS Stack & Z-Index Fix** | **Watermark-Free Topology Tile (`NetworkMapClient.tsx`, `globals.css`):** ganti tile CartoDB Dark (yang memunculkan watermark `API KEY REQUIRED`) ke **OpenStreetMap dengan filter Dark Radar CSS (`.mc-topo-dark-map .leaflet-tile-pane`)** — 100% gratis tanpa API key & tanpa watermark sambil menjaga marker cyan/amber/red tetap menyala; tambah `isolate z-0` pada kontainer peta agar pane Leaflet (`z-200..1000`) tidak pernah menutupi Notification Center (`z-60`) maupun `GlassModal`. **Multi-Site Isolation (`schema.prisma`, `monitoring.service.ts`):** ubah `NetworkAsset.librenmsDeviceId` dari `@unique` global menjadi `@@unique([siteId, librenmsDeviceId])` dan sinkronisasi otomatis `displayName` saat hostname perangkat berubah agar multi-collector (mis. Linux Mint vs Pop!\_OS / beberapa site tambang) tidak pernah saling menimpa node. **Full LibreNMS Docker Stack (`scripts/librenms-bridge/docker-compose.librenms-full.yml`, `bridge.mjs`, `README.md`):** sediakan stack siap pakai 5 container (**MariaDB 10.11 + Redis 7 + LibreNMS + LibreNMS Dispatcher + MineColabs Bridge**), tambahkan tarikan ARP `/api/v0/resources/ip/arp/all` di mode `librenms`, filter IP bridge Docker `172.16–31.x.x` di `local-probe`, serta selaraskan flag `ping` (`-c 2 -W 1`) agar 100% kompatibel di Linux Mint host maupun Alpine BusyBox Docker. |
| **v2.2** | 2026-12-29 14:10 | **v2.2 — Auto-Prune Orphaned Nodes, LAN/WLAN/MESH Topology & Manual Link Manager, Client LAN/WLAN Breakdown & Local Collector Guide** | **Schema & Shared (`schema.prisma`, `packages/shared/src/engines.ts` & `index.ts`):** tambah `NetworkLink.linkType` (`LAN` \| `WLAN` \| `MESH`), `signalDbm`, & `isManual`; tambah tipe perangkat `MESH` pada `NetworkDeviceType`; perluas `NetworkClientInfoDto` dengan `connectionType` (`LAN` \| `WLAN`), `port`, `ssid`, & `signalDbm`; tambah pure helper `inferNetworkLinkType()`. **Backend (`monitoring.dto.ts`, `monitoring.service.ts`, `monitoring.controller.ts`):** **Auto-Prune** otomatis menghapus node usang yang sudah dihapus di LibreNMS pada setiap `syncType: "full"` (menghilangkan node merah duplikat bekas remove/add), **Manual Link Preservation** (link buatan admin dengan `isManual: true` dipertahankan saat `full sync` sambil tetap mensinkronkan status `UP`/`WARNING`/`DOWN` dari node ujung), serta 3 endpoint baru berizin `monitoring:manage`: `POST /api/monitoring/links`, `DELETE /api/monitoring/links/:id`, & `DELETE /api/monitoring/assets/:id`. **Frontend Map & Link Manager (`NetworkMapClient.tsx`, `/monitoring/page.tsx`):** pembedaan gaya garis link real-time (**LAN** = solid Cyan `#22d3ee`, **WLAN** = dashed Sky `#38bdf8`, **MESH** = dot-dash Violet `#a855f7`, berubah Amber/Red saat `WARNING`/`DOWN`), toggle filter `LAN`/`WLAN`/`MESH` di legend peta, glyph `MS` untuk node `MESH`, tab client **`All | LAN | WLAN`** (dengan port/SSID/dBm) + form **Edit Node** inline + tombol **Hapus Node** di popup peta, serta modal **`Kelola Link`** (`GlassModal`) di Sticky Action Bar. **Bridge (`scripts/librenms-bridge/bridge.mjs`):** tarik sensor wireless `/api/v0/devices/:id/wireless` di mode `librenms`, tandai client `LAN` (FDB/ARP) vs `WLAN` (wireless), inferensi `linkType` pada LLDP, dan lengkapi mode `local-probe` & `simulate` dengan `LAN`/`WLAN`/`MESH`. **Dokumentasi & Verifikasi:** tambah panduan teknis lengkap [`docs/LOCAL_SITE_COLLECTOR_TECHNICAL_GUIDE.md`](./LOCAL_SITE_COLLECTOR_TECHNICAL_GUIDE.md), **27/27 unit test PASS**, rebuild produksi `api` + `web`, & verifikasi live HTTPS LULUS. |

## 2.2 Log Detail File Perubahan P0 (`14adc24`)

| Area | File Terdampak | Ringkasan Perbaikan |
| :--- | :--- | :--- |
| **Infra & Backup** | `infra/backup/backup.sh`, `infra/backup/Dockerfile`, `docker-compose.yml`, `.env.example` | `umask 077`, temp dump + `gzip -t`, stdout log, `CORS_ORIGIN` & `CLOUDFLARE_TUNNEL_TOKEN` `:?required`, `TUNNEL_TOKEN` env, pin `cloudflared:2025.1.0`, `SITE_TIMEZONE`, `TRUST_PROXY`. |
| **Auth, CORS & WS** | `main.ts`, `realtime.gateway.ts`, `audit.service.ts`, `auth.controller.ts`, `auth.service.ts` | Fail-fast CORS produksi, `trust proxy`, WS cek `isActive` + room `tickets`/`audit` per permission + hapus `ipAddress` + CORS dinamis, `@Throttle` login/refresh, dummy bcrypt anti-enumeration, rotasi refresh token dalam `$transaction` + reuse detection + `exp` claim. |
| **Users & Employees** | `users.service.ts`, `employees.service.ts` | Enforcing `ROLE_RANK`, blokir ubah role/nonaktifkan diri sendiri, revoke `RefreshToken` + `disconnectUser` saat role/status berubah, validasi `userId`, blokir bypass `employmentStatus` di `update()`. |
| **Workforce** | `timezone.util.ts`, `workforce.service.ts` | Tutup IDOR `clockIn`/`clockOut`/`createLeave`, standarisasi `Asia/Makassar`, cegah duplicate `clockIn`, perbaiki `clockOut` shift malam (window 24 jam), `decideLeave` atomik dalam `$transaction`. |
| **Payroll & Shared** | `payroll.dto.ts`, `payroll.service.ts`, `packages/shared/src/index.ts` | `@Min(0)`/`@Max(...)` + anti `NaN`/`Infinity`, strip field employer-controlled pada self-update, `$transaction` + conditional update + re-validasi `proposedData` di HR approval, timezone cutoff 16–15 & on-call. |
| **Tickets & Web** | `tickets.service.ts`, `login/page.tsx`, `employees/page.tsx` | `transition()` atomik + `{ increment }`, cegah double-mutation di `update()`, sync status equipment lama, blokir mutasi tiket `CLOSED`/`CANCELLED`, tolak `endedAt <= startedAt`, sembunyikan kredensial default di produksi. |

---

# Bagian 3 — Matriks Penutupan Audit & Spesifikasi 11 Segmen Fungsional

## 3.1 Status Penutupan Temuan Audit End-to-End

| Kategori Audit | Status Penutupan | Detail Status |
| :--- | :---: | :--- |
| **P0 — Critical (3/3)** | ✅ **100% Tuntas** | IDOR workforce, payroll negative/rate manipulation, dan backup silent-failure sudah ditutup (`14adc24`). |
| **P0 — High Keamanan & Race (10/16)** | ✅ **Tuntas** | WS room isolation, CORS fail-fast, refresh token transaction/reuse detection, privilege escalation, timezone `Asia/Makassar`, shift malam `clockOut`, `$transaction` approval/leave/ticket, dan terminal lock (`14adc24`). |
| **Fase A — Frontend Resilience & UX (3/16 High + Medium)** | ✅ **Tuntas** | Single-flight refresh, dynamic WS token, `GlassModal` Portal & Confirm Queue, `escapeCsvCell`, `sw.js` v3, security headers, active nav overlap, badge `"Disabled"`, login password toggle, self-profile + circle avatar (`c7cc358`). |
| **Fase B — Stability & Business Accuracy (3/16 High + Medium)** | ✅ **Tuntas (`57bfbbc`)** | Payroll N+1 (`getHrSummary` & `listHrChangeRequests`), `RosterPeriod.isClosed` lock + 120d horizon, KPI formulas (`departmentId`, `expectedScheduled`, merged downtime, zero-denominator weighting), `verifiedOvertimeHrs`, THR `tenureMonths`, print footer `paidWorkHours`, dan unit test lokal. |
| **Fase C — Data Integrity, Snapshot & Ops Scale** | ✅ **Tuntas (`32a56f0`)** | Immutable `PayrollRun`/`PayrollRunItem` Snapshot + UI Freeze/Unfreeze, `Decimal(14,2)` IDR, `onDelete: Restrict` historis, `@unique` `Equipment.serialNumber`, index FK lengkap, anti self-approval tiket, collision-safe `Ticket.code`, validasi query & pagination `/tickets`, guard `Position.defaultRoleCode`, proteksi soft-deactivate master, `Health` 503, TTL cache `/public/overview`, manajemen & revoke sesi `/admin/rbac`, null-safety print WO, dan `PRISMA_USE_MIGRATIONS` safe entrypoint. *(Catatan: auth tetap Bearer + single-flight refresh agar kompatibel 100% dengan cross-subdomain & Capacitor Android APK di Fase F).* |
| **Fase D — Field Media Pipeline & Offline-First Engine** | ✅ **Tuntas (`f6c2f85`)** | **D1:** `MediaAttachment` + validasi *magic bytes* (JPG/PNG/WebP/HEIC/HEIF/PDF), konversi `HEIC/HEIF → WebP` + thumbnail 480px, `StorageService` (Local Volume HMAC signed URL & S3-compatible SigV4 untuk R2/MinIO/S3), metadata GPS + Lightbox UI di `/tickets/[id]` & lampiran print. **D2:** IndexedDB Read Cache (`GET /api/sync/bootstrap`) + Offline Outbox Queue (`Blob`-capable) + `IdempotencyInterceptor` (`X-Client-Mutation-Id`) + optimistic locking `Ticket.version`/`updatedAt` (`409 SYNC_CONFLICT` + UI Conflict Resolution), offline pit Clock-In/Out (`clientTimestamp`), `sw.js` v4, & **11/11 unit test PASS**. |
| **Fase E — Fleet / P2H Safety Interlock & Multi-Channel Push** | ✅ **Tuntas (`f871e69`)** | **Fleet/P2H:** `Vehicle` + STNK/KIR/Asuransi/Commissioning H-60/H-30/H-7, `PrestartTemplate`/`PrestartItem` (`P2H-LV-MINING`), `PrestartInspection` (SIMPER check + Safety Interlock `GROUNDED_DO_NOT_OPERATE` + offline `PRESTART_SUBMIT`), `VehicleDefectReport` Auto-WO & Auto-Restore `READY`, `/fleet` & `/fleet/prestart/[id]/print`. **Notifications:** `PushSubscription` + `UserNotification` + `NotificationsService` (WS + Web Push VAPID + FCM Android + SLA/Expiry Scanner), `NotificationBell` Drawer, `sw.js` v5, & **13/13 unit test PASS**. |
| **Fase F — Executive BI Export, Android APK & CI/CD** | ✅ **Tuntas (`967b193`)** | Multi-sheet OOXML Excel `.xlsx` ber-chart native (`GET /api/kpi/export/xlsx`), Executive BI Export Studio `/kpi/print` (SVG Charts + HD PNG 2x/3x + PDF A4 Landscape), Capacitor 6 Android APK workspace (`apps/mobile`) + `capacitor-bridge.ts` FCM auto-register, GitHub Actions CI/CD Quality Gate + Playwright E2E Smoke Suite, & **14/14 unit test PASS**. |
| **v1.4 — Unified Batch Import Engine & Fleet Seed** | ✅ **Tuntas (`002d461`)** | Impor massal CSV/Excel Paste (`UPSERT` / `SKIP_EXISTING`, Dry-Run Preview, Error CSV, 2-pass atomic `$transaction`) untuk 6 modul (`EMPLOYEES`, `VEHICLES`, `EQUIPMENT`, `MATERIALS`, `CATEGORIES`, `TRAINING_RECORDS`) via `ImportsModule` + `BatchImportModal`, sample Fleet seed, & **16/16 unit test PASS**. |
| **v1.5 — PWA & Android Native APK UI/UX Optimization** | ✅ **Tuntas (v1.5)** | Seluruh 10 item optimasi P0/P1/P2 tuntas: PNG icons (`192`/`512`/`maskable`/`apple-touch-icon`), `sw.js` v6 + Update Banner, 1-tap PWA Install + iOS guide, Mobile Top Bar 3 ikon, Offline Strip di atas bottom dock, guard 16px anti-zoom iOS, zero-flash mobile boot, Android Hardware Back Button + StatusBar sync + Haptics (`@capacitor/app`, `@capacitor/haptics`), target sentuh `≥44px` + Mobile Clay Card Views (`/fleet`, `/masters`, `/tickets/[id]`), & **17/17 unit test PASS**. |

## 3.2 Spesifikasi Lengkap 11 Segmen Fungsional (Sub-Segmen & Status)

### Segmen 1 — Manajemen Lampiran Media & Dokumen Lapangan *(✅ Aktif 100% — Fase D1 & v1.5.4)*
- **1.1 Validasi File, Multi-Upload & RBAC Hapus:** Foto (`JPG`, `PNG`, `WebP`, `HEIC/HEIF`) & `PDF` dengan validasi *magic bytes* (`detectMediaMagicBytes`), batas ukuran (`MEDIA_MAX_BYTES`, default 15 MB), sanitasi nama file (`sanitizeMediaFilename`), multi-file picker + *drag-and-drop*, **Staging Checklist** & **Gallery Checklist** (tombol eksplisit **Tandai Semua** / **Deselect All**, cetak selektif, & hapus massal via `POST /api/media/bulk-delete` **khusus Foreman ke atas** via `canRoleDeleteMedia`), serta **Floating Upload Progress & Error Pop-Up** berbasis `apiUploadWithProgress()` (`0–100%`, auto-hide 3,6 detik saat sukses, 1-klik Retry saat gagal).
- **1.2 Pipeline Konversi & Print Appendix A4:** Konversi server-side `HEIC/HEIF → JPEG/WebP` (`heic-convert` + `sharp`) + optimasi max 2048px + thumbnail ringan 480px WebP; cetak A4 terstruktur di `/tickets/[id]/print` via `groupMediaAttachmentsForPrint()` (`BEFORE → PROGRESS → AFTER` + tabel dokumen PDF, tanpa limit 6 foto, `break-inside: avoid` per kartu, resolusi penuh `att.url`, pilihan 2/3 kolom).
- **1.3 Metadata Lapangan:** Label `BEFORE`, `PROGRESS`, `AFTER`, `DOCUMENT`, uploader, timestamp `capturedAt`, GPS geotag non-blocking (`gpsLat`, `gpsLng`, `gpsAccuracyM`), serta `sha256` & `clientMutationId`.
- **1.4 Storage Abstraction:** `StorageService` mendukung Local Docker Volume (`media_uploads:/app/uploads` + HMAC-SHA256 signed URL `GET /api/media/download/:id`, auto-resolve lokal vs produksi) dan S3-compatible (Cloudflare R2 / MinIO / AWS S3 via pure Node SigV4 presigned URLs berbatas waktu).

### Segmen 2 — Offline-First (IndexedDB) & Auto-Sync Engine *(✅ Aktif 100% — Fase D2)*
- **2.1 Local Read Cache:** IndexedDB `minecolabs-offline-v1` (terisolasi per `userId`) menyimpan snapshot `GET /api/sync/bootstrap` (Sites, Departments, Equipment, Categories, Materials, Work Orders aktif, Roster & Attendance pribadi) + `sw.js` v4 (*stale-while-revalidate* aset statis).
- **2.2 Offline Outbox Queue:** Antrean mutasi di IndexedDB (buat WO, transisi status, work done, komentar, Clock-In/Out dengan `clientTimestamp` + GPS, serta `Blob` lampiran foto/PDF) dengan UUID `clientMutationId` & global `IdempotencyInterceptor` (`ClientMutationLog`) di backend.
- **2.3 Auto-Sync & Conflict Resolution:** Sinkronisasi otomatis saat event `online`, `visibilitychange`, atau timer berkala dengan *exponential backoff* (`computeSyncBackoffMs`), *optimistic locking* (`Ticket.version` / `updatedAt` → `409 SYNC_CONFLICT`), serta `SyncStatusPill` + Queue Drawer untuk aksi *Retry*, *Timpa dengan Data Saya*, atau *Gunakan Versi Server*.

### Segmen 3 — Ticketing, Job Queue, Outstanding, Hold States & Print WO *(✅ Aktif 100%)*
- **3.1–3.6:** State machine 9 status terkunci di `$transaction`, Outstanding Board, `TicketMaterial`/`TicketManpower`/`TicketWorkDone`, Approve & Reject/Rework (anti self-approval + collision-safe `Ticket.code` + validasi query/pagination), `TicketStatusHistory` pemisah Active Repair vs Hold Time, serta Print Form Work Order A4 (`/tickets/[id]/print`) null-safe.

### Segmen 4 — Master Data sebagai Entitas Unik *(✅ Aktif 100%)*
- **4.1–4.2:** `Site`, `Department`, `Section`, `Position`, `Equipment` (`serialNumber @unique`), `TicketCategory`, `MaterialCatalog` dengan soft-archive `isActive` yang dilindungi cek referensi WO aktif, dilengkapi **Batch Import CSV/Excel Paste** (`EQUIPMENT`, `MATERIALS`, `CATEGORIES`) dengan Dry-Run Preview & Error CSV.

### Segmen 5 — Admin Panel & RBAC Granular *(✅ Aktif 100% — v2.0-A)*
- **5.1–5.3:** 6+1 Role (`SUPER_ADMIN` s/d `GUEST`), **38 `PERMISSIONS` granular lintas 13 modul**, `UserPermissionOverride` (`GRANT`/`REVOKE` per akun), `Role.dashboardConfig` & `User.dashboardConfig` (Landing Page + Widget Main Dashboard per Role & per User), `/admin/rbac` 3-tab Control Center (Role POV + Users Inside Role + Module Matrix + Preset + Live Preview POV), `ROLE_RANK` guard, guard `Position.defaultRoleCode = SUPER_ADMIN`, revoke token/WS otomatis, serta manajemen & **Revoke Sessions** per akun.

### Segmen 6 — Notifikasi Multi-Platform & Sound Notifier *(✅ Aktif 100% — Fase E, v1.5.2 & v2.0-D)*
- **6.1–6.2:** `NotificationsModule` dengan kotak masuk `UserNotification` persisten (`orderBy: [{ isRead: 'asc' }, { createdAt: 'desc' }]`, `limit` s/d `200`) + In-App Socket.IO (`notification:created` pada room `user:<ID>`) + Web Push API (VAPID via `sw.js` v7 `push`/`notificationclick`) + FCM Android push adapter (Capacitor `checkPermissions`, channel `minecolabs_alerts` & `minecolabs_critical` dengan `importance: 5`, `sound: 'default'`, `vibration: true`, `pushNotificationReceived`, & `pushNotificationActionPerformed`); Notification Monitoring Center luas di Desktop (`max-w-6xl`, 3 tab `ALL`/`UNREAD`/`READ`, sort independen `Priority`/`Date`/`Day`, highlight warna Priority/Day/Date/Time) serta sheet mobile tinggi (`95dvh`) ringkas tanpa tombol `Test Pop-Up` agar area scroll luas; **Sound Notifier Multi-Platform** (`sound-notifier.ts` Web Audio synthesizer offline-ready dengan 3 profil nada `CRITICAL`/`WARNING`/`INFO`, mode `ALL`/`CRITICAL_WARNING`/`MUTE`, & izin audio terpadu di Pre-Permission Pop-Up); trigger real-time WO `CRITICAL`/Assign/Approval/Rework & Unit Grounded, serta scanner SLA & expiry sertifikat/dokumen sarana H-60/H-30/H-7 (`dedupeKey` harian anti-spam).

### Segmen 7 — KPI Performa & Export Ber-Chart *(✅ Aktif 100% — Fase F)*
- **7.1–7.3:** MTTR (Active vs Hold), MTBF, Operational Availability (merged overlapping downtime), Tech Productivity Scorecard (non-inflated weighted composite), Attendance Ratio, Redo/FTFR, Wrench Time, Training Compliance, CSV export aman (`escapeCsvCell`), **Multi-Sheet Excel (`.xlsx`) ber-chart native** (`GET /api/kpi/export/xlsx`), serta **Executive PDF / HD PNG Studio ber-SVG Chart** (`/kpi/print`).

### Segmen 8 — Aplikasi Android Native APK (Capacitor) *(✅ Aktif 100% — Fase F)*
- **8.1–8.2:** Workspace `apps/mobile` (Capacitor 6) membungkus `Mobile*View` split rendering dengan `@capacitor/camera`, `@capacitor/geolocation`, `@capacitor/network`, `@capacitor/filesystem`, `@capacitor/push-notifications`, `@capacitor/splash-screen`, dan `@capacitor/status-bar`, terhubung otomatis via `capacitor-bridge.ts` untuk registrasi token FCM Android & GPS native.

### Segmen 9 — Employment, Mining Roster, Attendance, On-Call & Training/KIMPER *(✅ Aktif 100%)*
- **9.1–9.5:** `Employee` + Org Chart + **Batch Import CSV Karyawan (2-pass supervisor link)**, `ShiftTemplate` custom jam (Foreman+), `WorkCyclePattern` (5:2, 6:1, 90D weekly rotation, Non-Staff Office `NS-OFF`, Staff Office), `RosterPositionGroup` (`SPV`/`FM` 1–60d, `NST` 1–90d, reset setelah `RR`), Fixed Weekly Off, Pre-RR H-7 Alert, Fatigue Guard (`NS→DS`), `RosterPeriod.isClosed` lock + 120d horizon, `AttendanceLog` (`Asia/Makassar`, shift malam 24h, Foreman/SPV verification), `OnCallSchedule`/`OnCallCallout`, `TrainingMatrix` + 2-way `HSE-KIMPER` + **Batch Import CSV Sertifikat**, Coverage Matrix, dan Roster Export Studio (`HD PNG` & `PDF A4 Landscape`).

### Segmen 10 — Modul Sarana / Fleet, Prestart (P2H) & Defect Report *(✅ Aktif 100% — Fase E)*
- **10.1–10.5:** `Vehicle` (`hullNumber` unik, STNK/KIR/Asuransi/Commissioning dengan indikator H-60/H-30/H-7/EXPIRED), `PrestartTemplate` & `PrestartItem` (`CRITICAL_NO_GO`/`MAJOR`/`MINOR`, auto-seed `P2H-LV-MINING`), `PrestartInspection` (cek SIMPER/KIMPER + **Safety Interlock** → `GROUNDED_DO_NOT_OPERATE`, dukungan offline Outbox & foto bukti `entityType=PRESTART`), `VehicleDefectReport` auto-create Work Order + **auto-restore** `READY` saat WO selesai (`APPROVED`/`CLOSED`), halaman `/fleet`, serta Print Form P2H A4 (`/fleet/prestart/[id]/print`).

### Segmen 11 — Private Payroll & Compensation (Cutoff 16–15) *(✅ Aktif 100%)*
- **11.1 Privasi & Akses Ketat:** `PAYROLL_SELF` (setiap karyawan hanya melihat slip & profil dirinya sendiri + What-If Simulator); `PAYROLL_ADMIN` (khusus Admin HR & Super Admin untuk rekap tim, verifikasi, freeze snapshot, & review pengajuan).
- **11.2 Engine Perhitungan Tambang Indonesia (`packages/shared/src/engines.ts`):**
  - Lembur PP 35/2021 (`DAY` 8h reg, `NIGHT` 7h reg, `DAY_OVERTIME` 8/1/rest, `NIGHT_OVERTIME` 7/1/rest, `NS-OFF`/Office 8h = 0 OT, tarif/jam = dasar OT / 173).
  - Tunjangan: Akomodasi Tetap (0 jika Camp Provided), Akomodasi Harian (`+10.000/hari`), Bonus Zero-Alpa (`+5.000/hari efektif`), Tunjangan Lapangan (`+35.000/hari`), Bonus Zero-A/S/I (`+5.000/hari efektif`), Tunjangan Malam (`+30.000/NS`), THR full / pro-rata (deterministik terhadap `roster.to`), serta Custom Allowances/Deductions.
  - Normatif: JKK (1.74%) + JKM (0.30%) = 2.04% pass-through, BPJS Kesehatan (4% perusahaan + 1% karyawan, cap Rp 12 jt), JHT (2%), JP (1%, cap Rp 10.547.400), PPh 21 TER A/B/C (PP 58/2023), pembulatan ke bawah Rp 100 (`totalGross - totalDeductions === netSalary`), disimpan dalam `Decimal(14,2)`.
- **11.3 Live Sync Operasional:** Terhubung langsung ke Roster, Clock-In/Out aktual, Verifikasi Foreman/SPV (`verifiedWorkHours` & `verifiedOvertimeHrs`), dan On-Call Callouts dalam 3 mode (`hybrid`, `forecast`, `actual_verified`).
- **11.4 Change Request Diff Workflow:** Karyawan dapat mengajukan perubahan → HR meninjau diff sebelum/sesudah → Approve (atomik `$transaction` + re-validasi DTO + lock verifikasi HR) atau Reject.
- **11.5 Immutable Snapshot, Scalability & Export:** `O(1)` batched `getHrSummary`, **Immutable Frozen Payroll Snapshot** (`PayrollRun`/`PayrollRunItem` — otomatis mengunci periode & membekukan arsip slip), Payslip & HR Export Studio (`HD PNG 2x/3x` & `PDF A4`), serta CSV export aman (`escapeCsvCell`).

---

# Bagian 4 — Status Penyelesaian Roadmap, Rollout & Forecast v2.0

```mermaid
flowchart LR
    D["Fase D–F + v1.4 (Selesai)\nMedia · Offline · Fleet/P2H · BI Export · APK · Import"]
    --> G["v1.5–v1.5.4 (Selesai)\nPWA/APK Polish · Notification Center · Multi-Upload & Media RBAC"]
    --> H["v2.0 (Selesai 100%)\nRBAC POV Control · Collapsible Nav · Sticky Bar · Custom Main Dashboard · Sound Notifier"]
```

Seluruh **11 Segmen Fungsional**, **Fase A–F**, **Batch Import (v1.4)**, **PWA/APK Optimization (v1.5)**, **Notification Monitoring Center (v1.5.2)**, **Field Media Multi-Upload / Print Appendix / Foreman+ Delete RBAC (v1.5.4)**, dan seluruh **4 Tahap MineColabs v2.0 (2.0-A s/d 2.0-D)** telah 100% tuntas di `origin/main` (**25/25 unit test lokal PASS**).

## 4.1 Checklist Rollout Produksi di VPS Debian 12 / Ubuntu 24.04
1. **Pull & Rebuild Stack:**
   ```bash
   git pull origin main
   docker compose up -d --build
   ```
   *(Catatan upgrade VPS existing dari skema sebelum Fase C: jalankan 1 kali `docker compose run --rm --entrypoint "" api npx prisma db push --accept-data-loss` sebelum `docker compose up -d` agar 10 kolom IDR `DoublePrecision → Decimal(14,2)` ter-upgrade mulus tanpa kehilangan data).*
2. **Opsional — Aktifkan Web Push VAPID & S3/R2 Media Storage di `.env`:**
   - Generate VAPID key sekali: `npx web-push generate-vapid-keys`, lalu isi `VAPID_PUBLIC_KEY` & `VAPID_PRIVATE_KEY`.
   - Default media storage berjalan instan di Docker volume `media_uploads:/app/uploads` (`STORAGE_DRIVER=local`); untuk Cloudflare R2 / MinIO cukup ubah `STORAGE_DRIVER=s3` + kredensial `S3_*`.
3. **Opsional — Baseline Prisma Migrations saat Maintenance Window:** `docker-entrypoint.sh` mendukung `PRISMA_USE_MIGRATIONS=true` (`prisma migrate deploy`) sambil tetap default ke `prisma db push` agar upgrade VPS existing berjalan zero-error.
4. **Build Android Native APK (`apps/mobile`):** Ikuti [apps/mobile/README.md](../apps/mobile/README.md) dengan `CAPACITOR_SERVER_URL=https://app.example.com` + `google-services.json` untuk FCM push.

## 4.2 Optimasi UI/UX PWA & Android Native APK *(✅ Tuntas 100% — v1.5)*

### Prioritas P0 — Layar HP Sempit & Instalasi WebAPK / iOS
- [x] **Simplifikasi Top App Bar Mobile (`MobileShell.tsx`):** Kurangi kepadatan 6 ikon kanan atas menjadi 3 ikon operasional utama (**`NotificationBell`**, **`SyncStatusPill`** merangkap indikator konektivitas, **`UserAvatar`**); pindahkan **`LanguageToggle`** & **`ThemeToggle`** ke dalam slide-up sheet **Menu** dengan label penuh agar judul halaman tidak terpotong pada lebar `360px`.
- [x] **Posisi Offline Warning Strip (`feedback-context.tsx`):** Pindahkan banner peringatan offline di mobile dari `top-3 z-[85]` (yang menutupi header) menjadi di atas Bottom Navigation Dock (`mobile-safe-offset z-[45]`) agar operator tetap dapat membuka *Sync Outbox Drawer* saat offline.
- [x] **PNG Icons & Shortcut Manifest (`manifest.webmanifest` + `public/`):** Sediakan ikon PNG **`192×192`**, **`512×512`** (`any` + `maskable`), dan **`apple-touch-icon` (`180×180`)** agar instalasi Chrome Android WebAPK & iOS Home Screen berjalan konsisten; tambahkan shortcut **`Fleet & P2H`** (`/fleet?shell=pwa`).
- [x] **Guard Anti Auto-Zoom iOS Safari (`globals.css`):** Terapkan `@media (pointer: coarse)` dengan `font-size: 16px` pada `input`, `select`, dan `textarea` agar iOS Safari PWA tidak melakukan zoom mendadak saat mengetuk kolom form.

### Prioritas P1 — Native Feel (Capacitor APK & PWA Lifecycle)
- [x] **Android Hardware Back Button (`capacitor-bridge.ts` + `apps/mobile/package.json`):** Tambah `@capacitor/app` listener `backButton` agar tombol kembali menutup modal/sheet aktif / memanggil `window.history.back()`, serta menampilkan konfirmasi *"Tekan kembali sekali lagi untuk keluar"* saat berada di halaman root (`/`).
- [x] **Sinkronisasi Dinamis Native StatusBar & Haptics (`theme-context.tsx`, `capacitor-bridge.ts`, `apps/mobile/package.json`):** Sinkronkan otomatis warna Status Bar Android (`#F2F5F9` Light ↔ `#111820` Dark via `@capacitor/status-bar`) dan `<meta name="theme-color">` saat toggle tema; tambahkan `@capacitor/haptics` / `navigator.vibrate` ringan untuk Clock-In, Submit P2H, WO transition, dan Safety Interlock Alert.
- [x] **PWA Install Prompt & Update Banner (`pwa-context.tsx`, `PwaRegister.tsx`, `MobileShell.tsx`, `sw.js` v6):** Tangkap event `beforeinstallprompt` (tombol 1-tap **"Instal"** + panduan singkat iOS *"Share → Add to Home Screen"* di Mobile Menu) serta deteksi `sw.js` `updatefound` untuk menampilkan banner frosted **"Versi Baru Tersedia — Muat Ulang"** (`SKIP_WAITING`).
- [x] **Eliminasi Flash Desktop Layout saat Boot Mobile (`DesktopShell.tsx`, `globals.css`):** Sinkronkan visibilitas pre-hydration `[data-mc-shell='desktop']` dengan `html[data-layout='mobile']` dari inline script `layout.tsx` agar tidak terjadi 1-frame flash `DesktopShell` saat boot PWA/APK tanpa memicu hydration mismatch.

### Prioritas P2 — Ergonomi Lapangan Tambang (Touch-First & Mobile Cards)
- [x] **Touch Target Minimal `44×44px`:** Perbesar tombol P2H (`PASS` / `FAIL` / `NA`) di `/fleet`, tombol transisi Work Order di `/tickets/[id]`, dan kontrol aksi di `BatchImportModal` saat `isMobileLayout` aktif agar mudah dioperasikan satu tangan atau dengan sarung tangan kerja.
- [x] **Mobile Clay Card Views untuk Tabel Padat:** Konversi tampilan tabel **Defect Reports** (`/fleet`), **Equipment/Materials/Categories** (`/masters`), serta **Manpower/Material** (`/tickets/[id]`) menjadi kartu vertikal (*ClayCard*) pada `isMobileLayout` untuk menghilangkan scroll horizontal berlebih di layar kecil.

## 4.3 Blueprint & Status Implementasi v2.0 — RBAC POV Control Center, Collapsible Navigation, Sticky Action Bar, Customizable Main Dashboard & Sound Notifier *(✅ Tuntas 100%)*

### Latar Belakang & Audit Kondisi Aktual
1. **Over-Exposure Role Lapangan (`seed.ts`):** Saat ini role `TECHNICIAN` dan `LEADER_TECHNICIAN` masih membawa izin `employee:read`, `org:read`, `user:read`, `master:read`, dan `kpi:read`. Akibatnya, teknisi masih melihat menu *Employees & Org*, *Operational Masters*, dan *KPI* padahal kebutuhan operasional lapangan cukup fokus pada **Work Order, Fleet/P2H, Jadwal Roster & Absensi pribadi, Kompensasi Pribadi, dan Profil**.
2. **Modul Baru Belum Terpisah di Matriks RBAC:** Modul `Fleet & P2H` masih menumpang `ticket:read`; `media:delete`, `import:execute`, `kpi:export`, dan sub-tab `Workforce` (Roster vs Training vs Manage) belum memiliki saklar independen di `/admin/rbac`.
3. **Navigasi & Aksi Belum Sticky-Contextual:** Sidebar desktop selalu terbuka statis (belum *collapsible dropdown*), dan tombol aksi spesifik modul (*+ Buat WO*, *Print A4*, *Export*, *Scan SLA*, *P2H Baru*) ikut ter-scroll di dalam halaman.
4. **Belum Ada Main Dashboard First View & Sound Alert:** Rute `/` langsung masuk ke daftar tiket (belum menjadi dashboard modular sesuai POV role yang dapat diatur Super Admin), dan notifikasi belum memiliki izin/suara alarm operasional lintas Desktop Web, Mobile PWA, & APK.

### Arsitektur 5 Pilar v2.0

#### Pilar 1 — Super Admin RBAC POV Control All Module (`/admin/rbac`)
- **Pemisahan Akses Modul vs Lookup Operasional:** Sediakan endpoint lookup ringan (mis. `/tickets/lookups` untuk daftar Equipment/Material/Teknisi saat buat WO) sehingga teknisi **tidak perlu** diberi `employee:read`, `org:read`, `user:read`, atau `master:read` hanya untuk mengisi form Work Order.
- **Granular Module & Sub-Tab Permissions (Dikelola Penuh oleh Super Admin):**
  | Modul | Permission Granular | Default `TECHNICIAN` | Default `LEADER` | Default `FOREMAN` | Default `SPV` | Default `ADMIN` |
  | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
  | **Main Dashboard** | `dashboard:view`, `dashboard:ops_widget`, `dashboard:fleet_widget`, `dashboard:kpi_widget`, `dashboard:hr_widget` | `view` + personal | `view` + personal/ops | `view` + ops/fleet | All kecuali HR | All |
  | **Work Orders & Media** | `ticket:read/create/update/assign/approve/close/print`, `media:upload`, `media:delete` | `read/create/update/comment/print`, `media:upload` | + `assign` opsional | + `assign`, `media:delete` | + `approve`, `close`, `media:delete` | Full |
  | **Fleet & P2H** | `fleet:read`, `fleet:prestart_submit`, `fleet:defect_report`, `fleet:manage`, `fleet:print` | `read`, `prestart_submit`, `defect_report` | `read`, `prestart`, `defect`, `print` | + `manage` | Full | Full |
  | **Workforce (Sub-Tab)** | `workforce:roster_view`, `workforce:attendance_self`, `workforce:manage`, `workforce:training_view`, `workforce:training_manage`, `workforce:approve_leave` | `roster_view`, `attendance_self` *(cukup lihat jadwal roster & absen pribadi)* | `roster_view`, `attendance_self`, `training_view` | + `manage`, `training_view` | + `approve_leave`, `training_manage` | Full |
  | **Employees & Org** | `employee:read/write`, `org:read/write` | **OFF** | **OFF** | `read` (opsional) | `read` | Full |
  | **Masters & Import** | `master:read/write`, `import:execute` | **OFF** | **OFF** | `master:read` | `read/write` | Full |
  | **KPI & BI** | `kpi:read`, `kpi:export` | **OFF** | `kpi:read` (opsional) | `kpi:read` | `read/export` | Full |
  | **Payroll, RBAC & Audit** | `payroll:self`, `payroll:admin`, `user:read/write`, `rbac:read/write`, `audit:read` | `payroll:self` | `payroll:self` | `payroll:self`, `audit:read` | `payroll:self`, `audit:read`, `rbac:read` | + `payroll:admin`, `user:write` |
- **Fitur Super Admin Control Center di `/admin/rbac`:**
  1. **Module-Grouped Matrix + 1-Klik Preset Role** (*Teknisi Minimalis*, *Leader Shift*, *Foreman Lapangan*, *Supervisor*, *HR/Ops Admin*).
  2. **Per-User Permission Override (Opsional):** Tambahan grant/revoke khusus per akun tanpa harus membuat role baru (misal 1 teknisi senior diberi akses sementara `master:read`).
  3. **POV Preview ("Simulasikan Tampilan Role"):** Mode preview read-only khusus Super Admin untuk melihat sidebar, dashboard utama, dan tombol aksi persis seperti yang dilihat role target tanpa perlu logout/login ulang.

#### Pilar 2 — Collapsible Dropdown Grouping di Side Menu Bar (Desktop, PWA & APK)
- **Struktur Grup Collapsible (Accordion):**
  - `Overview`: **Main Dashboard** (`/`)
  - `Operations` *(collapsible)*: FMS Work Orders (`/tickets`), Fleet & P2H (`/fleet`), KPI & Performance (`/kpi`)
  - `Workforce & Personal` *(collapsible)*: Roster & Attendance (`/workforce`), Employees & Org (`/employees`), My Compensation (`/compensation`), My Profile (`/profile`)
  - `Master & Governance` *(collapsible)*: Operational Masters (`/masters`), HR Payroll Summary (`/compensation/hr`), RBAC Control Center (`/admin/rbac`), Audit Trail (`/audit`), Public Board (`/public`)
- **Perilaku Cerdas & Sinkron Multi-Platform:**
  - Grup yang tidak memiliki 1 pun item berizin RBAC **otomatis disembunyikan total**.
  - Grup yang memuat halaman aktif **otomatis expand**; preferensi buka/tutup tiap grup disimpan di `localStorage` (`mc_nav_groups_open`), plus opsi **Compact Rail Toggle** di desktop untuk memperluas area tabel/roster.
  - Pada **Mobile PWA & Android APK** (`MobileShell`), bottom navigation dock tetap maksimal 4 tab utama paling relevan sesuai RBAC role, dan slide-up sheet **Menu** menggunakan struktur *collapsible dropdown* yang sama agar konsisten lintas perangkat.

#### Pilar 3 — Sticky Desktop Header & Module-Specific Contextual Action Bar (Desktop + Mobile PWA/APK)
- **Desktop (`DesktopShell` + `PageActionContext`):**
  - Top bar tetap menempel (`sticky top-0 z-30`) dan diperkaya dengan **Contextual Module Action Slot** yang otomatis menyesuaikan halaman aktif:
    - **Work Orders (`/tickets`):** `+ Buat Work Order`, `Filter Outstanding`, `Scan SLA`
    - **Work Order Detail (`/tickets/[id]`):** `Print WO (A4)`, `Transisi Status`, `Upload Foto`
    - **Fleet & P2H (`/fleet`):** `+ Form P2H`, `Lapor Defect`, `Import Sarana`
    - **Workforce (`/workforce`):** `Clock-In / Out`, `Export Roster PNG/PDF`, `Ajukan Cuti`
    - **KPI (`/kpi`):** `Export Excel (.xlsx)`, `PDF Eksekutif & Chart`
  - Setiap tombol aksi di Sticky Bar tetap patuh 100% terhadap izin RBAC aktif.
- **Mobile PWA & Capacitor APK (`MobileShell`):**
  - Menjaga Top App Bar tetap lega di layar `360px` sambil menampilkan **Sticky Contextual Action Pill / Primary FAB** tepat di atas Bottom Navigation Dock (`mobile-safe-offset`, touch target `≥44×44px` + haptic) untuk aksi utama modul aktif, dan memindahkan aksi sekunder ke *Contextual Action Sheet*.

#### Pilar 4 — Sound Notifier & Izin Audio (Desktop Web, Mobile PWA & Capacitor APK)
- **Pre-Permission Pop-Up Terpadu (Pop-Up + Suara):** Memperluas pop-up izin notifikasi di `NotificationBell.tsx` untuk menyertakan saklar **"Aktifkan Suara Alert"** (meng-unlock `AudioContext` dalam user gesture agar tidak terblokir *Browser Autoplay Policy*).
- **Kontrol Suara & Nada Berdasar Prioritas:**
  - Mode pilihan user di Notification Center: `Semua Alert`, `Hanya CRITICAL & WARNING`, atau `Senyap (Mute)` + tombol **Test Suara** (`localStorage`: `mc_notif_sound_mode`).
  - Synthesizer Web Audio ringan zero-dependency (tanpa gagal muat file MP3 saat offline): `CRITICAL` = 2-pulse alarm industrial tegas, `WARNING` = chime 1-pulse sedang, `INFO` = soft ping.
  - **Capacitor Android APK:** Channel notifikasi terpisah `minecolabs_critical` (`importance: 5`, `sound: 'default'`, `vibration: true`) agar suara tetap berbunyi di background/lock-screen, sinkron dengan Web Audio saat foreground.

#### Pilar 5 — Customizable Main Dashboard (First View) yang Di-Assign ke RBAC oleh Super Admin
- **First View Modular (`/` sebagai Main Dashboard, daftar WO di `/tickets` dengan alias kompatibel):**
  - Model konfigurasi per role (`Role.dashboardConfig` JSON di Prisma — 1 kolom baru tanpa breaking schema) yang dikelola Super Admin di tab **"Dashboard & First View"** pada `/admin/rbac`:
    1. **Default Landing Route per Role:** (misal `TECHNICIAN` → `/` Personal/Field Dashboard atau `/workforce`, `FOREMAN`/`SPV`/`ADMIN` → `/` Operational Command Dashboard, `GUEST` → `/public`).
    2. **Modular Widget Assignment & Ordering per Role:**
       - `MY_TODAY_SHIFT`: Jadwal shift hari ini, tombol cepat Clock-In/Out, & status Pre-RR/cuti.
       - `MY_ASSIGNED_WO`: Daftar Work Order aktif yang ditugaskan ke user + aksi cepat.
       - `OPS_WO_PULSE`: Live KPI Queue, Breakdown Aktif, SLA Breach, & Pending Approval.
       - `FLEET_SAFETY_BOARD`: Status sarana (`READY`/`GROUNDED`/`MAINTENANCE`), P2H hari ini, & alert dokumen H-7/H-30.
       - `TEAM_ATTENDANCE_LIVE`: Rekap kehadiran shift aktif & persetujuan cuti tertunda.
       - `KPI_EXEC_MINI`: Ringkasan MTTR, Operational Availability, & FTFR bulan berjalan.
       - `EXPIRY_COMPLIANCE_WATCH`: Daftar expiry sertifikat KIMPER/SIMPER & dokumen sarana terdekat.
       - `QUICK_ACTION_TILES`: Pintasan modul & aksi cepat yang otomatis terfilter RBAC.
  - **Sinkronisasi Desktop, PWA & APK:** Grid adaptif (`12-col` di Desktop monitoring, vertical stack `ClayCard` touch-first di Mobile PWA & Capacitor APK).

### Tahapan Eksekusi v2.0
1. **[x] Tahap 2.0-A (Selesai — `0509419` · Database & Granular RBAC Core):** 38 permission modular + `UserPermissionOverride` (`GRANT`/`REVOKE`) + `Role/User.dashboardConfig` + endpoint `/tickets/lookups` + pengetatan default `TECHNICIAN`/`LEADER` + Super Admin RBAC Control Center 3-tab di `/admin/rbac` (Role + Users Inside Role + Custom Dashboard + Live POV Preview) + **22/22 unit test & live E2E PASS**.
2. **[x] Tahap 2.0-B (Selesai — `41da336` · Collapsible Sidebar & Sticky Contextual Action Bar):** Upgrade `navConfig.ts`, `DesktopShell.tsx`, `MobileShell.tsx`, dan 5 halaman operasional (`/`, `/tickets/[id]`, `/fleet`, `/workforce`, `/kpi`) agar seluruh modul memiliki grup dropdown *collapsible* di sidebar + Compact Icon Rail, baris aksi kontekstual *sticky* di Desktop, serta Floating Contextual Action Rail & dynamic Bottom Dock di Mobile PWA/APK + **23/23 unit test & live routes PASS**.
3. **[x] Tahap 2.0-C (Selesai — `6e1fc6d`, `6b71388` · Customizable Main Dashboard First View):** Pindahkan papan penuh WO ke `/tickets` dan bangun `/` sebagai Main Dashboard modular berbasis 8 widget yang dirender dinamis sesuai `dashboardConfig` (Role & Per-User override) & RBAC, lengkap dengan `resolvePostLoginRoute()`, 1-tap Clock-In/Out, live **POV Preview**, default tab Workforce `Attendance → Roster`, & **24/24 unit test + live routes PASS**.
4. **[x] Tahap 2.0-D (Selesai — `3bcb909` · Sound Notifier Multi-Platform & Mobile Notification Center UX):** Integrasi Web Audio synthesizer offline-ready (`sound-notifier.ts`) + toggle izin suara di Pre-Permission Pop-Up & Notification Center (`Semua`/`Kritis`/`Senyap`) + channel alarm Android Capacitor APK (`minecolabs_critical`, `sound: 'default'`) + optimasi sheet Mobile Notification Center (`95dvh` tanpa tombol Test Pop-Up) + **25/25 unit test & live routes PASS**.

## 4.4 Blueprint & Status Implementasi v2.1 — Real-Time Site Network Monitoring & Multi-Mode Local Collector *(✅ Tuntas 100%)*

### Arsitektur Outbound Push Only (Zero Inbound Port ke Intranet Site)
```mermaid
flowchart LR
    subgraph Site["On-Premise Intranet Site / Laptop Mini-Collector"]
        LAN["Router · Tower · Repeater · Switch · AP · Clients"]
        LNMS["LibreNMS Headless (SNMP/LLDP/ICMP)\nATAU Laptop Local LAN Probe / Simulator"]
        BR["scripts/librenms-bridge/bridge.mjs\n(Node 20 Native Fetch · Fast 15s / Full 180s)"]
        LAN --> LNMS --> BR
    end

    subgraph Cloud["VPS Cloud MineColabs (HTTPS 443 · Cloudflare Tunnel / Nginx)"]
        API["NestJS MonitoringModule\nPOST /api/monitoring/ingest (x-agent-token)\nWatchdog >120s -> Collector Disconnected"]
        DB[("PostgreSQL\nMonitoringSite · NetworkAsset · NetworkLink")]
        NOTIF["NotificationsService + Sound Notifier v2.0-D\n(CRITICAL Alert UP->DOWN & Disconnected)"]
        WS["Socket.IO /realtime\nRoom: network-map (monitoring:read)"]
        WEB["Next.js /monitoring (Leaflet Native)\nTopology Dark · Satellite · Terrain + Map-to-Ticket"]
        DASH["Main Dashboard Widget #9\nNETWORK_HEALTH_PULSE"]
    end

    BR -- "Outbound HTTPS 443\nx-agent-token" --> API
    API --> DB
    API --> NOTIF
    API --> WS --> WEB
    API --> DASH
```

### Keputusan Desain Final (Disepakati)
1. **Database Schema (`apps/api/prisma/schema.prisma`):**
   - Tambah model `MonitoringSite` (`code @unique`, `name`, `lastHeartbeat`, `collectorOk`), `NetworkAsset` (`librenmsDeviceId @unique`, `hostname`, `displayName`, `ipAddress`, `deviceType`, `siteArea`, `latitude`, `longitude`, `status`, `pingMs`, `jitterMs`, `packetLoss`, `clientCount`, `clientsJson`, `lastSyncedAt`), `NetworkLink` (`fromAssetId`, `toAssetId`, `localPort`, `remotePort`, `status`, `@@unique([fromAssetId, toAssetId])`), serta relasi opsional `Ticket.networkAssetId` untuk integrasi **Map-to-Ticket**.
   - Tambah `AuditAction.NETWORK_ASSET_UPDATED` & `NotificationCategory.NETWORK_MONITORING` (parity 100% di Prisma & `@minecolabs/shared`).
2. **RBAC Granular (40 Permissions) & Dashboard Widget #9:**
   - `monitoring:read`: Default aktif untuk **semua role operasional** (`TECHNICIAN`, `LEADER_TECHNICIAN`, `FOREMAN`, `SUPERVISOR`, `ADMIN`, `SUPER_ADMIN` — dapat di-custom per role/user di `/admin/rbac`).
   - `monitoring:manage`: Default aktif untuk `FOREMAN` ke atas (pin/ubah koordinat `latitude`/`longitude` langsung di peta, ubah `displayName`/`deviceType`/`siteArea` agar tidak tertimpa push collector, kelola site).
   - Tambah widget ke-9 **`NETWORK_HEALTH_PULSE`** pada sistem Customizable Main Dashboard (v2.0-C) yang menampilkan status collector, ringkasan node `UP`/`WARNING`/`DOWN`, serta tautan 1-klik ke `/monitoring`.
3. **Backend NestJS (`apps/api/src/monitoring/`):**
   - `POST /api/monitoring/ingest`: Validasi `x-agent-token` menggunakan `crypto.timingSafeEqual` terhadap `MONITORING_AGENT_TOKEN`, pengecualian throttle khusus Fast Push 10–15 detik, upsert `MonitoringSite` + `NetworkAsset` (tanpa menimpa koordinat & label manual!) + `NetworkLink`, emit Socket.IO `network:update` ke room `network-map` pada namespace `/realtime`.
   - **Alert Otomatis + Cooldown Anti-Spam:** Deteksi transisi `UP/WARNING → DOWN` pada node serta `collectorOk: true → false` pada **Heartbeat Watchdog** (`> 120 detik`, `setInterval` 30 detik + `OnModuleDestroy`), memicu `NotificationsService` (`CRITICAL` + Sound Notifier v2.0-D + Web Push/FCM) dengan `dedupeKey` agar tidak spam setiap interval 15 detik.
   - `GET /api/monitoring/topology`: Protected JWT + `monitoring:read`, mengembalikan `{ sites, site, nodes, links }`.
   - `PATCH /api/monitoring/assets/:id`: Protected JWT + `monitoring:manage`, memperbarui `latitude`, `longitude`, `displayName`, `deviceType`, `siteArea`.
4. **Frontend Custom Interactive Site Map (`apps/web` `/monitoring`):**
   - Menggunakan **`leaflet`** langsung (kompatibel 100% React 19 + Next.js 15 tanpa konflik peer-dep `react-leaflet@4`, di-load via `next/dynamic({ ssr: false })`) dengan gaya Industrial Dark Glassmorphism beraksen Cyan/Teal.
   - **3 Mode Layer Floating Switcher (kanan atas):**
     1. **Topology View *(Default)***: CartoDB Dark All (`basemaps.cartocdn.com/dark_all`) — menonjolkan status Cyan (`#22d3ee`), Amber (`#f59e0b`), Red (`#ef4444` pulsing + garis `dashArray`).
     2. **Satellite View**: Esri World Imagery (`server.arcgisonline.com`).
     3. **Terrain View**: OpenTopoMap (`tile.opentopomap.org`) untuk analisa elevasi & Line-of-Sight radio.
   - **Popup & Drawer Node:** Nama perangkat, `siteArea`, IP, badge status, 3 kartu metrik (**Ping ms**, **Jitter ms**, **Clients**), daftar client expand (`mac`, `ip`, `name`), tombol **"Pin Posisi di Peta"** (`monitoring:manage`), serta tombol **"Buat Tiket Gangguan"** (*Map-to-Ticket* → `/tickets?newWo=1&networkAssetId=...&title=...&siteArea=...&priority=...`).
   - **Mobile PWA & APK Parity:** Peta layar penuh dengan Sticky/Floating Layer & Filter Rail, serta slide-up sheet daftar node & perangkat belum ditempatkan.
5. **On-Premise Collector & Laptop Home-Lab Support (`scripts/librenms-bridge/`):**
   - `bridge.mjs` zero-dependency (Node.js 20+ native `fetch`, Fast Push 15s & Full Sync 180s, tahan putus koneksi) mendukung **3 mode operasi**:
     - `--mode=librenms` *(Produksi Site / Laptop Docker)*: baca SNMP/LLDP/ICMP dari REST API LibreNMS lokal.
     - `--mode=local-probe` *(Laptop Jaringan Rumahan Tanpa LibreNMS)*: scan nyata gateway router rumah, ARP table LAN, & uplink DNS dari laptop (real Ping, real Jitter, real Packet Loss, real LAN clients) lalu push live ke MineColabs.
     - `--mode=simulate` *(Demo / Uji Skenario Tambang)*: simulasi topologi site tambang 6–8 node + fluktuasi jitter/down untuk menguji alert CRITICAL & Map-to-Ticket.
   - Sertakan `.env.example`, `README.md`, serta `docker-compose.collector.yml` opsional jika ingin menjalankan LibreNMS lokal di laptop/mini-PC.

### Tahapan Eksekusi v2.1 – v2.2
1. **[x] Tahap 2.1-A (Selesai — Schema, Shared Contracts, RBAC 40 Permissions & NestJS `MonitoringModule`):** Prisma schema (`MonitoringSite`, `NetworkAsset`, `NetworkLink`, `Ticket.networkAssetId`), shared DTO/engine, `monitoring:read`/`monitoring:manage`, `MonitoringModule` (`/ingest`, `/topology`, `PATCH /assets/:id`), Heartbeat Watchdog 120s, Socket.IO room `network-map`, & trigger CRITICAL Alert + Sound Notifier.
2. **[x] Tahap 2.1-B (Selesai — Interactive Site Map `/monitoring`, Map-to-Ticket & Main Dashboard Widget #9):** `leaflet` + `@types/leaflet`, `NetworkMapClient.tsx` (3 layer *Topology Dark*/*Satellite*/*Terrain* + pulsing `DOWN` markers + dashed links + interactive popup + Pin-on-Map + Unplaced Drawer + Mobile sheet), `/monitoring/page.tsx`, pre-fill `/tickets?newWo=1`, `navConfig` & widget `NETWORK_HEALTH_PULSE` di Main Dashboard.
3. **[x] Tahap 2.1-C & v2.1.1 (Selesai — Bridge 3-Mode, Full LibreNMS Docker Stack, Watermark-Free Dark Map & Stacking Fix):** `scripts/librenms-bridge/bridge.mjs` (`librenms` / `local-probe` / `simulate`), `docker-compose.librenms-full.yml` (5 container), per-site `@@unique([siteId, librenmsDeviceId])`, OpenStreetMap Dark Radar tile tanpa watermark, serta `isolate z-0` anti-overlap Notification Center.
4. **[x] Tahap 2.2 (Selesai — Auto-Prune, LAN/WLAN/MESH Links + Manual Link Manager, Client LAN/WLAN Breakdown & Local Collector Guide):** auto-prune node terhapus di LibreNMS pada `full sync`, diferensiasi visual link `LAN` (solid Cyan) / `WLAN` (dashed Sky) / `MESH` (dot-dash Violet) + filter legend + modal **Kelola Link** (`POST/DELETE /monitoring/links`, `isManual` preserved), tab client `All | LAN | WLAN`, inline Edit Node (+ `MESH`) & Delete Node (`DELETE /monitoring/assets/:id`), sensor wireless LibreNMS di `bridge.mjs`, panduan teknis [`docs/LOCAL_SITE_COLLECTOR_TECHNICAL_GUIDE.md`](./LOCAL_SITE_COLLECTOR_TECHNICAL_GUIDE.md), & **27/27 unit test PASS**.

---

## Kebijakan Pemeliharaan `/docs`
- Folder `/docs` memuat **2 dokumen resmi terstruktur**:
  1. **`docs/MINECOLABS_MASTER_BLUEPRINT_CHANGELOG_FORECAST.md`** — Master Blueprint aplikasi, arsitektur, RBAC, Changelog kronologis, Typing History & Roadmap.
  2. **`docs/LOCAL_SITE_COLLECTOR_TECHNICAL_GUIDE.md`** — Panduan Teknis, Hardware/Network Requirements, Instalasi Docker LibreNMS/Bridge & Troubleshooting khusus Local Site Collector (Mini-VPS).
- Setiap kali 1 fase atau rilis baru selesai, perbarui dokumen terkait agar dokumentasi di `/docs` selalu 100% sinkron dengan kode.
