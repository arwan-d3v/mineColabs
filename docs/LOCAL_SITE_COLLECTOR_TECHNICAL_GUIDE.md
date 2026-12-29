# MineColabs — Local Site Network Collector (Mini-VPS) Technical, Requirements & Installation Guide

**Dokumen Pendamping Resmi:** [`MINECOLABS_MASTER_BLUEPRINT_CHANGELOG_FORECAST.md`](./MINECOLABS_MASTER_BLUEPRINT_CHANGELOG_FORECAST.md)  
**Versi:** `2.2` · **Terakhir Diperbarui:** `2026-12-29`  
**Target Pembaca:** IT Infrastructure Site, Network Engineer, & Super Admin MineColabs

---

## 1. Gambaran Arsitektur (Outbound Push Only — Zero Inbound Port)

Modul **Site Network Infrastructure Monitoring** di MineColabs dirancang khusus untuk lingkungan site tambang atau kantor cabang yang berada di balik **NAT / Firewall korporat / ISP rumahan** tanpa perlu membuka *port forwarding* ke intranet site.

```mermaid
flowchart LR
    subgraph Intranet["Intranet Site Tambang / LAN Lokal (Private Network)"]
        RTR["Core Router / Gateway\n(SNMP / Ping-Only)"]
        SW["Managed Switch\n(SNMP + LLDP + FDB)"]
        AP["Access Point / Tower / Mesh\n(SNMP + Wireless MIB / Ping)"]
        CLI["Clients LAN & WLAN\n(FMS Tablet, PLC, CCTV, PC)"]

        subgraph Collector["Mini-Server / Laptop Local Site (Docker Compose)"]
            LNMS["LibreNMS + Dispatcher\n(MariaDB 10.11 + Redis 7)\nPoller SNMP / LLDP / ICMP"]
            BR["MineColabs Site Bridge\n(Node.js 20 Zero-Dependency)\nFast Push 15s / Full Sync 180s"]
        end

        CLI --> SW & AP
        RTR & SW & AP -->|ICMP · UDP/161 SNMP · LLDP| LNMS
        LNMS -->|HTTP Local :8000 REST API| BR
    end

    subgraph Public["MineColabs Cloud / Public Server (Cloudflare Tunnel)"]
        CF["Cloudflare Edge (HTTPS 443)"]
        API["NestJS API (/api/monitoring/ingest)\nHeader: x-agent-token"]
        DB[("PostgreSQL\nMonitoringSite · NetworkAsset · NetworkLink")]
        WEB["Next.js Interactive Map (/monitoring)\nTopology · Satellite · Terrain + Alerts"]
    end

    BR -- "Outbound HTTPS POST :443 ONLY\n(Tidak butuh port inbound / IP Publik)" --> CF
    CF --> API --> DB
    API -->|Socket.IO network-map| WEB
```

### Prinsip Keamanan Utama
- **Zero Inbound Ports di Site:** Firewall site cukup mengizinkan koneksi keluar (**Outbound HTTPS port 443**) ke domain API MineColabs (mis. `https://api.official-arwan.info`).
- **Timing-Safe Token Auth:** Setiap payload wajib membawa header `x-agent-token` yang diverifikasi menggunakan `crypto.timingSafeEqual` terhadap `MONITORING_AGENT_TOKEN` di server publik.
- **Heartbeat Watchdog (`> 120 detik`):** Jika listrik/internet site terputus dan tidak ada push > 120 detik, server otomatis menandai site **`Site Collector Disconnected`**, menyalakan banner merah di `/monitoring`, dan mengirim **CRITICAL Alert + Sound Notifier**.
- **Auto-Prune + Manual Link Preservation (v2.2):** Node yang dihapus di LibreNMS otomatis dibersihkan pada siklus `full sync` (180 detik), sementara **koordinat pin peta**, **label kustom**, dan **Link Manual (LAN / WLAN / MESH)** yang dibuat Admin di UI selalu dipertahankan.

---

## 2. Spesifikasi Kebutuhan (Hardware, OS & Jaringan)

### 2.1 Hardware & Sistem Operasi Collector Site

