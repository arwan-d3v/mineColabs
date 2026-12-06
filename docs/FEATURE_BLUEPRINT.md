# MineColabs — Blueprint Summary Fitur Target (Segmen & Sub-Segmen)

Dokumen ini merangkum seluruh kebutuhan fungsional target **MineColabs** hasil pendalaman ke dalam **10 Segmen Fungsional** beserta sub-segmen penjelasan teknis, dampak model data, dan peta fase implementasi.

---

## Arsitektur Target Terintegrasi

```mermaid
flowchart TD
    subgraph Clients["Multi-Platform Clients"]
        Desk["Desktop Browser (Web + Web Push)"]
        PWA["Mobile PWA (iOS / Android + IndexedDB)"]
        APK["Android Native APK (Capacitor: Camera · GPS · FCM · Offline DB)"]
    end

    subgraph Sync["Offline & Sync Layer (Client)"]
        IDB[("IndexedDB Outbox & Master Cache")]
    end

    subgraph Edge["Cloudflare Edge"]
        CF["Cloudflare DNS · HTTPS · Tunnel · Proxied WS · Optional Access"]
    end

    subgraph Core["MineColabs Backend (NestJS — Port 4000)"]
        Auth["Auth & Granular RBAC"]
        Emp["Employment · Roster/Shift · Attendance · On-Call · Training"]
        Master["Master Data Engine"]
        Fleet["Fleet / Sarana · Prestart (P2H) · Defect Report"]
        Ticket["Ticket & Approval State Machine"]
        Media["Media Pipeline (HEIC->JPEG/WebP, PDF Validation)"]
        Notif["Notification Dispatcher (WS · Web Push · FCM)"]
        KPI["KPI Analytics (MTTR · MTBF · Tech Productivity)"]
        Export["Report Export Engine (ExcelJS · PDF + Charts)"]
    end

    subgraph Storage["Data & Object Storage"]
        PG[("PostgreSQL 16 (Private)")]
        Obj[("Object Storage (MinIO / Cloudflare R2 / Local Volume)")]
    end

    Desk & PWA & APK <--> IDB
    IDB <-->|HTTPS / WSS| CF
    CF <--> Core
    Core <--> PG
    Media & Export <--> Obj
```

---

## Segmen 1 — Manajemen Lampiran Media & Dokumen Lapangan
- **1.1 Dukungan Format & Validasi Keamanan File:** Foto (`JPG`, `PNG`, `HEIC/HEIF`) dan dokumen (`PDF`) dengan validasi *magic bytes*, batas ukuran, dan sanitasi nama file.
- **1.2 Pipeline Konversi & Optimasi Media:** Konversi otomatis `HEIC/HEIF` ke `JPEG/WebP` untuk preview lintas browser + pembuatan thumbnail ringan agar cepat dimuat di sinyal lapangan.
- **1.3 Kategori Lampiran & Metadata Lapangan:** Label `BEFORE`, `PROGRESS`, `AFTER`, `DOCUMENT`, lengkap dengan uploader, timestamp, dan koordinat GPS geotag.
- **1.4 Strategi Penyimpanan (Storage Abstraction):** Abstraksi S3-compatible (volume lokal VPS atau Cloudflare R2 / MinIO / S3) dengan akses *signed URL* berbatas waktu.

## Segmen 2 — Offline-First (IndexedDB) & Auto-Sync Engine
- **2.1 Local Read Cache (IndexedDB):** Cache snapshot Master Data aktif dan tiket aktif agar aplikasi tetap bisa dibuka dan diisi di area *blank spot*.
- **2.2 Offline Outbox Queue:** Antrean mutasi (buat tiket, update progress, komentar, dan `Blob` lampiran foto/PDF) dengan `clientMutationId` (UUID idempotency key) untuk mencegah duplikasi.
- **2.3 Auto-Sync & Resolusi Konflik:** Sinkronisasi otomatis saat koneksi pulih (event `online` / Capacitor Network) dengan *exponential backoff* dan *optimistic locking* (`version`/`updatedAt`).

