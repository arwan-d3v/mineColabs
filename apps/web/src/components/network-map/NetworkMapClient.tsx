'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Activity,
  AlertOctagon,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Layers,
  MapPin,
  Mountain,
  Network,
  Radio,
  Satellite,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { NetworkAssetDto, NetworkLinkDto } from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';

export type NetworkMapLayer = 'topology' | 'satellite' | 'terrain';

const TILE_LAYERS: Record<
  NetworkMapLayer,
  { url: string; attribution: string; maxZoom: number; label: string }
> = {
  topology: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
    label: 'Topology',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics',
    maxZoom: 19,
    label: 'Satellite',
  },
  terrain: {
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: 'Map data: &copy; OpenStreetMap, SRTM | Style: &copy; OpenTopoMap',
    maxZoom: 17,
    label: 'Terrain',
  },
};

function getStatusColor(status: string): string {
  const s = String(status || '').toUpperCase();
  if (s === 'DOWN') return '#ef4444';
  if (s === 'WARNING') return '#f59e0b';
  return '#22d3ee';
}

function getDeviceGlyph(deviceType: string): string {
  switch (String(deviceType || '').toUpperCase()) {
    case 'TOWER':
      return 'TW';
    case 'REPEATER':
      return 'RP';
    case 'SWITCH':
      return 'SW';
    case 'AP':
      return 'AP';
    case 'ROUTER':
    default:
      return 'RT';
  }
}

function buildTicketHref(node: NetworkAssetDto): string {
  const params = new URLSearchParams();
  params.set('newWo', '1');
  params.set('networkAssetId', node.id);
  params.set(
    'title',
    `[NETWORK ${node.status}] Gangguan ${node.displayName} (${node.ipAddress})`,
  );
  params.set('siteArea', node.siteArea || 'Main Site');
  params.set(
    'priority',
    node.status === 'DOWN' ? 'CRITICAL' : node.status === 'WARNING' ? 'HIGH' : 'MEDIUM',
  );
  params.set('workType', node.status === 'DOWN' ? 'BREAKDOWN' : 'CORRECTIVE');
  params.set(
    'desc',
    [
      `Laporan gangguan jaringan dari Site Network Map:`,
      `- Perangkat: ${node.displayName} (${node.deviceType} / ${node.hostname})`,
      `- IP Address: ${node.ipAddress}`,
      `- Area Site: ${node.siteArea}`,
      `- Status Terakhir: ${node.status}`,
      `- Ping: ${node.pingMs != null ? `${node.pingMs.toFixed(1)} ms` : 'N/A'} | Jitter: ${
        node.jitterMs != null ? `${node.jitterMs.toFixed(1)} ms` : 'N/A'
      } | Packet Loss: ${node.packetLoss != null ? `${node.packetLoss.toFixed(1)}%` : '0%'}`,
      `- Client Terhubung: ${node.clientCount}`,
    ].join('\n'),
  );
  return `/tickets?${params.toString()}`;
}

export interface NetworkMapProps {
  nodes: NetworkAssetDto[];
  links: NetworkLinkDto[];
  layer: NetworkMapLayer;
  onLayerChange: (next: NetworkMapLayer) => void;
  selectedAssetId: string | null;
  onSelectAsset: (assetId: string | null) => void;
  pinningAssetId: string | null;
  onStartPinAsset?: (assetId: string | null) => void;
  onPinCoordinates?: (assetId: string, lat: number, lng: number) => Promise<void>;
  canManage: boolean;
  canCreateTicket: boolean;
  isMobileLayout: boolean;
  t: (idText: string, enText: string) => string;
}