| Mode Operasi | Skala Perangkat | CPU Minimum | RAM Minimum | Disk Minimum | Sistem Operasi Didukung |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Mode A — Full LibreNMS + Bridge** *(Produksi Site / Lab)* | 5 – 150 node | 2 vCPU (x86_64) | **4 GB RAM** *(rekomendasi 8 GB)* | 30 GB SSD | Debian 12, Ubuntu 22.04/24.04 LTS, **Linux Mint 21/22**, Pop!\_OS |
| **Mode B — Local LAN Probe** *(Ringan Tanpa LibreNMS)* | 4 – 10 node | 1 vCPU (x86_64 / ARM64) | **512 MB RAM** | 2 GB | Linux Mint / Ubuntu / Debian / Raspberry Pi OS / macOS |
| **Mode C — Mining Simulator** *(Demo / Staging)* | 6 node simulasi | 1 vCPU | 256 MB RAM | 1 GB | OS apa saja dengan Node.js 20+ |

> **Catatan Hardware Lapangan:** Laptop bekas (Core i3/i5, RAM 8 GB, Linux Mint / Debian) atau Mini-PC industrial (Intel N100, RAM 8 GB, SSD 128 GB) dengan UPS kecil sudah sangat memadai sebagai **Local VPS / Mini-Server Collector** untuk 1 site tambang penuh.

### 2.2 Prasyarat Perangkat Lunak (Host Local Collector)
- **Docker Engine** (`>= 24.x`) & **Docker Compose v2 plugin** (`docker compose version`)
- **Node.js 20+** *(opsional, hanya jika ingin menjalankan `bridge.mjs` langsung di host tanpa container)*
- Paket diagnostik jaringan Linux: `ca-certificates`, `curl`, `iputils-ping`, `iproute2`, `snmp` (client), `snmpd` (jika ingin host collector ikut dipantau via SNMP)

### 2.3 Matriks Port & Firewall

| Arah | Protokol / Port | Sumber → Tujuan | Tujuan Penggunaan |
| :--- | :--- | :--- | :--- |
| **Outbound ke Internet** | `TCP 443 (HTTPS)` | Collector → `api.<domain-minecolabs>` | Push payload JSON `POST /api/monitoring/ingest` |
| **Internal LAN Site** | `ICMP (Ping)` | LibreNMS Container → Semua Perangkat Site | Cek status UP/DOWN, latency (`pingMs`), jitter, packet loss |
| **Internal LAN Site** | `UDP 161 (SNMP v2c/v3)` | LibreNMS Container → Router, Switch, AP, Server | Auto-discovery OS, hostname, LLDP links, FDB/ARP LAN clients, Wireless clients/signal |
| **Internal Admin Local** | `TCP 8000 (HTTP)` | Admin Laptop → `http://<IP-Collector>:8000` | Web UI LibreNMS lokal (setup awal, tambah device, buat API token) |
| **Inbound dari Internet** | **TIDAK ADA (0 Port)** | Internet → Site | **Diblokir total** — keamanan intranet site tetap terjaga |

---

## 3. Persiapan di Server Publik MineColabs (VPS / Pop!\_OS Host)

Pastikan hal berikut sudah aktif di server utama MineColabs sebelum menyalakan collector site:

1. **Generate & pasang `MONITORING_AGENT_TOKEN`** di `.env` root project MineColabs:
   ```bash
   openssl rand -hex 24
   ```
   Tambahkan ke `.env`:
   ```env
   MONITORING_AGENT_TOKEN=<hasil-openssl-rand-hex-24>
   ```
2. **Konfigurasi Cloudflare Tunnel (`minecolabs-vps`):**
   - Route #1: `minecolabs.<domain>` → `http://web:3000`
   - Route #2: `api.<domain>` → `http://api:4000`
   - Pastikan DNS record kedua subdomain adalah **`CNAME`** mengarah ke `<TUNNEL_ID>.cfargotunnel.com` dengan status **Proxied** (awan oranye), dan tidak ada record `A` lama yang bentrok.
3. **Jalankan stack produksi:**
   ```bash
   docker compose up -d --build
   curl -i https://api.<domain>/api/health
   ```
   Pastikan response mengembalikan `{"status":"ok","database":"connected",...}` (HTTP `200`).

