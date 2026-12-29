# MineColabs On-Premise Network Bridge (`scripts/librenms-bridge`)

Bridge ringan berbasis **Node.js 20+ zero-dependency** (tidak perlu `npm install`) untuk mengirim data monitoring jaringan site ke MineColabs lewat **Outbound HTTPS Push** (`POST /api/monitoring/ingest` + `x-agent-token`) tanpa membuka port inbound ke jaringan lokal.

## 3 Mode Operasi

### 1. Uji Langsung dari Laptop (Jaringan Wi-Fi / LAN Rumah — Tanpa LibreNMS)
Memindai gateway router rumah, perangkat aktif di LAN/ARP table laptop, dan uplink internet (`1.1.1.1` & `8.8.8.8`) secara nyata:
```bash
node scripts/librenms-bridge/bridge.mjs --mode=local-probe
```
*(Tambahkan `--once` jika hanya ingin 1 kali push untuk tes cepat.)*

### 2. Simulasi Topologi Site Tambang (6 Node + LLDP Links)
Untuk demo peta Topology / Satellite / Terrain, atau menguji alarm **CRITICAL + Sound Notifier** dengan mensimulasikan 1 node mati (`--down-node=103`):
```bash
node scripts/librenms-bridge/bridge.mjs --mode=simulate
# Uji alarm CRITICAL pada Repeater Hauling KM 5 (ID 103):
node scripts/librenms-bridge/bridge.mjs --mode=simulate --down-node=103 --once
```

### 3. Produksi On-Premise Site / Laptop Linux Mint (LibreNMS Full Docker Stack)
Menjalankan **MariaDB + Redis + LibreNMS + Dispatcher Poller + Bridge** dalam 1 stack siap pakai:

1. Salin `.env.example` menjadi `.env` di folder ini dan isi:
   ```env
   COLLECTOR_MODE=librenms
   MINECOLABS_API_URL=https://api.official-arwan.info
   MONITORING_AGENT_TOKEN=<token-sama-dengan-server-minecolabs>
   MONITORING_SITE_ID=site-mint-librenms
   MONITORING_SITE_NAME="Site LibreNMS Mint"
   LIBRENMS_URL=http://librenms:8000
   LIBRENMS_API_TOKEN=
   ```
2. Jalankan stack penuh LibreNMS di Linux Mint:
   ```bash
   docker compose -f docker-compose.librenms-full.yml up -d
   ```
3. Buka **`http://localhost:8000`** di browser Linux Mint → selesaikan wizard pembuatan akun admin LibreNMS.
4. Tambahkan perangkat LAN nyata di **Devices → Add Device**:
   - Router / MikroTik / Switch / AP (SNMP v2c atau *Force Add / Ping-Only*).
   - *(Tips Uji SNMP Nyata di Laptop Mint / Pop!\_OS)*: pasang `sudo apt install -y snmpd` lalu daftarkan IP laptop ke LibreNMS.
5. Buat token API LibreNMS: **Settings (ikon gear) → API → API Settings → Create API Token**.
6. Tempel token tersebut ke `LIBRENMS_API_TOKEN=...` di `.env`, lalu restart container bridge:
   ```bash
   docker compose -f docker-compose.librenms-full.yml restart bridge
   docker logs -f minecolabs-site-bridge
   ```
   Data nyata dari LibreNMS langsung mengalir ke **`https://minecolabs.official-arwan.info/monitoring`**!
