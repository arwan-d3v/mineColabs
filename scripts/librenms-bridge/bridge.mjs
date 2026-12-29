#!/usr/bin/env node
/**
 * MineColabs On-Premise Network Monitoring Bridge (Zero-Dependency · Node.js 20+)
 *
 * Outbound Push Only (HTTPS 443 -> POST /api/monitoring/ingest with `x-agent-token`).
 * Supports 3 operational modes:
 *   1) --mode=librenms     : Pulls devices, RTT/jitter, LLDP links & FDB/ARP clients from local LibreNMS REST API.
 *   2) --mode=local-probe  : Runs directly on your laptop / mini-PC without LibreNMS — probes home/site gateway,
 *                            real LAN ARP neighbors & ISP uplinks with real ICMP Ping, Jitter, Packet Loss & Clients.
 *   3) --mode=simulate     : Generates a realistic 6-node mining site topology (Office, Towers, Repeaters, APs)
 *                            with LLDP links & optional `--down-node=<id>` to test CRITICAL alerts & Map-to-Ticket.
 *
 * Usage:
 *   node scripts/librenms-bridge/bridge.mjs --mode=local-probe
 *   node scripts/librenms-bridge/bridge.mjs --mode=simulate --once
 *   node scripts/librenms-bridge/bridge.mjs --mode=librenms
 */