---

## 4. Panduan Instalasi Step-by-Step di Local Site (Linux Mint / Ubuntu / Debian)

### Langkah 1 — Instal Paket Jaringan & Docker Engine

```bash
sudo apt update && sudo apt install -y ca-certificates curl iputils-ping iproute2 snmp

# Instal Docker Engine + Docker Compose v2 resmi
curl -fsSL https://get.docker.com | sudo sh

# Tambahkan user aktif ke grup docker agar tidak perlu sudo
sudo usermod -aG docker "$USER"

# Aktifkan grup docker di sesi terminal saat ini (atau logout-login ulang)
newgrp docker

# Verifikasi Docker siap
docker --version && docker compose version
```

### Langkah 2 — Siapkan Direktori Kerja Collector

Salin folder `scripts/librenms-bridge/` dari repository MineColabs (atau unduh langsung file pentingnya):

```bash
mkdir -p ~/minecolabs-collector && cd ~/minecolabs-collector

curl -fsSL https://raw.githubusercontent.com/arwan-d3v/mineColabs/main/scripts/librenms-bridge/bridge.mjs -o bridge.mjs
curl -fsSL https://raw.githubusercontent.com/arwan-d3v/mineColabs/main/scripts/librenms-bridge/docker-compose.librenms-full.yml -o docker-compose.librenms-full.yml
curl -fsSL https://raw.githubusercontent.com/arwan-d3v/mineColabs/main/scripts/librenms-bridge/docker-compose.collector.yml -o docker-compose.collector.yml
```

> **Peringatan:** Selalu unduh `bridge.mjs` via `curl` atau `git pull` (hindari *copy-paste* manual di editor terminal agar file tidak terpotong). Verifikasi sintaks sebelum jalan dengan `node --check bridge.mjs` (jika Node terpasang).

### Langkah 3 — Buat File `.env` Collector

Buat `.env` di dalam folder `~/minecolabs-collector` (ganti token dengan token yang **sama persis** dengan `MONITORING_AGENT_TOKEN` di server publik):

```bash
cat << 'EOF' > .env
# Pilihan mode: librenms | local-probe | simulate
COLLECTOR_MODE=librenms

# Endpoint Publik MineColabs API (wajib HTTPS 443)
MINECOLABS_API_URL=https://api.official-arwan.info
MONITORING_AGENT_TOKEN=GANTI_DENGAN_TOKEN_SERVER_PUBLIK

# Identitas Site (harus unik per lokasi tambang/cabang)
MONITORING_SITE_ID=site-utama-01
MONITORING_SITE_NAME="Site Tambang Utama"

# Interval Push Telemetry
FAST_PUSH_INTERVAL_SEC=15
FULL_SYNC_INTERVAL_SEC=180

# Koordinat Default Peta Site (digunakan jika perangkat belum punya koordinat)
SITE_BASE_LAT=0.6542
SITE_BASE_LNG=117.5521

# Konfigurasi LibreNMS Internal Docker (isi LIBRENMS_API_TOKEN pada Langkah 5)
LIBRENMS_URL=http://librenms:8000
LIBRENMS_API_TOKEN=
EOF

chmod 600 .env
```

---

### Langkah 4 — Jalankan Stack Docker Full LibreNMS (5 Container)

```bash
docker compose -f docker-compose.librenms-full.yml up -d
docker compose -f docker-compose.librenms-full.yml ps
```

Tunggu 30–60 detik hingga semua 5 container aktif:
1. `librenms-db` (`mariadb:10.11`, **Healthy**)
2. `librenms-redis` (`redis:7-alpine`)
3. `librenms` (`librenms/librenms:latest`, Web UI di `http://localhost:8000`)
4. `librenms-dispatcher` (Poller & Discovery otomatis SNMP/ICMP/LLDP)
5. `minecolabs-site-bridge` (`node:20-alpine`, push keluar ke MineColabs)