## Segmen 3 — Sistem Ticketing, Job Queue, Outstanding, Hold States & Print Form Work Order
- **3.1 State Machine Lengkap Terkunci di Backend:** `QUEUED` → `WAITING_PERMIT` / `IN_PROGRESS` ↔ `WAITING_PART` → `PENDING_APPROVAL` → `APPROVED` → `CLOSED`, ditambah jalur `PENDING_APPROVAL` → `REWORK_REQUIRED` → `IN_PROGRESS`; perpindahan ke status hold (`WAITING_PART` / `WAITING_PERMIT`) mewajibkan alasan/nomor izin/ETA barang.
- **3.2 Job Queue & Outstanding Board:** Antrean kerja terprioritas (`QUEUED`) berdasarkan prioritas, SLA, dan kesiapan shift; tampilan **Outstanding Jobs** memantau seluruh pekerjaan belum tuntas, *overdue*, *aging*, dan *shift carry-over*.
- **3.3 Detail Eksekusi (Material, Man Power & Work Done):**
  - `TicketMaterial`: daftar kode part, nama material, qty diminta vs terpakai, satuan, no. MR/PR/gudang, status (`REQUESTED`/`WAITING_PART`/`ISSUED`/`USED`).
  - `TicketManpower`: multi-teknisi per tiket terhubung ke `Employee`, peran, jam mulai/selesai, dan total **Man-Hours** (langsung masuk ke perhitungan Wrench Time KPI).
  - `TicketWorkDone`: rincian langkah pekerjaan selesai, *root cause*, tindakan perbaikan, dan hasil uji/inspeksi.
- **3.4 Approval & Reject/Rework:** Pra-syarat opsional (Work Done + Man Power + foto `AFTER`) sebelum submit; Supervisor dapat Approve atau Reject/Rework dengan alasan wajib, tercatat penuh di `AuditLog`.
- **3.5 Print Form Ticketing / Work Order Sheet:** Layout cetak A4 (`/tickets/[id]/print`) & export PDF lengkap berisi Header + QR Code tiket, Detail Pekerjaan & status permit/hold, Tabel **List Material**, Tabel **Man Power**, bagian **Work Done**, dan **Blok Tanda Tangan** pengesahan.
- **3.6 Timestamp Siklus & Hold History:** `TicketStatusHistory` memisahkan **Active Repair Time** vs **Hold Time (`WAITING_PART` & `WAITING_PERMIT`)** agar kalkulasi MTTR tetap akurat dan adil.

## Segmen 4 — Master Data sebagai Entitas Unik
- **4.1 Entitas Utama:** `Site/Location` (`code` unik, hierarki), `Equipment/Unit Asset` (`assetCode` unik, tipe, serial, status `RUNNING/BREAKDOWN/MAINTENANCE`), `TicketCategory/FailureMode` (`BREAKDOWN`, `PREVENTIVE`, `SAFETY`), `Department/Team`, `Material/Sparepart Catalog` (`partNumber` unik, satuan), dan `Shift`.
- **4.2 Integritas Data:** Menerapkan *soft-archive* (`isActive`) agar histori tiket dan perhitungan KPI historis tidak pernah rusak.

## Segmen 5 — Halaman Admin Lengkap & RBAC Granular
- **5.1 RBAC Permission Matrix:** Role dinamis berbasis izin granular (`ticket:create`, `ticket:assign`, `ticket:approve`, `ticket:close`, `master:manage`, `user:manage`, `role:manage`, `kpi:export`, `audit:read`) yang mendukung role tambahan (`SUPER_ADMIN`, `ADMIN`, `SUPERVISOR`, `TECHNICIAN`, `HSE_OFFICER`, `PLANNER`, `VIEWER`).
- **5.2 Panel Admin (`/admin`):** Manajemen User & sesi aktif, matriks Role & Permission, konsol CRUD + import CSV Master Data, serta pengaturan SLA & keamanan sistem.

