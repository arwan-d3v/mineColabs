# Audit End-to-End & Evaluasi Benchmark Dokumentasi — MineColabs

**Tanggal Audit:** 2026-12-19  
**Cakupan:** `apps/api`, `apps/web`, `packages/shared`, `apps/api/prisma/schema.prisma`, `infra/`, `docker-compose*.yml`, `.env.example`  
**Tolak Ukur (Benchmark):** `docs/BLUEPRINT_EXISTING.md`, `docs/FEATURE_BLUEPRINT.md`, `docs/DEPLOYMENT.md`, `docs/UI_GUIDELINES.md`

---

## 1. Ringkasan Eksekutif

Fondasi keamanan dasar pada codebase sudah cukup baik (`helmet`, `ValidationPipe` whitelist + `forbidNonWhitelisted`, `bcryptjs` cost 12, refresh token SHA-256, tidak ada sink XSS dinamis di React, dan zero exposed host port di `docker-compose.yml`).

Namun hasil pemindaian *end-to-end* dibandingkan dengan dokumen di `/docs` menemukan **3 kategori masalah utama**:

1. **Critical Safety & Security Issues** yang harus segera ditutup sebelum/selama produksi (IDOR clock-in/out & cuti, manipulasi gaji/pajak lewat nominal negatif, serta potensi *silent empty backup* di `backup.sh`).
2. **Logic Flow, Race Condition & Akurasi Bisnis** terutama di modul Payroll/Workforce (timezone UTC vs `Asia/Makassar`, shift malam gagal `clockOut`, `isClosed` tidak ditegakkan, N+1 query di `getHrSummary`, serta bug rumus KPI).
3. **Drift Besar antara `/docs` dan Implementasi Aktual**: `BLUEPRINT_EXISTING.md` sudah sangat tertinggal, sedangkan modul besar **Payroll / Compensation** (`apps/api/src/payroll/*`, `/compensation/*`) dibangun **tanpa spesifikasi tertulis di `/docs`**.

| Severitas | Jumlah Temuan Utama | Area Terdampak Terbanyak |
| :--- | :---: | :--- |
| **Critical** | 3 | Workforce IDOR, Payroll DTO/Kalkulasi, Backup Safety |
| **High** | 16 | WebSocket, CORS, Auth Refresh, RBAC/Users, Timezone, Shift Malam, Period Lock, KPI, Tickets, Schema `Float`/`Cascade`, Frontend Token/Print/Error |
| **Medium** | 14 | Ticket Approval, Rate Limit/Proxy, Attendance Streak, THR Tenure, CSV Injection, Service Worker, Double-Submit, Schema Index & Drift |
| **Low / Tech Debt** | 8+ | Audit metadata, timing enumeration, dead config `CF_ACCESS_*`, unpaginated lists, tidak ada test otomatis |

---

## 2. Evaluasi File `/docs` sebagai Tolak Ukur

### 2.1 `docs/BLUEPRINT_EXISTING.md` — **Sangat Usang (Outdated)**
Dokumen ini masih menggambarkan versi MVP awal, bukan kondisi aktual repository:
- Masih mencatat **3 role** (`TECHNICIAN`, `SUPERVISOR`, `ADMIN`), padahal kode sudah memakai **RBAC granular** (`PermissionsGuard`, matriks permission, `/admin/rbac`).
- Masih mencatat **5 tabel Prisma**, padahal skema sudah berkembang ke organisasi, karyawan, master data, ticketing WO lengkap (`TicketMaterial`, `TicketManpower`, `TicketWorkDone`, `TicketStatusHistory`), roster/shift/cuti, absensi, on-call, training, dan payroll/kompensasi.
- Masih mencatat **4 route frontend**, padahal sudah ada 11+ route (termasuk `/admin/rbac`, `/employees`, `/masters`, `/kpi`, `/workforce`, `/compensation`, `/public`, serta halaman `/print`).
- **Catatan valid yang masih belum tuntas:** Dokumen ini sudah memperingatkan `PATCH /tickets/:id` belum mengunci penutupan/status secara ketat — hasil audit mengonfirmasi `PATCH /tickets/:id` masih memiliki *double-mutation* dan tidak mengunci tiket terminal (`CLOSED`/`CANCELLED`).