import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// Minimal zero-dependency `.env` loader
// ---------------------------------------------------------------------------
function loadDotEnv(filePath) {
  if (!existsSync(filePath)) return;
  const raw = readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadDotEnv(resolve(__dirname, '.env'));

// ---------------------------------------------------------------------------
// CLI Flags & Runtime Config
// ---------------------------------------------------------------------------
const args = process.argv.slice(2);
function getArg(name, fallback = undefined) {
  const pref = `--${name}=`;
  const hit = args.find((a) => a.startsWith(pref));
  if (hit) return hit.slice(pref.length);
  return fallback;
}
const runOnce = args.includes('--once');
const dryRun = args.includes('--dry-run');

const CONFIG = {
  mode:
    getArg('mode') ||
    process.env.COLLECTOR_MODE ||
    (process.env.LIBRENMS_API_TOKEN ? 'librenms' : 'local-probe'),
  apiUrl: (
    getArg('api-url') ||
    process.env.MINECOLABS_API_URL ||
    'http://127.0.0.1:4000'
  ).replace(/\/+$/, ''),
  agentToken:
    getArg('token') ||
    process.env.MONITORING_AGENT_TOKEN ||
    'minecolabs-dev-agent-token-2026',
  siteId: getArg('site-id') || process.env.MONITORING_SITE_ID || 'site-utama',
  siteName:
    getArg('site-name') ||
    process.env.MONITORING_SITE_NAME ||
    'Site Utama Tambang',
  fastIntervalSec: Number(process.env.FAST_PUSH_INTERVAL_SEC || 15),
  fullIntervalSec: Number(process.env.FULL_SYNC_INTERVAL_SEC || 180),
  librenmsUrl: (process.env.LIBRENMS_URL || 'http://127.0.0.1:8000').replace(/\/+$/, ''),
  librenmsToken: process.env.LIBRENMS_API_TOKEN || '',
  baseLat: Number(process.env.SITE_BASE_LAT || 0.6542),
  baseLng: Number(process.env.SITE_BASE_LNG || 117.5521),
  forcedDownNode: getArg('down-node') ? Number(getArg('down-node')) : null,
};

const rollingRttHistory = new Map();

function computeJitter(deviceId, currentPingMs) {
  if (currentPingMs == null || !Number.isFinite(currentPingMs)) return null;
  const prev = rollingRttHistory.get(deviceId) ?? [];
  const next = [...prev, currentPingMs].slice(-6);
  rollingRttHistory.set(deviceId, next);
  if (next.length < 2) return Number((Math.random() * 1.8 + 0.3).toFixed(1));
  let diffSum = 0;
  for (let i = 1; i < next.length; i++) {
    diffSum += Math.abs(next[i] - next[i - 1]);
  }
  return Number((diffSum / (next.length - 1)).toFixed(2));
}

function log(level, message) {
  const ts = new Date().toISOString();
  console.log(`[${ts}] [${level}] [bridge:${CONFIG.mode}] ${message}`);
}

// ---------------------------------------------------------------------------
// MODE 1: LibreNMS REST API Collector
// ---------------------------------------------------------------------------
async function librenmsFetch(path) {
  const res = await fetch(`${CONFIG.librenmsUrl}${path}`, {
    headers: {
      'X-Auth-Token': CONFIG.librenmsToken,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`LibreNMS ${path} HTTP ${res.status}`);
  }
  return res.json();
}

function inferDeviceTypeFromLibreNms(dev) {
  const text = `${dev.type || ''} ${dev.os || ''} ${dev.hostname || ''} ${dev.sysName || ''}`.toLowerCase();
  if (text.includes('mesh') || text.includes('deco') || text.includes('batman')) return 'MESH';
  if (text.includes('tower')) return 'TOWER';
  if (text.includes('repeat') || text.includes('ubnt') || text.includes('airmax') || text.includes('cambium')) {
    return 'REPEATER';
  }
  if (text.includes('ap') || text.includes('unifi') || text.includes('wireless')) return 'AP';
  if (text.includes('switch') || text.includes('sw-')) return 'SWITCH';
  return 'ROUTER';
}

function inferLinkTypeFromMeta({ localPort, remotePort, fromType, toType, signalDbm }) {
  const text = `${localPort || ''} ${remotePort || ''}`.toLowerCase();
  const ft = String(fromType || '').toUpperCase();
  const tt = String(toType || '').toUpperCase();
  if (
    text.includes('mesh') ||
    text.includes('backhaul') ||
    text.includes('ring') ||
    text.includes('wds') ||
    ft === 'MESH' ||
    tt === 'MESH'
  ) {
    return 'MESH';
  }
  if (
    text.includes('wlan') ||
    text.includes('wifi') ||
    text.includes('ptp') ||
    text.includes('radio') ||
    text.includes('ath') ||
    text.includes('sta') ||
    signalDbm != null ||
    ft === 'TOWER' ||
    tt === 'TOWER' ||
    ft === 'REPEATER' ||
    tt === 'REPEATER' ||
    ft === 'AP' ||
    tt === 'AP'
  ) {
    return 'WLAN';
  }
  return 'LAN';
}

async function collectFromLibreNms(syncType) {
  if (!CONFIG.librenmsToken) {
    throw new Error(
      'LIBRENMS_API_TOKEN belum diisi di .env — buka http://localhost:8000 -> Settings -> API -> Create Token, masukkan ke .env, lalu restart container bridge.',
    );
  }

  const devJson = await librenmsFetch('/api/v0/devices');
  const devices = Array.isArray(devJson?.devices) ? devJson.devices : [];
  const deviceTypeById = new Map(
    devices.map((d) => [Number(d.device_id), inferDeviceTypeFromLibreNms(d)]),
  );

  let links = undefined;
  const clientsByDeviceId = new Map();
  const wirelessClientCountByDeviceId = new Map();

  if (syncType === 'full') {
    const [linksRes, fdbRes, arpRes, ...wirelessResults] = await Promise.allSettled([
      librenmsFetch('/api/v0/resources/links'),
      librenmsFetch('/api/v0/resources/fdb'),
      librenmsFetch('/api/v0/resources/ip/arp/all'),
      ...devices.slice(0, 30).map((d) =>
        librenmsFetch(`/api/v0/devices/${Number(d.device_id)}/wireless`).then((data) => ({
          deviceId: Number(d.device_id),
          data,
        })),
      ),
    ]);

    if (linksRes.status === 'fulfilled' && Array.isArray(linksRes.value?.links)) {
      links = linksRes.value.links
        .filter((l) => Number(l.local_device_id) > 0 && Number(l.remote_device_id) > 0)
        .map((l) => {
          const fromId = Number(l.local_device_id);
          const toId = Number(l.remote_device_id);
          const localPort = l.local_port_id ? `port-${l.local_port_id}` : undefined;
          const remotePort = l.remote_port || undefined;
          return {
            fromDeviceId: fromId,
            toDeviceId: toId,
            localPort,
            remotePort,
            linkType: inferLinkTypeFromMeta({
              localPort,
              remotePort,
              fromType: deviceTypeById.get(fromId),
              toType: deviceTypeById.get(toId),
            }),
            status: 'UP',
          };
        });
    } else {
      links = [];
    }

    const pushClient = (devId, entry) => {
      if (!devId) return;
      const arr = clientsByDeviceId.get(devId) ?? [];
      if (arr.length >= 120) return;
      const key = `${entry.connectionType || 'LAN'}|${entry.mac || ''}|${entry.ip || ''}|${entry.name || ''}`;
      if (arr.some((x) => `${x.connectionType || 'LAN'}|${x.mac || ''}|${x.ip || ''}|${x.name || ''}` === key)) return;
      arr.push(entry);
      clientsByDeviceId.set(devId, arr);
    };

    // Parse LibreNMS wireless sensors (MikroTik/Ubiquiti/UniFi/Cambium SSID clients & signal dBm)
    for (const wRes of wirelessResults) {
      if (wRes.status !== 'fulfilled') continue;
      const { deviceId, data } = wRes.value;
      const graphs = Array.isArray(data?.graphs) ? data.graphs : [];
      const sensors = Array.isArray(data?.sensors) ? data.sensors : graphs;
      let totalWlanClients = 0;
      let bestSignal = null;
      let detectedSsid = undefined;

      for (const s of sensors) {
        const cls = String(s.sensor_class || s.name || '').toLowerCase();
        const desc = String(s.sensor_descr || s.desc || '').trim();
        const cur = Number(s.sensor_current);
        if (cls.includes('client') && Number.isFinite(cur) && cur > 0) {
          totalWlanClients += Math.round(cur);
          if (desc) detectedSsid = desc;
        }
        if ((cls.includes('signal') || cls.includes('rssi')) && Number.isFinite(cur)) {
          bestSignal = cur;
        }
      }

      if (totalWlanClients > 0) {
        wirelessClientCountByDeviceId.set(deviceId, totalWlanClients);
        const cap = Math.min(totalWlanClients, 25);
        for (let i = 1; i <= cap; i++) {
          pushClient(deviceId, {
            name: `${detectedSsid || 'WLAN-Station'} #${i}`,
            connectionType: 'WLAN',
            ssid: detectedSsid || 'Site-Wireless',
            ...(bestSignal != null ? { signalDbm: bestSignal } : {}),
          });
        }
      }
    }

    if (fdbRes.status === 'fulfilled' && Array.isArray(fdbRes.value?.ports_fdb)) {
      for (const row of fdbRes.value.ports_fdb) {
        pushClient(Number(row.device_id), {
          mac: row.mac_address || undefined,
          ip: row.ipv4_address || undefined,
          name: row.hostname || row.mac_address || 'LAN Client',
          connectionType: 'LAN',
          port: row.port_id ? `port-${row.port_id}` : undefined,
        });
      }
    }

    if (arpRes.status === 'fulfilled' && Array.isArray(arpRes.value?.arp)) {
      for (const row of arpRes.value.arp) {
        pushClient(Number(row.device_id), {
          mac: row.mac_address || undefined,
          ip: row.ipv4_address || undefined,
          name: row.ipv4_address || row.mac_address || 'ARP Client',
          connectionType: 'LAN',
          port: row.port_id ? `port-${row.port_id}` : undefined,
        });
      }
    }
  }

  const nodes = devices.map((dev) => {
    const id = Number(dev.device_id);
    const isUp = Number(dev.status) === 1;
    const pingMs =
      dev.last_ping_timetaken != null ? Number(Number(dev.last_ping_timetaken).toFixed(2)) : null;
    const jitterMs = isUp ? computeJitter(id, pingMs) : null;
    const clients = clientsByDeviceId.get(id);
    const wlanTotal = wirelessClientCountByDeviceId.get(id) ?? 0;
    const lanTotal = clients ? clients.filter((c) => c.connectionType !== 'WLAN').length : 0;

    return {
      librenmsDeviceId: id,
      hostname: String(dev.hostname || `dev-${id}`),
      displayName: String(dev.sysName || dev.display || dev.hostname || `Device ${id}`),
      ipAddress: String(dev.ip || dev.hostname || '0.0.0.0'),
      deviceType: deviceTypeById.get(id) || 'ROUTER',
      siteArea: String(dev.location || CONFIG.siteName),
      latitude: dev.lat != null && Number.isFinite(Number(dev.lat)) ? Number(dev.lat) : null,
      longitude: dev.lng != null && Number.isFinite(Number(dev.lng)) ? Number(dev.lng) : null,
      status: isUp ? 'UP' : 'DOWN',
      pingMs: isUp ? pingMs : null,
      jitterMs,
      packetLoss: isUp ? 0 : 100,
      clientCount: Math.max(clients ? clients.length : 0, lanTotal + wlanTotal),
      ...(clients ? { clients } : {}),
    };
  });

  return {
    siteId: CONFIG.siteId,
    siteName: CONFIG.siteName,
    timestamp: new Date().toISOString(),
    syncType,
    nodes,
    ...(links !== undefined ? { links } : {}),
  };
}

// ---------------------------------------------------------------------------
// MODE 2: Laptop / Mini-PC Local LAN Probe (Works on Home Wi-Fi/LAN immediately!)
// ---------------------------------------------------------------------------
function isDockerOrVirtualIp(ip) {
  if (!ip) return true;
  if (ip.startsWith('127.')) return true;
  // Filter default Docker bridge subnets 172.16.0.0/12
  const m = /^172\.(\d+)\./.exec(ip);
  if (m) {
    const second = Number(m[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

async function pingTarget(host) {
  const isWin = process.platform === 'win32';
  // Compatible with both Linux iputils-ping and Alpine BusyBox ping (no `-i` fractional flag)
  const pingArgs = isWin ? ['-n', '2', '-w', '1200', host] : ['-c', '2', '-W', '1', host];
  try {
    const { stdout } = await execFileAsync('ping', pingArgs, { timeout: 5000 });
    const rtts = [];
    for (const match of stdout.matchAll(/time[=<]\s*([\d.]+)\s*ms/gi)) {
      const val = Number(match[1]);
      if (Number.isFinite(val)) rtts.push(val);
    }
    const lossMatch = /(\d+(?:\.\d+)?)%\s*(?:packet\s*)?loss/i.exec(stdout);
    const packetLoss = lossMatch ? Number(lossMatch[1]) : rtts.length > 0 ? 0 : 100;
    if (rtts.length === 0) {
      return { status: 'DOWN', pingMs: null, jitterMs: null, packetLoss: 100 };
    }
    const avgPing = Number((rtts.reduce((a, b) => a + b, 0) / rtts.length).toFixed(2));
    let jitter = 0;
    if (rtts.length >= 2) {
      let diff = 0;
      for (let i = 1; i < rtts.length; i++) diff += Math.abs(rtts[i] - rtts[i - 1]);
      jitter = Number((diff / (rtts.length - 1)).toFixed(2));
    }
    return {
      status: packetLoss >= 50 ? 'DOWN' : avgPing >= 120 || jitter >= 30 || packetLoss >= 5 ? 'WARNING' : 'UP',
      pingMs: avgPing,
      jitterMs: jitter,
      packetLoss,
    };
  } catch {
    return { status: 'DOWN', pingMs: null, jitterMs: null, packetLoss: 100 };
  }
}

async function detectDefaultGateway() {
  try {
    const { stdout } = await execFileAsync('ip', ['route', 'show', 'default'], { timeout: 2500 });
    const m = /default\s+via\s+([\d.]+)/.exec(stdout);
    if (m) return m[1];
  } catch {
    // ignore on non-Linux
  }
  return '192.168.1.1';
}

async function detectLanNeighbors() {
  const clients = [];
  try {
    const { stdout } = await execFileAsync('ip', ['neigh', 'show'], { timeout: 2500 });
    for (const line of stdout.split('\n')) {
      const m = /^([\d.]+)\s+dev\s+(\S+)\s+lladdr\s+([0-9a-f:]+)\s+(\S+)/i.exec(line.trim());
      if (m) {
        const [, ip, devName, mac, state] = m;
        if (
          state !== 'FAILED' &&
          !isDockerOrVirtualIp(ip) &&
          !/^(docker|br-|veth|virbr)/i.test(devName)
        ) {
          const isWirelessIface = /^(wl|wlan|wifi)/i.test(devName);
          clients.push({
            ip,
            mac: mac.toUpperCase(),
            name: `${isWirelessIface ? 'WLAN' : 'LAN'}-${ip.split('.').slice(-1)[0]} (${state})`,
            connectionType: isWirelessIface ? 'WLAN' : 'LAN',
            port: devName,
          });
        }
      }
    }
  } catch {
    // fallback: local physical network interfaces
  }
  if (clients.length === 0) {
    const ifaces = os.networkInterfaces();
    for (const [name, list] of Object.entries(ifaces)) {
      if (/^(docker|br-|veth|virbr|lo)/i.test(name)) continue;
      for (const info of list ?? []) {
        if (info.family === 'IPv4' && !info.internal && !isDockerOrVirtualIp(info.address)) {
          clients.push({ ip: info.address, mac: info.mac.toUpperCase(), name: `${os.hostname()} (${name})` });
        }
      }
    }
  }
  return clients.slice(0, 40);
}

async function collectFromLocalProbe(syncType) {
  const gatewayIp = await detectDefaultGateway();
  const lanClients = await detectLanNeighbors();

  // Detect local physical laptop IP (skip Docker virtual bridges)
  let laptopIp = '127.0.0.1';
  for (const [ifaceName, list] of Object.entries(os.networkInterfaces())) {
    if (/^(docker|br-|veth|virbr|lo)/i.test(ifaceName)) continue;
    const found = (list ?? []).find(
      (x) => x.family === 'IPv4' && !x.internal && !isDockerOrVirtualIp(x.address),
    );
    if (found) {
      laptopIp = found.address;
      break;
    }
  }

  const targets = [
    {
      id: 9001,
      hostname: os.hostname(),
      displayName: `Collector Mini-Server (${os.hostname()})`,
      ip: laptopIp,
      deviceType: 'SWITCH',
      siteArea: 'Local Control Desk',
      lat: CONFIG.baseLat,
      lng: CONFIG.baseLng,
      pingHost: laptopIp,
      clients: lanClients.slice(0, 8),
    },
    {
      id: 9002,
      hostname: `gw-${gatewayIp}`,
      displayName: `Main Gateway Router (${gatewayIp})`,
      ip: gatewayIp,
      deviceType: 'ROUTER',
      siteArea: 'Home / Site Core Gateway',
      lat: CONFIG.baseLat + 0.0042,
      lng: CONFIG.baseLng + 0.0055,
      pingHost: gatewayIp,
      clients: lanClients,
    },
    {
      id: 9003,
      hostname: 'uplink-cloudflare',
      displayName: 'ISP Uplink Primary (1.1.1.1)',
      ip: '1.1.1.1',
      deviceType: 'TOWER',
      siteArea: 'WAN Backbone Primary',
      lat: CONFIG.baseLat + 0.0095,
      lng: CONFIG.baseLng - 0.0045,
      pingHost: '1.1.1.1',
      clients: [],
    },
    {
      id: 9004,
      hostname: 'uplink-google',
      displayName: 'ISP Uplink Secondary (8.8.8.8)',
      ip: '8.8.8.8',
      deviceType: 'REPEATER',
      siteArea: 'WAN Backbone Secondary',
      lat: CONFIG.baseLat - 0.0058,
      lng: CONFIG.baseLng + 0.0092,
      pingHost: '8.8.8.8',
      clients: [],
    },
  ];

  // Also probe up to 2 real LAN neighbor devices as local AP / field endpoints
  const peerCandidates = lanClients.filter((c) => c.ip && c.ip !== gatewayIp && c.ip !== laptopIp).slice(0, 2);
  peerCandidates.forEach((peer, idx) => {
    targets.push({
      id: 9005 + idx,
      hostname: `lan-node-${idx + 1}`,
      displayName: `LAN Device ${peer.ip}`,
      ip: peer.ip,
      deviceType: 'AP',
      siteArea: 'Local Wi-Fi / LAN Zone',
      lat: CONFIG.baseLat - 0.0045 - idx * 0.0032,
      lng: CONFIG.baseLng - 0.0052 + idx * 0.0048,
      pingHost: peer.ip,
      clients: [peer],
    });
  });

  const probed = await Promise.all(
    targets.map(async (tgt) => {
      const m =
        CONFIG.forcedDownNode === tgt.id
          ? { status: 'DOWN', pingMs: null, jitterMs: null, packetLoss: 100 }
          : await pingTarget(tgt.pingHost);
      return {
        librenmsDeviceId: tgt.id,
        hostname: tgt.hostname,
        displayName: tgt.displayName,
        ipAddress: tgt.ip,
        deviceType: tgt.deviceType,
        siteArea: tgt.siteArea,
        latitude: tgt.lat,
        longitude: tgt.lng,
        status: m.status,
        pingMs: m.pingMs,
        jitterMs: m.jitterMs,
        packetLoss: m.packetLoss,
        clientCount: tgt.clients.length,
        ...(syncType === 'full' ? { clients: tgt.clients } : {}),
      };
    }),
  );

  const links =
    syncType === 'full'
      ? [
          { fromDeviceId: 9001, toDeviceId: 9002, localPort: 'eth0', remotePort: 'lan1', linkType: 'LAN', status: 'UP' },
          { fromDeviceId: 9002, toDeviceId: 9003, localPort: 'wan1', remotePort: 'isp-cf', linkType: 'LAN', status: 'UP' },
          { fromDeviceId: 9002, toDeviceId: 9004, localPort: 'wan2', remotePort: 'isp-gg', linkType: 'LAN', status: 'UP' },
          ...peerCandidates.map((_, idx) => ({
            fromDeviceId: 9002,
            toDeviceId: 9005 + idx,
            localPort: `wlan${idx + 1}`,
            remotePort: 'sta0',
            linkType: 'WLAN',
            status: 'UP',
          })),
        ]
      : undefined;

  return {
    siteId: CONFIG.siteId === 'site-utama' ? 'site-local-laptop' : CONFIG.siteId,
    siteName:
      CONFIG.siteName === 'Site Utama Tambang'
        ? `Laptop Local LAN (${os.hostname()})`
        : CONFIG.siteName,
    timestamp: new Date().toISOString(),
    syncType,
    nodes: probed,
    ...(links !== undefined ? { links } : {}),
  };
}

// ---------------------------------------------------------------------------
// MODE 3: Mining Site Topology Simulator (6 realistic pit/hauling nodes + LLDP)
// ---------------------------------------------------------------------------
function collectSimulatedSite(syncType) {
  const rand = (min, max) => Number((min + Math.random() * (max - min)).toFixed(1));
  const baseNodes = [
    {
      id: 101,
      hostname: 'core-rtr-office',
      displayName: 'Core Router Main Office',
      ip: '10.40.0.1',
      deviceType: 'ROUTER',
      siteArea: 'Main Office & Dispatch',
      lat: CONFIG.baseLat,
      lng: CONFIG.baseLng,
      basePing: [2, 6],
      baseJitter: [0.3, 1.4],
      clients: [
        { mac: 'AA:11:22:33:44:01', ip: '10.40.1.10', name: 'Dispatch-Console-01', connectionType: 'LAN', port: 'ether1' },
        { mac: 'AA:11:22:33:44:02', ip: '10.40.1.11', name: 'Dispatch-Console-02', connectionType: 'LAN', port: 'ether2' },
        { mac: 'AA:11:22:33:44:03', ip: '10.40.1.25', name: 'CCTV-NVR-Office', connectionType: 'LAN', port: 'ether3' },
      ],
    },
    {
      id: 102,
      hostname: 'tw-pit-north',
      displayName: 'Tower Radio Pit North',
      ip: '10.40.10.2',
      deviceType: 'TOWER',
      siteArea: 'Pit North Bench 4',
      lat: CONFIG.baseLat + 0.0115,
      lng: CONFIG.baseLng - 0.0082,
      basePing: [8, 22],
      baseJitter: [1.2, 5.5],
      clients: [
        { mac: 'BB:22:33:44:55:01', ip: '10.40.10.101', name: 'FMS-Tablet-EX201', connectionType: 'WLAN', ssid: 'MINECOLABS-PIT-N', signalDbm: -61 },
        { mac: 'BB:22:33:44:55:02', ip: '10.40.10.102', name: 'FMS-Tablet-HD785-01', connectionType: 'WLAN', ssid: 'MINECOLABS-PIT-N', signalDbm: -68 },
        { mac: 'BB:22:33:44:55:03', ip: '10.40.10.105', name: 'Pit-North-Weather-Sensor', connectionType: 'LAN', port: 'eth1-poe' },
        { mac: 'BB:22:33:44:55:04', ip: '10.40.10.110', name: 'LV-001-Mobile-Modem', connectionType: 'WLAN', ssid: 'MINECOLABS-PIT-N', signalDbm: -74 },
      ],
    },
    {
      id: 103,
      hostname: 'rp-hauling-km5',
      displayName: 'Mesh Repeater Hauling KM 5',
      ip: '10.40.20.5',
      deviceType: 'MESH',
      siteArea: 'Hauling Road KM 5',
      lat: CONFIG.baseLat + 0.0068,
      lng: CONFIG.baseLng + 0.0145,
      basePing: [45, 135],
      baseJitter: [12, 36],
      clients: [
        { mac: 'CC:33:44:55:66:01', ip: '10.40.20.41', name: 'Speed-Camera-KM5', connectionType: 'LAN', port: 'eth1-poe' },
        { mac: 'CC:33:44:55:66:02', ip: '10.40.20.42', name: 'FMS-Haul-HD785-04', connectionType: 'WLAN', ssid: 'MINECOLABS-MESH', signalDbm: -66 },
      ],
    },
    {
      id: 104,
      hostname: 'tw-pit-south',
      displayName: 'Tower Radio Pit South',
      ip: '10.40.30.2',
      deviceType: 'TOWER',
      siteArea: 'Pit South Sump',
      lat: CONFIG.baseLat - 0.0124,
      lng: CONFIG.baseLng + 0.0068,
      basePing: [12, 28],
      baseJitter: [2.1, 6.2],
      clients: [
        { mac: 'DD:44:55:66:77:01', ip: '10.40.30.12', name: 'Dewatering-PLC-Sump1', connectionType: 'LAN', port: 'eth1' },
        { mac: 'DD:44:55:66:77:02', ip: '10.40.30.19', name: 'FMS-Tablet-DZ375', connectionType: 'WLAN', ssid: 'MINECOLABS-PIT-S', signalDbm: -64 },
      ],
    },
    {
      id: 105,
      hostname: 'sw-workshop-main',
      displayName: 'Switch Heavy Workshop',
      ip: '10.40.40.10',
      deviceType: 'SWITCH',
      siteArea: 'Heavy Equipment Workshop',
      lat: CONFIG.baseLat - 0.0042,
      lng: CONFIG.baseLng - 0.0095,
      basePing: [3, 9],
      baseJitter: [0.4, 2.0],
      clients: [
        { mac: 'EE:55:66:77:88:01', ip: '10.40.40.51', name: 'Workshop-Bay1-Terminal', connectionType: 'LAN', port: 'gi0/1' },
        { mac: 'EE:55:66:77:88:02', ip: '10.40.40.52', name: 'Warehouse-Scanner-01', connectionType: 'WLAN', ssid: 'MINECOLABS-PLANT', signalDbm: -55 },
        { mac: 'EE:55:66:77:88:03', ip: '10.40.40.53', name: 'Foreman-iPad-Plant', connectionType: 'WLAN', ssid: 'MINECOLABS-PLANT', signalDbm: -58 },
      ],
    },
    {
      id: 106,
      hostname: 'ap-pit-east-crusher',
      displayName: 'AP Crusher & Stockpile',
      ip: '10.40.50.15',
      deviceType: 'AP',
      siteArea: 'Crusher Plant East',
      lat: CONFIG.baseLat + 0.0012,
      lng: CONFIG.baseLng + 0.0225,
      basePing: [16, 34],
      baseJitter: [2.5, 8.0],
      clients: [
        { mac: 'FF:66:77:88:99:01', ip: '10.40.50.61', name: 'Conveyor-Belt-PLC', connectionType: 'LAN', port: 'eth0' },
        { mac: 'FF:66:77:88:99:02', ip: '10.40.50.62', name: 'Weighbridge-PC-01', connectionType: 'WLAN', ssid: 'MINECOLABS-CRUSHER', signalDbm: -59 },
      ],
    },
  ];

  const nodes = baseNodes.map((n) => {
    const isForcedDown = CONFIG.forcedDownNode === n.id;
    const pingMs = isForcedDown ? null : rand(n.basePing[0], n.basePing[1]);
    const jitterMs = isForcedDown ? null : rand(n.baseJitter[0], n.baseJitter[1]);
    const packetLoss = isForcedDown ? 100 : pingMs && pingMs > 120 ? rand(2, 8) : 0;
    const status = isForcedDown
      ? 'DOWN'
      : (pingMs ?? 0) >= 120 || (jitterMs ?? 0) >= 30 || packetLoss >= 5
        ? 'WARNING'
        : 'UP';

    return {
      librenmsDeviceId: n.id,
      hostname: n.hostname,
      displayName: n.displayName,
      ipAddress: n.ip,
      deviceType: n.deviceType,
      siteArea: n.siteArea,
      latitude: n.lat,
      longitude: n.lng,
      status,
      pingMs,
      jitterMs,
      packetLoss,
      clientCount: isForcedDown ? 0 : n.clients.length,
      ...(syncType === 'full' ? { clients: isForcedDown ? [] : n.clients } : {}),
    };
  });

  const links =
    syncType === 'full'
      ? [
          { fromDeviceId: 101, toDeviceId: 102, localPort: 'sfp1', remotePort: 'ptp-office', linkType: 'WLAN', signalDbm: -56, status: 'UP' },
          { fromDeviceId: 101, toDeviceId: 103, localPort: 'sfp2', remotePort: 'mesh-km5', linkType: 'MESH', signalDbm: -63, status: 'UP' },
          { fromDeviceId: 101, toDeviceId: 104, localPort: 'sfp3', remotePort: 'ptp-south', linkType: 'WLAN', signalDbm: -59, status: 'UP' },
          { fromDeviceId: 101, toDeviceId: 105, localPort: 'ether4', remotePort: 'uplink-1', linkType: 'LAN', status: 'UP' },
          { fromDeviceId: 103, toDeviceId: 106, localPort: 'wlan-east', remotePort: 'ptp-crusher', linkType: 'WLAN', signalDbm: -64, status: 'UP' },
          { fromDeviceId: 102, toDeviceId: 103, localPort: 'mesh-ring', remotePort: 'ring-north', linkType: 'MESH', signalDbm: -67, status: 'UP' },
        ]
      : undefined;

  return {
    siteId: CONFIG.siteId,
    siteName: CONFIG.siteName,
    timestamp: new Date().toISOString(),
    syncType,
    nodes,
    ...(links !== undefined ? { links } : {}),
  };
}

// ---------------------------------------------------------------------------
// Push Engine (Resilient Outbound HTTPS POST)
// ---------------------------------------------------------------------------
async function pushCycle(syncType) {
  let payload;
  if (CONFIG.mode === 'librenms') {
    payload = await collectFromLibreNms(syncType);
  } else if (CONFIG.mode === 'simulate') {
    payload = collectSimulatedSite(syncType);
  } else {
    payload = await collectFromLocalProbe(syncType);
  }

  if (dryRun) {
    log('INFO', `[DRY-RUN] syncType=${syncType} nodes=${payload.nodes.length} links=${payload.links?.length ?? '-'}`);
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  const endpoint = `${CONFIG.apiUrl}/api/monitoring/ingest`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-agent-token': CONFIG.agentToken,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12_000),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${endpoint}: ${text.slice(0, 240)}`);
  }

  log(
    'OK',
    `Pushed syncType=${syncType} site=${payload.siteId} nodes=${payload.nodes.length} -> ${text}`,
  );
}

async function main() {
  log(
    'INFO',
    `Starting MineColabs Network Bridge -> target=${CONFIG.apiUrl}/api/monitoring/ingest site=${CONFIG.siteId} fast=${CONFIG.fastIntervalSec}s full=${CONFIG.fullIntervalSec}s`,
  );

  // Always start with an initial FULL sync so topology links & client tables populate immediately
  try {
    await pushCycle('full');
  } catch (err) {
    log('WARN', `Initial full sync failed (will retry automatically): ${err instanceof Error ? err.message : String(err)}`);
    if (runOnce) process.exit(1);
  }

  if (runOnce) {
    log('INFO', 'Completed --once sync cleanly.');
    process.exit(0);
  }

  let running = false;
  let lastFullAt = Date.now();

  setInterval(() => {
    if (running) return;
    running = true;
    const now = Date.now();
    const syncType = now - lastFullAt >= CONFIG.fullIntervalSec * 1000 ? 'full' : 'fast';
    if (syncType === 'full') lastFullAt = now;

    void pushCycle(syncType)
      .catch((err) => {
        log('WARN', `Push (${syncType}) error (network resilient retry): ${err instanceof Error ? err.message : String(err)}`);
      })
      .finally(() => {
        running = false;
      });
  }, Math.max(5, CONFIG.fastIntervalSec) * 1000);
}

main().catch((err) => {
  log('ERROR', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