> **Catatan `APP_KEY`:** Anda **tidak perlu** menyalin Laravel `APP_KEY` LibreNMS ke `.env` bridge — `APP_KEY` internal LibreNMS sudah diatur otomatis di `docker-compose.librenms-full.yml`. Yang dibutuhkan bridge hanyalah **`LIBRENMS_API_TOKEN`** dari Langkah 5.

### Langkah 5 — Inisialisasi Web UI LibreNMS & Generate API Token

1. Buka browser di laptop collector → **`http://localhost:8000`**
2. Pada halaman wizard pertama kali, buat akun Admin LibreNMS (mis. `admin` + password kuat).
3. Masuk ke menu **Settings (ikon gear kanan atas) → API → API Settings → Create API Access Token**.
4. Salin token yang muncul, lalu simpan ke `.env`:
   ```bash
   sed -i 's|^LIBRENMS_API_TOKEN=.*|LIBRENMS_API_TOKEN=PASTE_TOKEN_LIBRENMS_DISINI|' .env
   ```
5. Restart container bridge & pantau log push:
   ```bash
   docker compose -f docker-compose.librenms-full.yml restart bridge
   docker logs -f minecolabs-site-bridge
   ```
   Tanda berhasil:
   ```text
   [OK] [bridge:librenms] Pushed syncType=full site=site-utama-01 nodes=3 -> {"ok":true,...}
   ```

---

## 5. Menambahkan Perangkat Jaringan ke LibreNMS (SNMP, Ping-Only, Wireless & Mesh)

> **Aturan Penting CLI LibreNMS:** Selalu jalankan `lnms` sebagai user `librenms` (`docker exec -u librenms librenms lnms ...`) — **jangan** sebagai `root`.

### 5.1 Aktifkan SNMP di Host Linux (Mint / Ubuntu / Debian Server)

```bash
sudo apt install -y snmpd

# Pastikan snmpd mendengarkan semua interface UDP 161 (bukan 127.0.0.1 saja)
sudo sed -i 's/^agent[Aa]ddress.*/agentaddress udp:161/' /etc/snmp/snmpd.conf
sudo grep -qi '^agentaddress' /etc/snmp/snmpd.conf || echo 'agentaddress udp:161' | sudo tee -a /etc/snmp/snmpd.conf

# Tambahkan read-only community string
sudo grep -q '^rocommunity minecolabs-ro' /etc/snmp/snmpd.conf || echo 'rocommunity minecolabs-ro' | sudo tee -a /etc/snmp/snmpd.conf

# Izinkan trafik UDP 161 dari container Docker (172.16.0.0/12) & subnet LAN site
sudo ufw allow from 172.16.0.0/12 to any port 161 proto udp
sudo ufw allow from 192.168.1.0/24 to any port 161 proto udp

sudo systemctl enable --now snmpd
sudo systemctl restart snmpd

# Uji tembak SNMP dari dalam container LibreNMS (ganti IP dengan IP host Anda)
docker exec -u librenms librenms snmpget -v2c -c minecolabs-ro 192.168.1.9 sysName.0
```

### 5.2 Aktifkan SNMP & LLDP di Perangkat Produksi Site

| Jenis Perangkat | Konfigurasi Yang Harus Diaktifkan | Data Yang Otomatis Terbaca di MineColabs |
| :--- | :--- | :--- |
| **MikroTik RouterOS** | `/snmp set enabled=yes` + `/snmp community add name=minecolabs-ro addresses=0.0.0.0/0` + `/ip neighbor discovery-settings set discover-interface-list=all` | Ping, Jitter, ARP/FDB **LAN Clients**, **WLAN Clients + Signal dBm**, & Link LLDP/MNDP |
| **Managed Switch** *(Cisco / TP-Link Omada / Ubiquiti / Ruijie)* | Enable SNMP v2c (`minecolabs-ro`) + Enable **LLDP** global & per port | Ping, Jitter, MAC Table / FDB **LAN Clients** per port, & Link kabel **`LAN`** otomatis |
| **Access Point / Tower / Radio PtP** *(Ubiquiti AirMAX/UniFi, Cambium, MikroTik Wireless)* | Enable SNMP v2c (`minecolabs-ro`) + LLDP/CDP | Ping, Jitter, Wireless Sensors (**WLAN Clients**, SSID, **Signal dBm**), & Link **`WLAN`** |
| **Mesh Backhaul / Node** *(UniFi Mesh, MikroTik WDS, TP-Link Deco)* | Enable SNMP jika ada; jika consumer Mesh tanpa SNMP, tambahkan sebagai **Ping-Only** lalu buat link **`MESH`** manual di `/monitoring` | Status UP/WARNING/DOWN + Ping/Jitter + garis ungu dot-dash **`MESH`** |
| **Modem ISP / Router Rumahan Tanpa SNMP** | Tambahkan sebagai **Ping-Only** (`--ping-only`) di LibreNMS + buat link manual di UI `/monitoring` | Status UP/WARNING/DOWN + Ping/Jitter real-time |

