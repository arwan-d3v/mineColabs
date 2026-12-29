'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Activity,
  AlertOctagon,
  Cable,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Layers,
  MapPin,
  Mountain,
  Network,
  Pencil,
  Radio,
  Satellite,
  Save,
  Trash2,
  Users,
  Wifi,
  Wrench,
  X,
} from 'lucide-react';
import {
  NetworkAssetDto,
  NetworkDeviceType,
  NetworkLinkDto,
  NetworkLinkType,
} from '@minecolabs/shared';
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
    case 'MESH':
      return 'MS';
    case 'ROUTER':
    default:
      return 'RT';
  }
}

function getNormalizedLinkType(linkType?: string | null): NetworkLinkType {
  const upper = String(linkType || 'LAN').toUpperCase();
  if (upper === 'MESH') return 'MESH';
  if (upper === 'WLAN') return 'WLAN';
  return 'LAN';
}

function getLinkVisualStyle(link: NetworkLinkDto): {
  color: string;
  dashArray?: string;
  weight: number;
  opacity: number;
  linkType: NetworkLinkType;
} {
  const linkType = getNormalizedLinkType(link.linkType);
  const status = String(link.status || 'UP').toUpperCase();
  const baseDash =
    linkType === 'MESH' ? '6 5 2 5' : linkType === 'WLAN' ? '10 6' : undefined;

  if (status === 'DOWN') {
    return { color: '#ef4444', dashArray: '8 8', weight: 3.5, opacity: 0.95, linkType };
  }
  if (status === 'WARNING') {
    return { color: '#f59e0b', dashArray: baseDash, weight: 3.2, opacity: 0.9, linkType };
  }
  if (linkType === 'MESH') {
    return { color: '#a855f7', dashArray: baseDash, weight: 3.2, opacity: 0.88, linkType };
  }
  if (linkType === 'WLAN') {
    return { color: '#38bdf8', dashArray: baseDash, weight: 3, opacity: 0.86, linkType };
  }
  return { color: '#22d3ee', dashArray: undefined, weight: 3, opacity: 0.84, linkType };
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
  visibleLinkTypes?: Record<NetworkLinkType, boolean>;
  onToggleLinkType?: (type: NetworkLinkType) => void;
  selectedAssetId: string | null;
  onSelectAsset: (assetId: string | null) => void;
  pinningAssetId: string | null;
  onStartPinAsset?: (assetId: string | null) => void;
  onPinCoordinates?: (assetId: string, lat: number, lng: number) => Promise<void>;
  onUpdateAsset?: (
    assetId: string,
    patch: { displayName: string; deviceType: NetworkDeviceType; siteArea: string },
  ) => Promise<void>;
  onDeleteAsset?: (assetId: string) => Promise<void>;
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
  visibleLinkTypes,
  onToggleLinkType,
  selectedAssetId,
  onSelectAsset,
  pinningAssetId,
  onStartPinAsset,
  onPinCoordinates,
  onUpdateAsset,
  onDeleteAsset,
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
  const [clientTab, setClientTab] = useState<'ALL' | 'LAN' | 'WLAN'>('ALL');
  const [editingNode, setEditingNode] = useState(false);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<NetworkDeviceType>('ROUTER');
  const [editArea, setEditArea] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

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
    setClientTab('ALL');
    setEditingNode(false);
  }, [selectedAssetId]);

  useEffect(() => {
    if (!selectedNode) return;
    setEditName(selectedNode.displayName);
    setEditType((selectedNode.deviceType as NetworkDeviceType) || 'ROUTER');
    setEditArea(selectedNode.siteArea || '');
  }, [selectedNode]);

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

    // Draw topology links underneath markers (LAN solid Cyan, WLAN dashed Sky, MESH dot-dash Violet)
    for (const link of links) {
      const style = getLinkVisualStyle(link);
      if (visibleLinkTypes && visibleLinkTypes[style.linkType] === false) {
        continue;
      }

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

      const poly = L.polyline(
        [
          [from.latitude, from.longitude],
          [to.latitude, to.longitude],
        ],
        {
          color: style.color,
          weight: style.weight,
          opacity: style.opacity,
          dashArray: style.dashArray,
        },
      );

      const portInfo =
        link.localPort || link.remotePort
          ? `${link.localPort ?? '?'} ↔ ${link.remotePort ?? '?'}`
          : link.isManual
            ? 'Manual Link'
            : 'LLDP Link';
      const signalLabel =
        link.signalDbm != null ? ` · ${link.signalDbm} dBm` : '';
      const modeTag = link.isManual ? ' · MANUAL' : '';
      poly.bindTooltip(
        `<div style="font-family: ui-monospace, monospace; font-size: 11px;">
          <strong>${from.displayName} ↔ ${to.displayName}</strong><br/>
          <span style="color:${style.color};font-weight:700;">[${style.linkType}]</span> ${portInfo}${signalLabel}${modeTag} · <span style="color:${getStatusColor(link.status)};font-weight:700;">${link.status}</span>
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
  }, [placedNodes, links, visibleLinkTypes, selectedAssetId, pinningAssetId, onSelectAsset]);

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

      {/* Bottom-Left Status & Interactive Link-Type Legend (Desktop) */}
      {!isMobileLayout && !selectedNode && (
        <div className="absolute bottom-3 left-3 z-[430] flex flex-wrap items-center gap-2.5 rounded-ctrl border border-cyan-400/20 bg-[#0b1623]/88 px-3 py-1.5 font-mono text-[10.5px] text-slate-200 shadow-lg backdrop-blur-md">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#22d3ee]" />
            <span>UP</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#f59e0b]" />
            <span>WARN</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#ef4444]" />
            <span>DOWN</span>
          </span>
          <span className="h-3 w-px bg-white/15" aria-hidden="true" />
          {(
            [
              { type: 'LAN' as const, color: '#22d3ee', dash: 'solid' },
              { type: 'WLAN' as const, color: '#38bdf8', dash: 'dashed' },
              { type: 'MESH' as const, color: '#a855f7', dash: 'dotted' },
            ]
          ).map((item) => {
            const active = visibleLinkTypes ? visibleLinkTypes[item.type] : true;
            return (
              <button
                key={item.type}
                type="button"
                onClick={() => onToggleLinkType?.(item.type)}
                className={`inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 transition ${
                  active
                    ? 'bg-white/10 text-white'
                    : 'text-slate-500 line-through opacity-60 hover:opacity-90'
                }`}
                title={t(`Toggle jalur ${item.type}`, `Toggle ${item.type} links`)}
              >
                <span
                  className="inline-block w-3.5 border-t-2"
                  style={{
                    borderColor: item.color,
                    borderTopStyle: item.dash as 'solid' | 'dashed' | 'dotted',
                  }}
                />
                <span>{item.type}</span>
              </button>
            );
          })}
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

          {/* Expandable Connected Clients List with LAN / WLAN Filter Tabs */}
          {selectedNode.clientsJson && selectedNode.clientsJson.length > 0 && (() => {
            const allClients = selectedNode.clientsJson;
            const lanCount = allClients.filter((c) => c.connectionType !== 'WLAN').length;
            const wlanCount = allClients.filter((c) => c.connectionType === 'WLAN').length;
            const visibleClients = allClients.filter((c) => {
              if (clientTab === 'WLAN') return c.connectionType === 'WLAN';
              if (clientTab === 'LAN') return c.connectionType !== 'WLAN';
              return true;
            });
            return (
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
                        `Detail Client (${allClients.length})`,
                        `Connected Clients (${allClients.length})`,
                      )}
                    </span>
                    <span className="rounded bg-cyan-500/20 px-1 py-0.2 font-mono text-[9.5px] text-cyan-200">
                      LAN {lanCount}
                    </span>
                    <span className="rounded bg-sky-500/20 px-1 py-0.2 font-mono text-[9.5px] text-sky-200">
                      WLAN {wlanCount}
                    </span>
                  </span>
                  {clientsExpanded ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
                {clientsExpanded && (
                  <div className="border-t border-white/10">
                    <div className="flex items-center gap-1 border-b border-white/10 px-2.5 py-1.5">
                      {(
                        [
                          { id: 'ALL' as const, label: `All (${allClients.length})` },
                          { id: 'LAN' as const, label: `LAN (${lanCount})` },
                          { id: 'WLAN' as const, label: `WLAN (${wlanCount})` },
                        ]
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setClientTab(tab.id)}
                          className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold transition ${
                            clientTab === tab.id
                              ? 'bg-cyan-500 text-slate-950'
                              : 'bg-white/5 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    <div className="max-h-36 divide-y divide-white/10 overflow-y-auto px-2.5 py-1 font-mono text-[10.5px]">
                      {visibleClients.length === 0 ? (
                        <div className="py-2 text-center text-slate-400">
                          {t('Tidak ada client di kategori ini.', 'No clients in this category.')}
                        </div>
                      ) : (
                        visibleClients.map((cl, i) => {
                          const isWlan = cl.connectionType === 'WLAN';
                          return (
                            <div
                              key={`${cl.mac ?? cl.ip ?? i}`}
                              className="flex items-center justify-between gap-2 py-1"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center gap-0.5 rounded px-1 py-0.2 text-[9px] font-bold ${
                                      isWlan
                                        ? 'bg-sky-500/20 text-sky-300'
                                        : 'bg-cyan-500/20 text-cyan-300'
                                    }`}
                                  >
                                    {isWlan ? (
                                      <Wifi className="h-2.5 w-2.5" />
                                    ) : (
                                      <Cable className="h-2.5 w-2.5" />
                                    )}
                                    {isWlan ? 'WLAN' : 'LAN'}
                                  </span>
                                  <span className="truncate text-slate-100">
                                    {cl.name || cl.ip || cl.mac || 'Client'}
                                  </span>
                                </div>
                                {(cl.ssid || cl.port || cl.signalDbm != null) && (
                                  <div className="mt-0.5 truncate text-[9.5px] text-slate-400">
                                    {[
                                      cl.ssid ? `SSID: ${cl.ssid}` : null,
                                      cl.port ? `Port: ${cl.port}` : null,
                                      cl.signalDbm != null ? `${cl.signalDbm} dBm` : null,
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </div>
                                )}
                              </div>
                              <span className="shrink-0 text-slate-400">
                                {cl.ip || cl.mac || ''}
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Inline Node Editor Form (monitoring:manage) */}
          {canManage && editingNode && onUpdateAsset && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!editName.trim()) return;
                setSavingEdit(true);
                try {
                  await onUpdateAsset(selectedNode.id, {
                    displayName: editName.trim(),
                    deviceType: editType,
                    siteArea: editArea.trim() || selectedNode.siteArea,
                  });
                  setEditingNode(false);
                } finally {
                  setSavingEdit(false);
                }
              }}
              className="mt-2.5 space-y-2 rounded-ctrl border border-cyan-400/30 bg-white/5 p-2.5 text-xs"
            >
              <div className="font-mono text-[10px] font-bold uppercase text-cyan-300">
                {t('Edit Identitas Perangkat', 'Edit Device Metadata')}
              </div>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Display Name"
                className="w-full rounded-ctrl border border-white/15 bg-[#09121c] px-2.5 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={editType}
                  onChange={(e) => setEditType(e.target.value as NetworkDeviceType)}
                  className="rounded-ctrl border border-white/15 bg-[#09121c] px-2 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                >
                  <option value="ROUTER">ROUTER</option>
                  <option value="SWITCH">SWITCH</option>
                  <option value="AP">AP (Wi-Fi)</option>
                  <option value="MESH">MESH</option>
                  <option value="TOWER">TOWER</option>
                  <option value="REPEATER">REPEATER</option>
                </select>
                <input
                  type="text"
                  value={editArea}
                  onChange={(e) => setEditArea(e.target.value)}
                  placeholder="Site Area"
                  className="rounded-ctrl border border-white/15 bg-[#09121c] px-2.5 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditingNode(false)}
                  className="rounded-ctrl border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/10"
                >
                  {t('Batal', 'Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1 rounded-ctrl bg-cyan-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
                >
                  <Save className="h-3 w-3" />
                  <span>{savingEdit ? '...' : t('Simpan', 'Save')}</span>
                </button>
              </div>
            </form>
          )}

          {/* Actions: Map-to-Ticket + Pin + Edit + Delete Node */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {canCreateTicket && (
              <Link href={buildTicketHref(selectedNode)} className="min-w-[155px] flex-1">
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
                <span>{t('Pin', 'Pin')}</span>
              </button>
            )}
            {canManage && onUpdateAsset && (
              <button
                type="button"
                onClick={() => setEditingNode((prev) => !prev)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-ctrl border border-white/20 bg-white/10 px-2 text-xs font-semibold text-slate-100 transition hover:bg-white/20"
                title={t('Edit nama / tipe node', 'Edit node name / type')}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            {canManage && onDeleteAsset && (
              <button
                type="button"
                onClick={() => void onDeleteAsset(selectedNode.id)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-ctrl border border-red-400/40 bg-red-500/15 px-2 text-xs font-semibold text-red-200 transition hover:bg-red-500/30"
                title={t('Hapus node dari peta', 'Delete node from topology')}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