### 2.2 `docs/FEATURE_BLUEPRINT.md` — **Benchmark Target (10 Segmen)**

| Segmen | Status Aktual | Gap Utama & Temuan Audit |
| :--- | :--- | :--- |
| **1. Media & Dokumen Lapangan** | Belum dibangun | Belum ada upload foto/PDF, konversi `HEIC->JPEG/WebP`, object storage / signed URL. |
| **2. Offline-First (IndexedDB)** | Belum dibangun | Belum ada IndexedDB read cache, outbox queue, `clientMutationId`, maupun resolusi konflik. |
| **3. Ticketing, Hold & Print WO** | Mayoritas terbangun | `PATCH /tickets/:id` double-mutation; sub-item tiket `CLOSED`/`CANCELLED` masih bisa diubah; self-approval diizinkan; race di `transition()`; potensi tabrakan `Ticket.code`; null-safety di `/tickets/[id]/print`. |
| **4. Master Data Entitas Unik** | Mayoritas terbangun | Soft-deactivate belum cek referensi aktif; validasi FK/parent hierarchy belum lengkap; `Equipment.serialNumber` belum `@unique`. |
| **5. Admin & RBAC Granular** | Terbangun sebagian | WebSocket belum membatasi room per permission; `UsersService` & `Position.defaultRoleCode` memungkinkan eskalasi privilege; belum ada panel manajemen sesi aktif & import CSV master. |
| **6. Notifikasi Multi-Platform** | In-app WS saja | Web Push (VAPID) dan FCM Android belum ada. Event WS saat ini bocor ke semua user di room `'operations'`. |
| **7. KPI & Export Ber-Chart** | Terbangun sebagian | Baru ada dashboard KPI & CSV export. **Excel `.xlsx` & PDF ber-chart belum ada.** Ada bug rumus `expectedScheduled` (`Math.min(days, 14)`), filter `departmentId` terlewat, downtime overlap, inflasi skor `100%` saat 0 aktivitas, dan CSV formula injection. |
| **8. Android Native APK** | Belum dibangun | Belum ada workspace `apps/mobile` (Capacitor). |
| **9. Employment, Roster, On-Call, Training** | Mayoritas terbangun | **Critical IDOR** di `clockIn`/`clockOut`/`createLeave`; timezone UTC vs `Asia/Makassar`; `clockOut` shift malam gagal; `RosterPeriod.isClosed` tidak ditegakkan; `decideLeave` tanpa cek `PENDING`; N+1 parah di `getHrSummary`; drift `EmployeeRosterAssignmentDto`. |
| **10. Sarana / Fleet & P2H** | Belum dibangun | Belum ada `Vehicle`, `PrestartTemplate`, `PrestartInspection`, `VehicleDefectReport`, maupun safety interlock. |
| **Di Luar Blueprint: Payroll / Compensation** | **Terbangun tanpa dokumen** | Tidak tercatat di `FEATURE_BLUEPRINT.md` sama sekali (`apps/api/src/payroll/*`, `/compensation`, `/compensation/hr`, `/compensation/print`). Ketiadaan spesifikasi memicu bug nominal negatif, ketiadaan snapshot run immutable, `Float` untuk IDR, dan footer cetak `0.00`. |

### 2.3 `docs/DEPLOYMENT.md` — **Perlu Diperbarui (Security & Ops Gap)**
- Masih merujuk pada role lama (`TECHNICIAN`, `SUPERVISOR`, `ADMIN`) dan ukuran tim 2–10 user.
- **Belum mendokumentasikan / belum memenuhi checklist:**
  - Tidak ada folder `apps/api/prisma/migrations/` — container produksi menjalankan `prisma db push` otomatis saat start (`apps/api/docker-entrypoint.sh`).
  - `infra/backup/backup.sh` belum aman dari *silent empty backup* (tanpa `pipefail` / file temp / `gzip -t` / enkripsi).
  - `CF_ACCESS_ENABLED`, `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD` di `.env.example` adalah **dead config** (tidak dipakai di kode).
  - `CORS_ORIGIN` jika tidak diset akan fallback ke `true` (*fail-open* dengan `credentials: true`).
  - Password Postgres di `docker-compose.yml` disisipkan mentah ke `DATABASE_URL` (rusak jika mengandung karakter reserved URL).
  - Belum ada panduan `trust proxy` di Express untuk akurasi `req.ip` & rate limiting di balik Cloudflare Tunnel.
  - Checklist "demo passwords replaced" masih dilanggar di UI frontend (`login/page.tsx` dan `employees/page.tsx` menampilkan/mengisi default `ChangeMe123!`).