### 5.3 Perintah Menambah Perangkat & Paksa Polling di LibreNMS

```bash
# 1. Tambah perangkat ber-SNMP v2c (Router/Switch/AP/Server)
docker exec -u librenms librenms lnms device:add 192.168.1.9 --v2c -c minecolabs-ro

# 2. Tambah perangkat Ping-Only (Modem ISP / perangkat tanpa SNMP)
docker exec -u librenms librenms lnms device:add 192.168.1.1 --ping-only --display-name="Core Gateway Router"
docker exec -u librenms librenms lnms device:add 192.168.1.10 --ping-only --display-name="Server PopOS Public"

# 3. Hapus perangkat lama (akan otomatis ter-prune di peta MineColabs pada full sync)
docker exec -u librenms librenms lnms device:remove <ip-atau-hostname>

# 4. Paksa discovery, polling & ping segera (tanpa menunggu jadwal 5 menit)
docker exec -u librenms librenms lnms device:discover all
docker exec -u librenms librenms lnms device:poll all
docker exec -u librenms librenms php /opt/librenms/ping.php
```

### 5.4 Menata Peta, Tipe Perangkat & Link Manual (`LAN` / `WLAN` / `MESH`) di UI MineColabs

1. Login ke MineColabs (`https://minecolabs.<domain>/monitoring`) dengan akun **Foreman ke atas** (`monitoring:manage`).
2. **Pin Koordinat Peta:** Klik tombol **Pin** pada daftar perangkat di kanan, lalu klik posisi fisik perangkat pada layer **Satellite** atau **Topology**.
3. **Edit Identitas Perangkat:** Klik marker perangkat di peta → klik ikon **Pensil (Edit)** untuk mengubah nama tampil, area site, dan tipe perangkat (`ROUTER`, `SWITCH`, `AP`, `MESH`, `TOWER`, `REPEATER`).
4. **Buat Link Manual (`LAN` / `WLAN` / `MESH`):** Klik tombol **Kelola Link** di Sticky Action Bar → pilih *Dari Node*, *Ke Node*, tipe jalur (**LAN** = garis cyan solid, **WLAN** = garis biru putus-putus, **MESH** = garis ungu dot-dash), port, dan signal dBm opsional → klik **Simpan Link Topologi**. Link manual akan otomatis menyala Amber/Merah mengikuti status kesehatan node ujungnya dan tidak pernah terhapus oleh `full sync`.

---

## 6. Mode Alternatif Tanpa LibreNMS (`local-probe` & `simulate`)

Jika Anda hanya ingin memantau jaringan kecil / rumah / kantor cabang sementara tanpa menjalankan database LibreNMS:

```bash
# Ubah COLLECTOR_MODE=local-probe di .env, lalu jalankan 1 container ringan (~40 MB RAM):
docker compose -f docker-compose.collector.yml up -d
docker logs -f minecolabs-site-bridge
```

Untuk demo atau simulasi skenario node **DOWN** (menguji **CRITICAL Alert + Sound Notifier + Map-to-Ticket**):
```bash
node bridge.mjs --mode=simulate --once --down-node=103
```

---

## 7. Pemeliharaan & Upgrade `bridge.mjs` di Site

Setiap kali ada pembaruan pada `bridge.mjs` di repository (mis. upgrade v2.2 Auto-Prune + Wireless/LAN/WLAN breakdown), jalankan 2 baris ini di folder collector site:

