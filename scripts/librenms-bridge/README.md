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

### 3. Produksi On-Premise Site (LibreNMS Headless)
1. Salin `.env.example` menjadi `.env` di folder ini.
2. Isi `COLLECTOR_MODE=librenms`, `LIBRENMS_URL`, `LIBRENMS_API_TOKEN`, `MINECOLABS_API_URL` (mis. `https://minecolabs.official-arwan.info`), dan `MONITORING_AGENT_TOKEN`.
3. Jalankan langsung atau via Docker:
```bash
node scripts/librenms-bridge/bridge.mjs --mode=librenms
# atau via Docker:
docker compose -f scripts/librenms-bridge/docker-compose.collector.yml up -d
```