### 2.4 `docs/UI_GUIDELINES.md` — **Perlu Penyelarasan**
- Design token dan status mapping Fase 1B (`TicketStatus`) sudah terdokumentasi dengan baik.
- **Gap vs Implementasi:**
  - Belum menambahkan aturan/penyelarasan untuk modul Workforce & Payroll (termasuk format cetak slip gaji & penanganan nilai kosong/null).
  - Belum ada standar eksplisit untuk sanitasi export CSV, pembedaan *empty state* vs *error state*, dan *disabled/loading guard* anti double-submit.
  - Highlight menu `/compensation` dan `/compensation/hr` aktif bersamaan (melanggar kejelasan active sidebar item).
  - Badge status `"Disabled"` di `/admin/rbac` tampil berwarna hijau (`status-success`).

---

## 3. Rekap Lengkap Temuan Audit End-to-End

### A. Critical (Wajib Perbaiki Segera)
1. **IDOR pada `clockIn`, `clockOut`, dan `createLeave`** — `apps/api/src/workforce/workforce.controller.ts:178-231`, `workforce.service.ts:1322-1325, 1434-1437, 1522-1525`. User dengan `WORKFORCE_READ` dapat mengirim `dto.employeeId` orang lain.
2. **Manipulasi Gaji/Pajak lewat `customAllowances`/`customDeductions` Negatif & Rate Tanpa Batas** — `apps/api/src/payroll/dto/payroll.dto.ts:21-22, 53-163`, `packages/shared/src/index.ts:1577-1612`. Tidak ada `@Min(0)`/`@Max(...)`, serta `totalGross - totalDeductions !== netSalary` saat `netSalary` di-clamp ke `0`.
3. **Backup PostgreSQL Bisa "Sukses Palsu"** — `infra/backup/backup.sh`. `/bin/sh` tanpa `pipefail` membuat kegagalan `pg_dump` tertutupi oleh exit `0` dari `gzip -9`. Tidak ada `umask 077`, `gzip -t`, enkripsi, maupun rotasi `/var/log/backup.log`.