```bash
curl -fsSL https://raw.githubusercontent.com/arwan-d3v/mineColabs/main/scripts/librenms-bridge/bridge.mjs -o bridge.mjs
docker compose -f docker-compose.librenms-full.yml restart bridge
docker logs -f --tail 30 minecolabs-site-bridge
```

---

## 8. Troubleshooting Playbook (Berdasarkan Kasus Nyata)

| Gejala / Pesan Error | Akar Masalah | Solusi Pasti |
| :--- | :--- | :--- |
| `permission denied while trying to connect to the docker API at unix:///var/run/docker.sock` | User baru ditambahkan ke grup `docker` namun shell lama belum reload grup | Jalankan `newgrp docker` di terminal tersebut (atau logout/login ulang). |
| `Error: lnms must not run as root.` | Menjalankan `docker exec librenms lnms ...` tanpa `-u librenms` | Selalu pakai `docker exec -u librenms librenms lnms ...`. |
| `No devices match the given device specification` saat `device:poll alL` | Argumen `all` bersifat case-sensitive (harus huruf kecil semua) | Gunakan `lnms device:poll all` (huruf kecil). |
| Device online tapi status di LibreNMS `status: 0, status_reason: "snmp"` | Perangkat ditambahkan dalam mode SNMP namun tidak mengaktifkan SNMP / firewall memblokir UDP 161 | Untuk router tanpa SNMP, hapus lalu tambahkan ulang dengan flag **`--ping-only`**. Untuk host Linux ber-SNMP, pastikan `agentaddress udp:161` & `sudo ufw allow from 172.16.0.0/12 to any port 161 proto udp`. |
| `Job for snmpd.service failed` setelah edit `/etc/snmp/snmpd.conf` | Ada 2 baris `agentAddress` dan `agentaddress` sekaligus (bentrok case-sensitive) | Jalankan `sudo sed -i '/^agent[Aa]ddress/d' /etc/snmp/snmpd.conf && echo 'agentaddress udp:161' \| sudo tee -a /etc/snmp/snmpd.conf && sudo systemctl restart snmpd`. |
| `SyntaxError: Unexpected end of input` di `bridge.mjs` | File `bridge.mjs` terpotong saat copy-paste manual | Unduh ulang utuh memakai `curl -fsSL ... -o bridge.mjs` lalu `restart bridge`. |
| Muncul node ganda (merah lama + cyan baru) setelah `device:remove` & `device:add` | LibreNMS memberi `device_id` baru pada perangkat yang ditambahkan ulang | Otomatis bersih oleh **v2.2 Auto-Prune** pada `full sync` berikutnya (atau restart container `bridge` untuk memicu `full sync` instan; atau klik ikon **Trash** di popup node). |
| `HTTP 401 Invalid monitoring agent token` di log bridge | `MONITORING_AGENT_TOKEN` di `.env` site tidak sama dengan server publik | Samakan token di kedua `.env`, pastikan tidak ada spasi/newline tambahan, lalu restart `bridge`. |

---

## 9. Checklist Verifikasi End-to-End (Go-Live Site Collector)

- [ ] `docker compose -f docker-compose.librenms-full.yml ps` menunjukkan 5 container `Up` (`librenms-db` Healthy).
- [ ] `docker logs --tail 20 minecolabs-site-bridge` menampilkan `[OK] [bridge:librenms] Pushed syncType=full ... {"ok":true,...}`.
- [ ] Halaman `/monitoring` di MineColabs menampilkan badge hijau **`Collector Online`** untuk site baru.
- [ ] Seluruh perangkat tampil status **UP (Cyan)** dengan angka **Ping (ms)** & **Jitter (ms)** aktual.
- [ ] Koordinat pin perangkat sudah ditempatkan di layer **Satellite** / **Topology** & link **LAN / WLAN / MESH** terhubung rapi.
- [ ] Simulasi mematikan 1 node atau memutus bridge > 120 detik memicu **CRITICAL Alert + Sound Notifier** dan tombol **Buat Tiket Gangguan** terbuka dengan data perangkat terisi otomatis.