## Segmen 6 — Sistem Notifikasi Multi-Platform (APK, PWA & Desktop)
- **6.1 Tiga Kanal Terpadu:** In-App Notification Center (Socket.IO), Web Push API + VAPID (Desktop & PWA), serta Firebase Cloud Messaging / FCM (Android Native APK).
- **6.2 Trigger & Registry Perangkat:** Peringatan tiket `CRITICAL`, penugasan, antrean `PENDING_APPROVAL`, hasil approve/reject, mention komentar, dan peringatan SLA; manajemen `PushSubscription` per perangkat.

## Segmen 7 — KPI Performa (MTTR, MTBF) & Export Excel/PDF Ber-Chart
- **7.1 Kalkulasi KPI:**
  - **MTTR:** Rata-rata waktu perbaikan (`repairedAt - breakdownStartedAt`).
  - **MTBF:** Rata-rata waktu operasi antar kejadian `BREAKDOWN` per entitas unik **Equipment/Unit**.
  - **Metrik Pendukung:** Availability Rate (`MTBF / (MTBF + MTTR)`), Total Downtime, Top Bad-Actor Equipment, Pareto Failure Mode, SLA Compliance %.
- **7.2 Dashboard Analitik (`/analytics`):** Filter periode/Site/Departemen/Equipment dengan grafik tren interaktif.
- **7.3 Export Ber-Chart:** Export **Excel (`.xlsx`)** multi-sheet lengkap dengan chart tersemat, serta **PDF (`.pdf`)** berformat laporan eksekutif/shift lengkap dengan grafik chart beresolusi tinggi dan blok tanda tangan.

## Segmen 8 — Aplikasi Android Native APK (Kamera, GPS & Hardware Access)
- **8.1 Arsitektur Capacitor (`apps/mobile`):** Membungkus UI React/Next.js menjadi Android APK native dari satu basis kode.
- **8.2 Plugin Native:** Kamera (`@capacitor/camera`), GPS satelit offline (`@capacitor/geolocation`), deteksi jaringan (`@capacitor/network`), filesystem/file picker (`@capacitor/filesystem`), push notification FCM (`@capacitor/push-notifications`), dan opsional secure token storage.

## Segmen 9 — Employment Management, Roster/Siklus Shift, On-Call, Training & KPI Produktivitas Teknisi
- **9.1 Profil Karyawan & Struktur Organisasi:** Entitas `Employee` (NIK/Badge unik, kontak darurat, status kerja, relasi 1-to-1 opsional ke akun login `User`), hierarki `Department` → `Section/Crew` → `Position`, serta relasi atasan langsung (`supervisorId`) untuk Org Chart & auto-routing approval.
- **9.2 Shift Kerja, Siklus Shift & Siklus Cuti Individual:** `ShiftTemplate` (jam masuk, jam pulang, istirahat, flag `isOvernight`), `WorkPattern` fleksibel per individu (`5:2`, `6:1`, rotasi siang/malam, siklus cuti roster mis. `6:2`/`4:1`/`21:7`) dengan `effectiveStartDate` + `cycleOffsetDays` agar hari libur tiap karyawan bisa berbeda, plus `LeaveRequest` & `ScheduleOverride` (tukar shift/izin/sakit).
- **9.3 Jam Masuk, Jam Pulang & Manajemen On-Call:** `AttendanceLog` (clock-in/out aktual vs jadwal shift, late/overtime, GPS geofence & antrean offline IndexedDB) serta `OnCallSchedule` & `OnCallCallout` (penjadwalan standby di luar shift, routing notifikasi tiket `CRITICAL`, log waktu respon & durasi penanganan).
- **9.4 Manajemen Training, Kompetensi & Sertifikasi:** `TrainingCatalog` (HSE/Mine Permit/LOTO & teknis OEM, masa berlaku), `EmployeeTrainingRecord` (hasil, nomor & lampiran PDF/foto sertifikat, `expiresAt`), Skill Matrix, dan peringatan otomatis H-60/H-30/H-7 sebelum kedaluwarsa.
- **9.5 KPI Produktivitas Teknisi:** Utilization/Wrench Time Rate (jam tiket vs jam hadir shift), Ticket Throughput berbobot prioritas, First-Time Fix Rate (lolos approval tanpa rework), Response Time & MTTR individu, SLA Compliance %, disiplin kehadiran & on-call, serta kepatuhan training aktif — terintegrasi ke `/analytics` dan Export Excel/PDF ber-chart.