### B. High (Keamanan, Bug Kritis, Race Condition & Akurasi Bisnis)
4. **WebSocket Bocor & Tanpa Cek `isActive`** — `apps/api/src/realtime/realtime.gateway.ts:14-64`, `apps/api/src/audit/audit.service.ts:40`. Semua user (termasuk `GUEST`) masuk room `'operations'` dan menerima event `audit:logged` (termasuk `ipAddress`, email actor) serta seluruh event tiket.
5. **CORS Fail-Open dengan `credentials: true`** — `apps/api/src/main.ts:13-20`, `realtime.gateway.ts:14-17`.
6. **Race Condition Rotasi Refresh Token & Expiry Hardcode** — `apps/api/src/auth/auth.service.ts:48-170`. Tanpa `$transaction` / conditional `updateMany`, tanpa *reuse detection*, dan `expiresAt` hardcode 7 hari.
7. **Eskalasi Privilege & Sesi Tidak Dicabut** — `apps/api/src/users/users.service.ts:62-145`, `apps/api/src/employees/employees.service.ts:318-356`. `user:write` bisa membuat/mempromosikan `ADMIN` dan mengubah diri sendiri; `updateRole` & `updateStatus` tidak mencabut `RefreshToken`; `EmployeesService.update` melewati aturan `updateStatus` dan mengizinkan link `userId` bebas.
8. **Period Lock (`RosterPeriod.isClosed`) Tidak Pernah Ditegakkan** — `apps/api/prisma/schema.prisma:658`, `workforce.service.ts`, `payroll.service.ts`. Payroll dihitung *live* tanpa snapshot run immutable.
9. **Mismatch Timezone UTC vs `Asia/Makassar` (UTC+8)** — `workforce.service.ts:1447-1531`, `payroll.service.ts:140-168, 803`. Clock-in pukul 06:00 WITA tercatat pada tanggal sebelumnya.
10. **`clockOut` Shift Malam Gagal** — `workforce.service.ts:1527-1539`. Query hanya mencocokkan `workDate` hari ini.
11. **Missing `$transaction` & TOCTOU pada Approval Payroll & Cuti** — `payroll.service.ts:271-546`, `workforce.service.ts:1367-1402`. `decideLeave` tidak memeriksa `status === PENDING`.
12. **`proposedData` JSON Diterapkan Tanpa Re-Validasi DTO** — `payroll.service.ts:491-609`.
13. **N+1 Query Parah pada `getHrSummary`** — `payroll.service.ts:1244-1255` (~1.500+ query untuk 100 karyawan) & `listHrChangeRequests:453-469`.
14. **Ticket `PATCH /tickets/:id` Double-Mutation & Tanpa Guard Terminal State** — `tickets.service.ts:476-883`. Mengubah `equipmentId` menyisakan status alat lama; tiket `CLOSED`/`CANCELLED` masih bisa diedit sub-itemnya.
15. **Reporting Hierarchy Cycle TOCTOU & Node Hilang** — `employees.service.ts:57-81`, `organization.service.ts:379-387`.
16. **Schema: `Float` untuk Uang/Rate & `onDelete: Cascade` pada Data Historis** — `apps/api/prisma/schema.prisma`.
17. **Bug Perhitungan KPI** — `apps/api/src/kpi/kpi.service.ts:44-280`. `expectedScheduled` dibatasi 14 hari; filter `departmentId` terlewat pada `onCallCallout`/`attendanceLog`/`ticketManpower`; window waktu tiket vs manpower tidak selaras; downtime overlap tidak di-merge.
18. **Frontend Auth/Token/Socket** — `apps/web/src/lib/api.ts:4-72`, `socket.ts:10-16`. Token di `localStorage`; tidak ada *single-flight* lock saat refresh `401` paralel; token Socket.IO statis (stale saat reconnect).
19. **Frontend Data/UX Safety** — `login/page.tsx:25-26, 134-158`, `employees/page.tsx:206`, `compensation/print/page.tsx:623`, `tickets/[id]/page.tsx:263-354`. Kredensial default ter-hardcode di produksi; footer "Jam Dibayar" slip gaji cetak hardcode `0.00`; hapus item tiket tanpa `catch` dan tanpa konfirmasi.

### C. Medium
- Self-approval tiket diperbolehkan & race condition di `TicketsService.transition()` (`tickets.service.ts:320-474, 558-566`), serta potensi tabrakan `Ticket.code` (`146-150`).
- Rate limiting `/auth/login` terlalu longgar (global 120 req/menit) & `cf-connecting-ip` dipercaya tanpa `trust proxy`.
- `Position.defaultRoleCode` dapat diset `SUPER_ADMIN` oleh non-`SUPER_ADMIN` (`organization.service.ts:262-322`).
- `clockIn`/`clockOut` berulang menimpa record lama; standar shift 480 menit hardcode; `verifiedOvertimeHrs` tidak pernah dibaca payroll; streak 6 hari terputus di batas 15→16; THR `tenureMonths` memakai `Date.now()`.
- `createPeriod` (120 hari) vs `getRosterCalendar` (93 hari) memotong data diam-diam.
- `lookupTerPph21` mengembalikan `NaN` (rate 34%) jika input `NaN`; `computeDailyOvertimeBreakdown` tidak memvalidasi input negatif (`packages/shared/src/index.ts:1425-1516`).
- KPI leaderboard memberi default `100%` bagi karyawan tanpa aktivitas (`kpi.service.ts:231-334`).
- CSV export rentan *formula injection* & quote escaping (`kpi/page.tsx:154-174`, `compensation/hr/page.tsx:426-447`).
- Service Worker `apps/web/public/sw.js:24-37` mencegat API cross-origin dan dapat mengembalikan `undefined` saat offline.
- `AuthContext.user` stale saat refresh gagal/RBAC berubah; double-submit di `masters` & `employees`; badge `"Disabled"` berwarna hijau di `admin/rbac`; overlap active link `/compensation` vs `/compensation/hr`.
- Missing security headers di `apps/web/next.config.ts` & missing FK indexes / unique `Equipment.serialNumber` / drift `EmployeeRosterAssignmentDto` / dual source of truth `User.role` vs `User.roleId`.
- Infrastruktur: `prisma db push` otomatis di produksi, password Postgres mentah di `DATABASE_URL`, `CLOUDFLARE_TUNNEL_TOKEN` tanpa `:?required` & lewat CLI, image `cloudflared:latest` belum di-pin.

