'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  List,
  MapPin,
  Network,
  Radio,
  RefreshCw,
  Terminal,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import {
  NetworkAssetDto,
  NetworkTopologyResponseDto,
  NetworkUpdateEventDto,
  PERMISSIONS,
  SiteHeartbeatEventDto,
  SOCKET_EVENTS,
} from '@minecolabs/shared';
import { AppShell } from '@/components/navigation/AppShell';
import {
  NetworkMap,
  NetworkMapLayer,
} from '@/components/network-map/NetworkMap';
import { SelectInput } from '@/components/ui/FormControls';
import { ClayCard, Panel } from '@/components/ui/Surface';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { triggerHaptic } from '@/lib/capacitor-bridge';
import { useDevice } from '@/lib/device-context';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';
import { createRealtimeSocket } from '@/lib/socket';

type StatusFilter = 'ALL' | 'DOWN' | 'WARNING' | 'UP';

export default function MonitoringPage() {
  const { user, isLoading, hasPermission } = useAuth();
  const { isMobileLayout } = useDevice();
  const { toast } = useFeedback();
  const { t } = useI18n();
  const router = useRouter();

  const canRead = hasPermission(PERMISSIONS.MONITORING_READ);
  const canManage = hasPermission(PERMISSIONS.MONITORING_MANAGE);
  const canCreateTicket = hasPermission(PERMISSIONS.TICKET_CREATE);

  const [topology, setTopology] = useState<NetworkTopologyResponseDto | null>(null);
  const [siteCode, setSiteCode] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [liveConnected, setLiveConnected] = useState(false);

  const [layer, setLayer] = useState<NetworkMapLayer>('topology');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [pinningAssetId, setPinningAssetId] = useState<string | null>(null);
  const [mobileListOpen, setMobileListOpen] = useState(false);

  useEffect(() => {
    if (!isLoading) {
      if (!user) router.replace('/login');
      else if (!canRead) router.replace('/');
    }
  }, [isLoading, user, canRead, router]);

  // Read optional ?site=...&assetId=... deep link from Notification Center
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const s = sp.get('site');
    const aid = sp.get('assetId');
    if (s) setSiteCode(s);
    if (aid) setSelectedAssetId(aid);
  }, []);

  const loadTopology = useCallback(
    async (overrideCode?: string) => {
      try {
        const targetCode = overrideCode ?? siteCode;
        const qs = targetCode ? `?siteCode=${encodeURIComponent(targetCode)}` : '';
        const data = await apiFetch<NetworkTopologyResponseDto>(
          `/monitoring/topology${qs}`,
        );
        setTopology(data);
        if (!targetCode && data.site?.code) {
          setSiteCode(data.site.code);
        }
      } catch (err) {
        toast({
          tone: 'danger',
          title: t('Gagal Memuat Topologi Jaringan', 'Failed to Load Network Topology'),
          description: err instanceof Error ? err.message : 'Error',
        });
      } finally {
        setLoading(false);
      }
    },
    [siteCode, toast, t],
  );

  useEffect(() => {
    if (!user || !canRead) return;
    void loadTopology();

    const socket = createRealtimeSocket();
    if (!socket) return;

    socket.on('connect', () => setLiveConnected(true));
    socket.on('disconnect', () => setLiveConnected(false));

    socket.on(SOCKET_EVENTS.NETWORK_UPDATE, (evt: NetworkUpdateEventDto) => {
      setTopology((prev) => {
        if (prev?.site && prev.site.code !== evt.site.code) {
          // Update site list status if another site pushed
          const nextSites = prev.sites.some((s) => s.code === evt.site.code)
            ? prev.sites.map((s) => (s.code === evt.site.code ? evt.site : s))
            : [...prev.sites, evt.site];
          return { ...prev, sites: nextSites };
        }

        const nodes = evt.nodes;
        const links = evt.links ?? prev?.links ?? [];
        const sites = prev?.sites?.some((s) => s.code === evt.site.code)
          ? prev.sites.map((s) => (s.code === evt.site.code ? evt.site : s))
          : [...(prev?.sites ?? []), evt.site];

        let upCount = 0;
        let warningCount = 0;
        let downCount = 0;
        let totalClients = 0;
        let unplacedCount = 0;
        for (const n of nodes) {
          if (n.status === 'DOWN') downCount += 1;
          else if (n.status === 'WARNING') warningCount += 1;
          else upCount += 1;
          totalClients += n.clientCount;
          if (n.latitude == null || n.longitude == null) unplacedCount += 1;
        }

        return {
          sites,
          site: evt.site,
          nodes,
          links,
          summary: {
            totalNodes: nodes.length,
            upCount,
            warningCount,
            downCount,
            totalClients,
            unplacedCount,
          },
        };
      });
    });

    socket.on(SOCKET_EVENTS.SITE_HEARTBEAT, (hb: SiteHeartbeatEventDto) => {
      setTopology((prev) => {
        if (!prev) return prev;
        const updateSite = (s: typeof prev.site) =>
          s && s.id === hb.siteId
            ? { ...s, collectorOk: hb.collectorOk, lastHeartbeat: hb.lastHeartbeat }
            : s;
        return {
          ...prev,
          site: updateSite(prev.site),
          sites: prev.sites.map((s) =>
            s.id === hb.siteId
              ? { ...s, collectorOk: hb.collectorOk, lastHeartbeat: hb.lastHeartbeat }
              : s,
          ),
        };
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [user, canRead, loadTopology]);

  const handlePinCoordinates = useCallback(
    async (assetId: string, lat: number, lng: number) => {
      try {
        await apiFetch<NetworkAssetDto>(`/monitoring/assets/${assetId}`, {
          method: 'PATCH',
          body: JSON.stringify({ latitude: lat, longitude: lng }),
        });
        setPinningAssetId(null);
        setSelectedAssetId(assetId);
        void triggerHaptic('success');
        toast({
          tone: 'success',
          title: t('Koordinat Node Disimpan', 'Node Coordinates Saved'),
          description: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        });
      } catch (err) {
        toast({
          tone: 'danger',
          title: t('Gagal Menyimpan Koordinat', 'Failed to Save Coordinates'),
          description: err instanceof Error ? err.message : 'Error',
        });
      }
    },
    [toast, t],
  );

  const filteredNodes = useMemo(() => {
    const list = topology?.nodes ?? [];
    if (statusFilter === 'ALL') return list;
    return list.filter((n) => String(n.status).toUpperCase() === statusFilter);
  }, [topology?.nodes, statusFilter]);

  const unplacedNodes = useMemo(
    () => (topology?.nodes ?? []).filter((n) => n.latitude == null || n.longitude == null),
    [topology?.nodes],
  );

  if (isLoading || !user || !canRead) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-mc-bg text-sm text-mc-text-secondary">
        Loading Site Network Monitoring...
      </div>
    );
  }

  const site = topology?.site ?? null;
  const summary = topology?.summary ?? {
    totalNodes: 0,
    upCount: 0,
    warningCount: 0,
    downCount: 0,
    totalClients: 0,
    unplacedCount: 0,
  };

  const renderNodeDirectory = (closeOnSelect = false) => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-mc-border px-3.5 py-2.5">
        <div className="text-xs font-bold text-mc-text">
          {t(`Perangkat Site (${filteredNodes.length})`, `Site Nodes (${filteredNodes.length})`)}
        </div>
        <div className="flex items-center gap-1">
          {(['ALL', 'DOWN', 'WARNING', 'UP'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-ctrl px-2 py-0.5 font-mono text-[10px] font-bold transition ${
                statusFilter === st
                  ? 'bg-mc-accent text-white'
                  : 'bg-mc-secondary text-mc-text-secondary hover:text-mc-text'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {unplacedNodes.length > 0 && (
        <div className="border-b border-status-warning-border bg-status-warning-bg/60 px-3.5 py-2 text-[11px] text-status-warning">
          <strong>{unplacedNodes.length}</strong>{' '}
          {t(
            'perangkat belum punya koordinat peta. Klik ikon Pin untuk menempatkannya.',
            'devices have no map coordinates yet. Click Pin to place on map.',
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 divide-y divide-mc-border overflow-y-auto">
        {filteredNodes.length === 0 ? (
          <div className="p-6 text-center text-xs text-mc-text-secondary">
            {t('Tidak ada perangkat pada filter ini.', 'No devices match this filter.')}
          </div>
        ) : (
          filteredNodes.map((n) => {
            const isSelected = n.id === selectedAssetId;
            const isUnplaced = n.latitude == null || n.longitude == null;
            const dotColor =
              n.status === 'DOWN'
                ? 'bg-[#ef4444]'
                : n.status === 'WARNING'
                  ? 'bg-[#f59e0b]'
                  : 'bg-[#22d3ee]';
            return (
              <div
                key={n.id}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 transition ${
                  isSelected ? 'bg-mc-accent-soft/70' : 'hover:bg-mc-secondary/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAssetId(n.id);
                    if (closeOnSelect) setMobileListOpen(false);
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
                    <span className="truncate text-xs font-bold text-mc-text">
                      {n.displayName}
                    </span>
                    <span className="rounded bg-mc-secondary px-1 py-0.2 font-mono text-[9.5px] font-semibold text-mc-text-secondary">
                      {n.deviceType}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-mc-text-secondary tabular-nums">
                    <span>{n.ipAddress}</span>
                    <span>·</span>
                    <span>{n.pingMs != null ? `${n.pingMs.toFixed(0)}ms` : '—'}</span>
                    <span>·</span>
                    <span>{n.clientCount} cl</span>
                  </div>
                </button>

                {canManage && isUnplaced && (
                  <button
                    type="button"
                    onClick={() => {
                      setPinningAssetId(n.id);
                      if (closeOnSelect) setMobileListOpen(false);
                    }}
                    className="tactile-btn-primary inline-flex shrink-0 items-center gap-1 rounded-ctrl px-2 py-1 text-[10.5px] font-bold"
                  >
                    <MapPin className="h-3 w-3" />
                    <span>Pin</span>
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <AppShell
      liveConnected={liveConnected}
      breadcrumb="Site Network Monitoring"
      actions={[
        {
          id: 'net-layer-cycle',
          label: `Layer: ${layer.toUpperCase()}`,
          shortLabel: layer.toUpperCase(),
          icon: Network,
          variant: 'secondary',
          primaryMobile: true,
          onClick: () => {
            const order: NetworkMapLayer[] = ['topology', 'satellite', 'terrain'];
            setLayer(order[(order.indexOf(layer) + 1) % order.length]);
          },
        },
        {
          id: 'net-mobile-list',
          label: t(`Daftar Node (${summary.totalNodes})`, `Nodes (${summary.totalNodes})`),
          shortLabel: `Nodes (${summary.totalNodes})`,
          icon: List,
          variant: 'primary',
          hidden: !isMobileLayout,
          primaryMobile: true,
          onClick: () => setMobileListOpen(true),
        },
        {
          id: 'net-filter-down',
          label: t(`Filter DOWN (${summary.downCount})`, `DOWN (${summary.downCount})`),
          icon: AlertOctagon,
          variant: statusFilter === 'DOWN' ? 'danger' : 'secondary',
          onClick: () => setStatusFilter((prev) => (prev === 'DOWN' ? 'ALL' : 'DOWN')),
        },
        {
          id: 'net-refresh',
          label: t('Muat Ulang', 'Refresh'),
          icon: RefreshCw,
          variant: 'secondary',
          onClick: () => void loadTopology(),
        },
      ]}
    >
      {/* Header + Site Selector + Collector Heartbeat Pill */}
      <div
        className={`mb-4 flex flex-col justify-between gap-3 ${
          isMobileLayout ? '' : 'md:flex-row md:items-end'
        }`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1
              className={`font-bold leading-tight tracking-tight text-mc-text ${
                isMobileLayout ? 'text-xl' : 'text-[26px]'
              }`}
            >
              Site Network Infrastructure Map
            </h1>
            {site && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-ctrl border px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                  site.collectorOk
                    ? 'border-status-success-border bg-status-success-bg text-status-success'
                    : 'border-status-critical-border bg-status-critical-bg text-status-critical'
                }`}
              >
                {site.collectorOk ? (
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {site.collectorOk
                    ? t('Collector Online', 'Collector Online')
                    : t('Site Collector Disconnected', 'Site Collector Disconnected')}
                </span>
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-mc-text-secondary sm:text-sm">
            {t(
              'Pemantauan real-time topologi jaringan tambang (Outbound Push LibreNMS / Local Probe), metrik ping/jitter, daftar client, & Map-to-Ticket.',
              'Real-time mining site network topology (Outbound Push LibreNMS / Local Probe), ping/jitter telemetry, clients & Map-to-Ticket.',
            )}
          </p>
        </div>

        {(topology?.sites?.length ?? 0) > 1 && (
          <div className="w-full md:w-56">
            <SelectInput
              value={siteCode}
              onChange={(e) => {
                setSiteCode(e.target.value);
                void loadTopology(e.target.value);
              }}
              aria-label="Select monitoring site"
              className="py-1.5 text-xs"
            >
              {topology!.sites.map((s) => (
                <option key={s.id} value={s.code}>
                  {s.name} ({s.collectorOk ? 'Online' : 'Offline'})
                </option>
              ))}
            </SelectInput>
          </div>
        )}
      </div>

      {/* Collector Disconnected Alert Banner (>120s without heartbeat) */}
      {site && !site.collectorOk && (
        <div
          role="alert"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-card border-2 border-status-critical-border bg-status-critical-bg px-4 py-3 text-xs text-status-critical shadow-sm"
        >
          <div className="flex items-center gap-2.5">
            <WifiOff className="h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <div className="font-bold">
                {t(
                  `Site Collector Disconnected — ${site.name} (${site.code})`,
                  `Site Collector Disconnected — ${site.name} (${site.code})`,
                )}
              </div>
              <div className="mt-0.5 opacity-90">
                {t(
                  `Heartbeat terakhir: ${
                    site.lastHeartbeat
                      ? new Date(site.lastHeartbeat).toLocaleString()
                      : 'Belum pernah terhubung'
                  } (> 120 detik). Data peta menampilkan snapshot terakhir.`,
                  `Last heartbeat: ${
                    site.lastHeartbeat
                      ? new Date(site.lastHeartbeat).toLocaleString()
                      : 'Never'
                  } (> 120s). Map displays last known telemetry.`,
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Telemetry Summary Strip */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <ClayCard className="px-3 py-2.5">
          <div className="text-[10.5px] font-semibold uppercase text-mc-text-secondary">
            Total Nodes
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xl font-bold text-mc-text tabular-nums">
            <Network className="h-4 w-4 text-mc-accent" />
            <span>{summary.totalNodes}</span>
          </div>
        </ClayCard>
        <ClayCard className="px-3 py-2.5">
          <div className="text-[10.5px] font-semibold uppercase text-status-success">
            UP (Cyan)
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xl font-bold text-status-success tabular-nums">
            <CheckCircle2 className="h-4 w-4" />
            <span>{summary.upCount}</span>
          </div>
        </ClayCard>
        <ClayCard className="px-3 py-2.5">
          <div className="text-[10.5px] font-semibold uppercase text-status-warning">
            WARNING
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xl font-bold text-status-warning tabular-nums">
            <AlertTriangle className="h-4 w-4" />
            <span>{summary.warningCount}</span>
          </div>
        </ClayCard>
        <ClayCard className="px-3 py-2.5">
          <div className="text-[10.5px] font-semibold uppercase text-status-critical">
            DOWN
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xl font-bold text-status-critical tabular-nums">
            <AlertOctagon className="h-4 w-4" />
            <span>{summary.downCount}</span>
          </div>
        </ClayCard>
        <ClayCard className="col-span-2 px-3 py-2.5 sm:col-span-1">
          <div className="text-[10.5px] font-semibold uppercase text-mc-text-secondary">
            Total Clients
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xl font-bold text-mc-text tabular-nums">
            <Users className="h-4 w-4 text-mc-accent" />
            <span>{summary.totalClients}</span>
          </div>
        </ClayCard>
      </div>

      {/* Empty State Onboarding when no collector has pushed yet */}
      {!loading && summary.totalNodes === 0 ? (
        <ClayCard className="p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-start">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-card border border-cyan-400/40 bg-cyan-500/10 text-cyan-500">
              <Terminal className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <h2 className="text-base font-bold text-mc-text">
                {t(
                  'Menunggu Telemetry Push dari Site Collector / Laptop Lokal',
                  'Waiting for Telemetry Push from Site Collector / Local Laptop',
                )}
              </h2>
              <p className="text-xs leading-relaxed text-mc-text-secondary">
                {t(
                  'Jalankan script bridge di laptop lokal (jaringan rumahan) atau mini-server LibreNMS di site untuk mulai mengirim data jaringan secara real-time:',
                  'Run the bridge script on your local laptop (home LAN) or on-premise LibreNMS mini-server to stream real-time telemetry:',
                )}
              </p>
              <div className="space-y-1.5 rounded-ctrl border border-mc-border bg-[#0b1623] p-3 font-mono text-[11px] text-cyan-200">
                <div># 1. Uji langsung LAN/Wi-Fi rumah dari laptop Anda:</div>
                <div className="text-white">
                  node scripts/librenms-bridge/bridge.mjs --mode=local-probe
                </div>
                <div className="pt-1.5"># 2. Atau simulasi topologi site tambang (6 node + LLDP links):</div>
                <div className="text-white">
                  node scripts/librenms-bridge/bridge.mjs --mode=simulate
                </div>
              </div>
            </div>
          </div>
        </ClayCard>
      ) : (
        <div
          className={`grid gap-4 ${
            isMobileLayout ? 'grid-cols-1' : 'lg:grid-cols-[1fr_320px]'
          }`}
        >
          {/* Main Interactive Leaflet Map */}
          <div
            className={
              isMobileLayout
                ? 'h-[62dvh] min-h-[380px] w-full'
                : 'h-[calc(100vh-300px)] min-h-[500px] w-full'
            }
          >
            <NetworkMap
              nodes={filteredNodes}
              links={topology?.links ?? []}
              layer={layer}
              onLayerChange={setLayer}
              selectedAssetId={selectedAssetId}
              onSelectAsset={setSelectedAssetId}
              pinningAssetId={pinningAssetId}
              onStartPinAsset={setPinningAssetId}
              onPinCoordinates={handlePinCoordinates}
              canManage={canManage}
              canCreateTicket={canCreateTicket}
              isMobileLayout={isMobileLayout}
              t={t}
            />
          </div>

          {/* Desktop Side Node Directory Panel */}
          {!isMobileLayout && (
            <Panel className="h-[calc(100vh-300px)] min-h-[500px] overflow-hidden">
              {renderNodeDirectory(false)}
            </Panel>
          )}
        </div>
      )}

      {/* Mobile Slide-Up Node Directory Sheet */}
      {isMobileLayout && mobileListOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-mc-sheet="open"
          className="fixed inset-0 z-[70] flex items-end bg-[#0D1520]/60 backdrop-blur-[4px]"
          onClick={() => setMobileListOpen(false)}
        >
          <div
            className="glass-sheet safe-pb flex h-[78dvh] w-full flex-col overflow-hidden rounded-t-[20px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-mc-border px-4 py-3">
              <span className="text-sm font-bold text-mc-text">
                {t('Daftar Perangkat Jaringan', 'Network Devices')}
              </span>
              <button
                type="button"
                onClick={() => setMobileListOpen(false)}
                className="tactile-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-ctrl"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {renderNodeDirectory(true)}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