## Segmen 10 — Modul Sarana / Kendaraan (Fleet, Prestart Items / P2H & Laporan Kerusakan)
- **10.1 Master Data Sarana (`Vehicle`):** Nomor lambung unik (`hullNumber`, mis. `LV-012`), nomor polisi, jenis sarana (`LV_4X4`, `BUS`, `MANHAUL`, `FUEL_TRUCK`, `AMBULANCE`, dll.), KM/HM terakhir, status operasional (`READY`, `RESTRICTED_MINOR`, `GROUNDED_DO_NOT_OPERATE`, `UNDER_REPAIR`), serta masa berlaku dokumen (STNK, KIR, Asuransi, Commissioning) dengan notifikasi kedaluwarsa.
- **10.2 Template Prestart Items / P2H (`PrestartTemplate` & `PrestartItem`):** Checklist fleksibel per jenis sarana dengan pengelompokan bobot risiko (`CRITICAL_NO_GO` untuk rem/kemudi/ban/lampu/seatbelt/APAR/radio, `MAJOR` mekanikal & fluida, `MINOR` kelengkapan kabin) dan opsi status `OK` / `DEFECT` / `N/A`.
- **10.3 Eksekusi Prestart / P2H Harian (`PrestartInspection`):** Pengisian awal shift (mendukung offline IndexedDB & Android APK, input KM/HM, GPS, foto bukti, cek SIMPER aktif dari Segmen 9) dengan **Safety Interlock**: jika ada item `CRITICAL_NO_GO` gagal, sarana otomatis berstatus `GROUNDED_DO_NOT_OPERATE` dan mengirim alert ke Supervisor/Workshop/HSE.
- **10.4 Laporan Kerusakan Sarana (`VehicleDefectReport`) & Auto-Integrasi Work Order:** Mendukung pelaporan otomatis dari temuan P2H maupun laporan kerusakan mendadak di jalan (beserta GPS & foto); terhubung langsung untuk membentuk **Tiket / Work Order** di Segmen 3, dan memulihkan status sarana ke `READY` setelah perbaikan `APPROVED`/`CLOSED` (serta otomatis masuk ke MTTR/MTBF & Fleet Availability).
- **10.5 Monitoring Kepatuhan P2H & Form Cetak:** Dashboard kepatuhan P2H harian per shift/unit, riwayat servis sarana, serta **Print Form P2H & Laporan Kerusakan (A4 / PDF)** lengkap dengan tanda tangan Pengemudi & Pengawas.

---

## Urutan Fase Implementasi
1. **Fase 1 — Fondasi Organisasi, Data & Ticketing WO:** Employment & Struktural, Master Data unik (termasuk Material Catalog), RBAC granular, Halaman Admin lengkap, Job Queue / Outstanding / Hold States (`WAITING_PERMIT`, `WAITING_PART`, `PENDING_APPROVAL`, `REWORK_REQUIRED`), rincian Material/Man Power/Work Done, dan Print Form Work Order.
2. **Fase 2 — Roster Shift/Cuti, On-Call, Training & Sarana/P2H:** Siklus shift (`5:2`, `6:1`, rotasi) & siklus cuti per individu, jam masuk/pulang, jadwal & callout on-call, Training Matrix & expiry alert, serta Master Sarana, Prestart (P2H) & Laporan Kerusakan terintegrasi ke Work Order.
3. **Fase 3 — Media Lapangan & Offline-First:** Upload JPG/PNG/HEIC/PDF, konversi server-side, IndexedDB cache + outbox queue + auto-sync (untuk Tiket, Attendance, dan P2H).
4. **Fase 4 — KPI, Laporan, Notifikasi & Android APK:** Dashboard MTTR/MTBF + Fleet & Tech Productivity KPI, Export Excel & PDF ber-chart, In-App/Web Push/FCM, serta Capacitor Android APK (Kamera + GPS native).