### D. Low / Technical Debt
- Timing enumeration pada `AuthService.login()` (tidak menjalankan `bcrypt.compare` dummy saat user tidak ada/nonaktif).
- Unvalidated query params (`status`, `priority`, `limit`, `entityId`) & endpoint list tanpa pagination.
- Incomplete audit metadata pada update master/organisasi/karyawan & soft-deactivate tidak cek referensi aktif.
- `PublicController.getOverview` menjalankan 10 query uncached per hit.
- `HealthController.check` belum memetakan DB error ke status `503` terstruktur.
- Null-safety `ticket.reporter.fullName` di `/tickets/[id]/print`, duplikasi initial fetch di `/workforce`, dead state `eqDeptId` di `/masters`, dan timer/closure `t` di `feedback-context.tsx`.
- **Tidak ada unit/integration/e2e test otomatis** (`jest`/`vitest`/`playwright`) maupun linter di `apps/api`.

---

## 4. Roadmap Perbaikan Prioritas

### P0 — Segera (Keamanan & Integritas Data) — **SELESAI**
1. [x] Tutup IDOR `clockIn`/`clockOut`/`createLeave` + tambahkan `@Min(0)`/`@Max(...)` pada DTO payroll + re-validasi `proposedData` saat approval HR + proteksi field employer-controlled pada self-update.
2. [x] Perketat WebSocket (cek `isActive`, pisahkan room `tickets`/`audit` per permission, buang `ipAddress`, CORS origin validator dinamis), fail-fast `CORS_ORIGIN`, perketat `@Throttle` `/auth/login` (10/mnt) & `/auth/refresh` (30/mnt), konfigurasi `trust proxy`, dan hapus kredensial default `ChangeMe123!` dari UI produksi.
3. [x] Perbaiki `infra/backup/backup.sh` (file temp, `umask 077`, `gzip -t`, log ke stdout container) & hardening `docker-compose.yml` (`TUNNEL_TOKEN` via env, `:?required`, pin versi `cloudflared`, `SITE_TIMEZONE`, `TRUST_PROXY`).
4. [x] Bungkus rotasi refresh token (dengan *reuse detection* + expiry dari claim `exp`), approval/edit/cancel payroll, `decideLeave`, dan `TicketsService.transition()`/`update()` dalam `prisma.$transaction` dengan conditional update + guard status terminal (`CLOSED`/`CANCELLED`) + cabut refresh token & putus socket saat role/status berubah.
5. [x] Standarisasi timezone ke `Asia/Makassar` (UTC+8) lewat `apps/api/src/common/utils/timezone.util.ts` dan perbaiki lookup `clockOut` shift malam (window 24 jam sesi terbuka).

> **Catatan Verifikasi Lokal:** `@minecolabs/shared` sudah ter-build bersih (`tsc`) dan helper timezone + guard payroll sudah diverifikasi via Node. Workspace `apps/api` dan `apps/web` belum memiliki `node_modules` lokal sehingga build penuh (`nest build` & `next build`) akan dijalankan saat `docker compose up -d --build` di VPS Debian (atau setelah `npm install` lokal).