export default function NetworkMapClient({
  nodes,
  links,
  layer,
  onLayerChange,
  selectedAssetId,
  onSelectAsset,
  pinningAssetId,
  onStartPinAsset,
  onPinCoordinates,
  canManage,
  canCreateTicket,
  isMobileLayout,
  t,
}: NetworkMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);
  const didInitialFitRef = useRef(false);

  const [clientsExpanded, setClientsExpanded] = useState(false);

  const placedNodes = useMemo(
    () => nodes.filter((n) => n.latitude != null && n.longitude != null),
    [nodes],
  );

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedAssetId) ?? null,
    [nodes, selectedAssetId],
  );

  const pinningNode = useMemo(
    () => nodes.find((n) => n.id === pinningAssetId) ?? null,
    [nodes, pinningAssetId],
  );

  useEffect(() => {
    setClientsExpanded(false);
  }, [selectedAssetId]);

  // 1) Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    // Default center: East Kalimantan mining belt (Bengalon/Sangatta area) until nodes auto-fit
    const map = L.map(el, {
      center: [0.65, 117.55],
      zoom: 13,
      zoomControl: false,
      preferCanvas: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    const group = L.layerGroup().addTo(map);

    mapRef.current = map;
    overlayLayerRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      overlayLayerRef.current = null;
      didInitialFitRef.current = false;
    };
  }, []);

  // 2) Switch base tile layer cleanly (Topology Dark / Satellite / Terrain)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const cfg = TILE_LAYERS[layer];
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const nextTile = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    });
    nextTile.addTo(map);
    tileLayerRef.current = nextTile;
  }, [layer]);

  // 3) Click-to-Pin handler when admin is placing/moving a device on the map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const container = map.getContainer();
    container.style.cursor = pinningAssetId ? 'crosshair' : '';

    if (!pinningAssetId || !onPinCoordinates) return;

    const onMapClick = (e: L.LeafletMouseEvent) => {
      const lat = Number(e.latlng.lat.toFixed(6));
      const lng = Number(e.latlng.lng.toFixed(6));
      void onPinCoordinates(pinningAssetId, lat, lng);
    };

    map.on('click', onMapClick);
    return () => {
      map.off('click', onMapClick);
      container.style.cursor = '';
    };
  }, [pinningAssetId, onPinCoordinates]);

  // 4) Render links & custom glowing cyan/amber/red node markers
  useEffect(() => {
    const map = mapRef.current;
    const group = overlayLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const byId = new Map(placedNodes.map((n) => [n.id, n]));

    // Draw topology links underneath markers
    for (const link of links) {
      const from = byId.get(link.fromAssetId);
      const to = byId.get(link.toAssetId);
      if (
        !from ||
        !to ||
        from.latitude == null ||
        from.longitude == null ||
        to.latitude == null ||
        to.longitude == null
      ) {
        continue;
      }

      const color = getStatusColor(link.status);
      const isDown = String(link.status).toUpperCase() === 'DOWN';

      const poly = L.polyline(
        [
          [from.latitude, from.longitude],
          [to.latitude, to.longitude],
        ],
        {
          color,
          weight: isDown ? 3.5 : 3,
          opacity: isDown ? 0.95 : 0.82,
          dashArray: isDown ? '8 8' : undefined,
        },
      );

      const portInfo =
        link.localPort || link.remotePort
          ? `${link.localPort ?? '?'} ↔ ${link.remotePort ?? '?'}`
          : 'LLDP Link';
      poly.bindTooltip(
        `<div style="font-family: ui-monospace, monospace; font-size: 11px;">
          <strong>${from.displayName} ↔ ${to.displayName}</strong><br/>
          ${portInfo} · <span style="color:${color};font-weight:700;">${link.status}</span>
        </div>`,
        { sticky: true, direction: 'top', opacity: 0.94 },
      );

      poly.addTo(group);
    }

    // Draw node markers
    for (const node of placedNodes) {
      if (node.latitude == null || node.longitude == null) continue;
      const color = getStatusColor(node.status);
      const isDown = String(node.status).toUpperCase() === 'DOWN';
      const isSelected = node.id === selectedAssetId;
      const glyph = getDeviceGlyph(node.deviceType);

      const icon = L.divIcon({
        className: 'mc-net-marker-wrap',
        html: `
          <div class="mc-net-marker ${isDown ? 'mc-net-marker-down' : ''} ${
            isSelected ? 'mc-net-marker-selected' : ''
          }" style="--node-color: ${color};">
            ${isDown ? '<span class="mc-net-pulse"></span>' : ''}
            <span class="mc-net-dot">${glyph}</span>
            <span class="mc-net-label">${node.displayName}</span>
          </div>
        `,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });

      const marker = L.marker([node.latitude, node.longitude], { icon });
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (!pinningAssetId) {
          onSelectAsset(node.id);
        }
      });
      marker.addTo(group);
    }

    // Auto-fit bounds on first load with placed nodes
    if (!didInitialFitRef.current && placedNodes.length > 0) {
      didInitialFitRef.current = true;
      const bounds = L.latLngBounds(
        placedNodes.map((n) => [n.latitude!, n.longitude!] as [number, number]),
      );
      map.fitBounds(bounds.pad(0.22), { maxZoom: 15 });
    }
  }, [placedNodes, links, selectedAssetId, pinningAssetId, onSelectAsset]);

  // 5) Smoothly pan when user selects a placed node from the sidebar/list
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedNode) return;
    if (selectedNode.latitude != null && selectedNode.longitude != null) {
      map.panTo([selectedNode.latitude, selectedNode.longitude], {
        animate: true,
        duration: 0.45,
      });
    }
  }, [selectedNode]);

  const handleFitAll = () => {
    const map = mapRef.current;
    if (!map || placedNodes.length === 0) return;
    const bounds = L.latLngBounds(
      placedNodes.map((n) => [n.latitude!, n.longitude!] as [number, number]),
    );
    map.fitBounds(bounds.pad(0.22), { maxZoom: 15 });
  };

  return (
    <div
      className={`relative isolate z-0 h-full w-full overflow-hidden rounded-panel border border-cyan-500/25 bg-[#09121c] shadow-lg ${
        layer === 'topology' ? 'mc-topo-dark-map' : ''
      }`}
    >
      {/* Live Leaflet Canvas */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-Left Pin Mode Banner */}
      {pinningNode && (
        <div className="absolute left-3 top-3 z-[450] flex max-w-[calc(100%-24px)] items-center gap-2 rounded-card border border-cyan-400/60 bg-[#0b1724]/92 px-3 py-2 text-xs text-cyan-100 shadow-xl backdrop-blur-md">
          <MapPin className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
          <span className="truncate">
            {t(
              `Klik lokasi di peta untuk menempatkan: ${pinningNode.displayName}`,
              `Click anywhere on the map to pin: ${pinningNode.displayName}`,
            )}
          </span>
          <button
            type="button"
            onClick={() => onStartPinAsset?.(null)}
            className="ml-1 rounded-ctrl border border-cyan-400/40 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-cyan-500/20"
          >
            {t('Batal', 'Cancel')}
          </button>
        </div>
      )}

      {/* Floating Layer Switcher (Top-Right, Dark Glassmorphism Cyan/Teal) */}
      <div
        role="group"
        aria-label="Map layer switcher"
        className="absolute right-3 top-3 z-[440] flex items-center gap-1 rounded-card border border-cyan-400/30 bg-[#0b1623]/88 p-1 shadow-xl backdrop-blur-md"
      >
        {(
          [
            { key: 'topology' as const, label: 'Topology', icon: Network },
            { key: 'satellite' as const, label: 'Satellite', icon: Satellite },
            { key: 'terrain' as const, label: 'Terrain', icon: Mountain },
          ]
        ).map((item) => {
          const Icon = item.icon;
          const active = layer === item.key;
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={active}
              onClick={() => onLayerChange(item.key)}
              className={`inline-flex items-center gap-1.5 rounded-ctrl px-2.5 py-1.5 text-[11px] font-bold transition ${
                isMobileLayout ? 'min-h-[34px]' : ''
              } ${
                active
                  ? 'bg-cyan-500 text-slate-950 shadow-[0_0_12px_rgba(34,211,238,0.45)]'
                  : 'text-slate-200 hover:bg-white/10 hover:text-cyan-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className={isMobileLayout ? 'hidden sm:inline' : ''}>{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={handleFitAll}
          title={t('Pusatkan semua perangkat', 'Fit all placed nodes')}
          aria-label="Fit all nodes"
          className="inline-flex h-8 w-8 items-center justify-center rounded-ctrl text-cyan-200 transition hover:bg-white/10"
        >
          <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Bottom-Left Status Legend (Desktop) */}
      {!isMobileLayout && !selectedNode && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-[430] flex items-center gap-3 rounded-ctrl border border-cyan-400/20 bg-[#0b1623]/85 px-3 py-1.5 font-mono text-[10.5px] text-slate-200 backdrop-blur-md">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#22d3ee]" />
            <span>UP</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#f59e0b]" />
            <span>WARNING</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#ef4444]" />
            <span>DOWN</span>
          </span>
          <span className="inline-flex items-center gap-1 text-slate-400">
            <Layers className="h-3 w-3" />
            <span>{TILE_LAYERS[layer].label}</span>
          </span>
        </div>
      )}

      {/* Interactive Node Detail Overlay Popup (Desktop Bottom-Left / Mobile Bottom Docked) */}
      {selectedNode && (
        <div
          role="dialog"
          aria-label={`Network node ${selectedNode.displayName}`}
          className={`absolute z-[460] rounded-card border border-cyan-400/40 bg-[#0b1623]/95 p-3.5 text-slate-100 shadow-2xl backdrop-blur-md ${
            isMobileLayout
              ? 'inset-x-2.5 bottom-2.5 max-h-[62%] overflow-y-auto'
              : 'bottom-3 left-3 w-[370px] max-w-[calc(100%-24px)] max-h-[78%] overflow-y-auto'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="inline-flex items-center gap-1 rounded-ctrl px-2 py-0.5 font-mono text-[10px] font-bold uppercase"
                  style={{
                    backgroundColor: `${getStatusColor(selectedNode.status)}22`,
                    color: getStatusColor(selectedNode.status),
                    border: `1px solid ${getStatusColor(selectedNode.status)}66`,
                  }}
                >
                  {selectedNode.status === 'DOWN' ? (
                    <AlertOctagon className="h-3 w-3" />
                  ) : (
                    <Radio className="h-3 w-3" />
                  )}
                  <span>{selectedNode.status}</span>
                </span>
                <span className="rounded-ctrl border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-200">
                  {selectedNode.deviceType}
                </span>
                {(selectedNode.openTicketsCount ?? 0) > 0 && (
                  <span className="rounded-ctrl border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                    {selectedNode.openTicketsCount} WO Aktif
                  </span>
                )}
              </div>

              <h3 className="mt-1.5 truncate text-sm font-bold text-white">
                {selectedNode.displayName}
              </h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-slate-300">
                <span>{selectedNode.ipAddress}</span>
                <span>·</span>
                <span>{selectedNode.siteArea}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectAsset(null)}
              aria-label="Close node details"
              className="rounded-ctrl p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 3 Telemetry Metric Cards: Ping, Jitter, Clients */}
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-ctrl border border-white/10 bg-white/5 p-2 text-center">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Ping
              </div>
              <div className="mt-0.5 font-mono text-sm font-bold text-cyan-300 tabular-nums">
                {selectedNode.pingMs != null ? `${selectedNode.pingMs.toFixed(1)}ms` : '—'}
              </div>
            </div>
            <div className="rounded-ctrl border border-white/10 bg-white/5 p-2 text-center">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Jitter
              </div>
              <div className="mt-0.5 font-mono text-sm font-bold text-amber-300 tabular-nums">
                {selectedNode.jitterMs != null ? `${selectedNode.jitterMs.toFixed(1)}ms` : '—'}
              </div>
            </div>
            <div className="rounded-ctrl border border-white/10 bg-white/5 p-2 text-center">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Clients
              </div>
              <div className="mt-0.5 font-mono text-sm font-bold text-emerald-300 tabular-nums">
                {selectedNode.clientCount}
              </div>
            </div>
          </div>

          {selectedNode.packetLoss != null && selectedNode.packetLoss > 0 && (
            <div className="mt-2 flex items-center justify-between rounded-ctrl border border-red-400/30 bg-red-500/15 px-2.5 py-1 font-mono text-[11px] text-red-200">
              <span className="inline-flex items-center gap-1">
                <Activity className="h-3.5 w-3.5" />
                Packet Loss
              </span>
              <strong>{selectedNode.packetLoss.toFixed(1)}%</strong>
            </div>
          )}

          {/* Expandable Connected Clients List */}
          {selectedNode.clientsJson && selectedNode.clientsJson.length > 0 && (
            <div className="mt-2.5 rounded-ctrl border border-white/10 bg-white/5">
              <button
                type="button"
                onClick={() => setClientsExpanded((prev) => !prev)}
                className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-[11px] font-semibold text-cyan-200 hover:bg-white/5"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  <span>
                    {t(
                      `Detail Client Terhubung (${selectedNode.clientsJson.length})`,
                      `Connected Clients (${selectedNode.clientsJson.length})`,
                    )}
                  </span>
                </span>
                {clientsExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              {clientsExpanded && (
                <div className="max-h-32 divide-y divide-white/10 overflow-y-auto border-t border-white/10 px-2.5 py-1 font-mono text-[10.5px]">
                  {selectedNode.clientsJson.map((cl, i) => (
                    <div key={`${cl.mac ?? cl.ip ?? i}`} className="flex items-center justify-between gap-2 py-1">
                      <span className="truncate text-slate-100">
                        {cl.name || cl.ip || cl.mac || 'Client'}
                      </span>
                      <span className="shrink-0 text-slate-400">
                        {cl.ip || cl.mac || ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Actions: Pin Coordinates (monitoring:manage) + Map-to-Ticket (ticket:create) */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {canCreateTicket && (
              <Link href={buildTicketHref(selectedNode)} className="flex-1">
                <Button variant="primary" size="sm" className="w-full">
                  <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('Buat Tiket Gangguan', 'Create Fault Ticket')}</span>
                </Button>
              </Link>
            )}
            {canManage && onStartPinAsset && (
              <button
                type="button"
                onClick={() => onStartPinAsset(selectedNode.id)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-ctrl border border-cyan-400/40 bg-cyan-500/15 px-2.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
                title={t('Pindahkan pin koordinat di peta', 'Move node pin on map')}
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('Pin Peta', 'Pin Map')}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