#### Log File Perubahan P0 (2026-12-19)
| Area | File | Ringkasan Perbaikan |
| :--- | :--- | :--- |
| **Infra & Backup** | `infra/backup/backup.sh`, `infra/backup/Dockerfile`, `docker-compose.yml`, `.env.example` | `umask 077`, temp dump + `gzip -t` integrity check, log ke stdout, `CORS_ORIGIN` & `CLOUDFLARE_TUNNEL_TOKEN` `:?required`, `TUNNEL_TOKEN` env, pin `cloudflared:2025.1.0`, `SITE_TIMEZONE`, `TRUST_PROXY`. |
| **Auth, CORS & WS** | `apps/api/src/main.ts`, `apps/api/src/realtime/realtime.gateway.ts`, `apps/api/src/audit/audit.service.ts`, `apps/api/src/auth/auth.controller.ts`, `apps/api/src/auth/auth.service.ts` | Fail-fast CORS produksi, `trust proxy`, WS cek `isActive` + room `tickets`/`audit` per permission + hapus `ipAddress` + CORS dinamis, `@Throttle` login/refresh, dummy bcrypt anti-enumeration, rotasi refresh token dalam `$transaction` + reuse detection + `exp` claim. |
| **Users & Employees** | `apps/api/src/users/users.service.ts`, `apps/api/src/employees/employees.service.ts` | Enforcing `ROLE_RANK`, blokir ubah role/nonaktifkan diri sendiri, revoke `RefreshToken` + `disconnectUser` saat role/status berubah, validasi `userId`, blokir bypass `employmentStatus` di `update()`. |
| **Workforce** | `apps/api/src/common/utils/timezone.util.ts`, `apps/api/src/workforce/workforce.service.ts` | Tutup IDOR `clockIn`/`clockOut`/`createLeave`, standarisasi `Asia/Makassar`, cegah duplicate `clockIn`, perbaiki `clockOut` shift malam (window 24 jam), `decideLeave` atomik dalam `$transaction`. |
| **Payroll & Shared** | `apps/api/src/payroll/dto/payroll.dto.ts`, `apps/api/src/payroll/payroll.service.ts`, `packages/shared/src/index.ts` | `@Min(0)`/`@Max(...)` + anti `NaN`/`Infinity`, strip field employer-controlled pada self-update, `$transaction` + conditional update + re-validasi `proposedData` di HR approval, timezone cutoff 16–15 & on-call. |
| **Tickets** | `apps/api/src/tickets/tickets.service.ts` | `transition()` atomik + `{ increment }`, cegah double-mutation di `update()`, sync status equipment lama, blokir mutasi tiket `CLOSED`/`CANCELLED`, tolak `endedAt <= startedAt`. |
| **Frontend & Docs** | `apps/web/src/app/login/page.tsx`, `apps/web/src/app/employees/page.tsx`, `docs/DEPLOYMENT.md`, `docs/AUDIT_END_TO_END_AND_BENCHMARK.md` | Sembunyikan kredensial default `ChangeMe123!` & autofill di produksi, perbarui panduan deployment Debian 12 + checklist staging. |

### P1 — Stabilitas & Akurasi Bisnis
1. Tegakkan `RosterPeriod.isClosed` di seluruh write endpoint dan rancang snapshot payroll run immutable.
2. Perbaiki bug KPI (`Math.min(days, 14)`, filter `departmentId`, alignment window, merge downtime, zero-denominator `null`) dan footer `0.00` di slip gaji cetak.
3. Hilangkan N+1 di `getHrSummary` & `listHrChangeRequests`; selaraskan batas periode 93/120 hari.
4. Implementasikan *single-flight* token refresh di `api.ts`, dynamic auth callback di `socket.ts`, dan `catch` + konfirmasi hapus di `/tickets/[id]`.
5. Buat baseline `prisma/migrations/` resmi, migrasikan kolom uang dari `Float` ke `Decimal`/`Int`, ubah `Cascade` historis ke `Restrict`, dan tambahkan index yang kurang.

### P2 — Hardening, Sinkronisasi Docs & Fitur Target
1. Pindahkan token ke `HttpOnly` cookie + proteksi CSRF + security headers di `next.config.ts`.
2. Tambahkan test otomatis untuk kalkulasi payroll (PPh 21 TER, BPJS, lembur, THR, shift malam) dan guard RBAC/IDOR.
3. Perbaiki `sw.js`, helper `csvCell` anti formula injection, double-submit guard, pagination, dan validasi query DTO.
4. **Perbarui `/docs`:** Sinkronkan `BLUEPRINT_EXISTING.md` dengan kondisi aktual, tambahkan **Segmen Payroll & Kompensasi** ke `FEATURE_BLUEPRINT.md`, dan perbarui checklist `DEPLOYMENT.md` & `UI_GUIDELINES.md`.
5. Lanjutkan fase fitur target yang belum dibangun (Segmen 1 Media, Segmen 2 Offline-First, Segmen 6 Push Notification, Segmen 7 Excel/PDF ber-chart, Segmen 8 Capacitor APK, Segmen 10 Sarana/P2H).
