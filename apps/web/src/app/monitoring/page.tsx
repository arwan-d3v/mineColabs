'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Link2,
  List,
  MapPin,
  Network,
  Plus,
  Radio,
  RefreshCw,
  Terminal,
  Trash2,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import {
  NetworkAssetDto,
  NetworkDeviceType,
  NetworkLinkDto,
  NetworkLinkType,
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
import { Button } from '@/components/ui/Button';
import { FieldLabel, SelectInput, TextInput } from '@/components/ui/FormControls';
import { ClayCard, GlassModal, Panel } from '@/components/ui/Surface';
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
  const { toast, confirm } = useFeedback();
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
  const [visibleLinkTypes, setVisibleLinkTypes] = useState<Record<NetworkLinkType, boolean>>({
    LAN: true,
    WLAN: true,
    MESH: true,
  });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [pinningAssetId, setPinningAssetId] = useState<string | null>(null);
  const [mobileListOpen, setMobileListOpen] = useState(false);

  // Manual Link Manager Modal state
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkFromId, setLinkFromId] = useState('');
  const [linkToId, setLinkToId] = useState('');
  const [linkType, setLinkType] = useState<NetworkLinkType>('LAN');
  const [linkLocalPort, setLinkLocalPort] = useState('');
  const [linkRemotePort, setLinkRemotePort] = useState('');
  const [linkSignalDbm, setLinkSignalDbm] = useState('');
  const [savingLink, setSavingLink] = useState(false);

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

  const handleUpdateAsset = useCallback(
    async (
      assetId: string,
      patch: { displayName: string; deviceType: NetworkDeviceType; siteArea: string },
    ) => {
      try {
        await apiFetch<NetworkAssetDto>(`/monitoring/assets/${assetId}`, {
          method: 'PATCH',
          body: JSON.stringify(patch),
        });
        void triggerHaptic('success');
        toast({
          tone: 'success',
          title: t('Perangkat Diperbarui', 'Device Updated'),
          description: `${patch.displayName} (${patch.deviceType})`,
        });
        await loadTopology();
      } catch (err) {
        toast({
          tone: 'danger',
          title: t('Gagal Memperbarui Perangkat', 'Failed to Update Device'),
          description: err instanceof Error ? err.message : 'Error',
        });
      }
    },
    [toast, t, loadTopology],
  );

  const handleDeleteAsset = useCallback(
    async (assetId: string) => {
      const target = topology?.nodes.find((n) => n.id === assetId);
      const ok = await confirm({
        title: t('Hapus Perangkat dari Peta?', 'Delete Node from Topology?'),
        description: t(
          `Perangkat "${target?.displayName ?? assetId}" beserta link terkait akan dihapus dari peta site.`,
          `Node "${target?.displayName ?? assetId}" and its attached links will be removed from the topology.`,
        ),
        confirmLabel: t('Hapus Node', 'Delete Node'),
        tone: 'danger',
      });
      if (!ok) return;

      try {
        await apiFetch<{ deleted: boolean }>(`/monitoring/assets/${assetId}`, {
          method: 'DELETE',
        });
        setSelectedAssetId((prev) => (prev === assetId ? null : prev));
        void triggerHaptic('success');
        toast({
          tone: 'success',
          title: t('Perangkat Dihapus', 'Node Removed'),
        });
        await loadTopology();
      } catch (err) {
        toast({
          tone: 'danger',
          title: t('Gagal Menghapus Perangkat', 'Failed to Delete Node'),
          description: err instanceof Error ? err.message : 'Error',
        });
      }
    },
    [topology?.nodes, confirm, toast, t, loadTopology],
  );

  const handleCreateManualLink = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!linkFromId || !linkToId || linkFromId === linkToId) {
        toast({
          tone: 'warning',
          title: t('Pilih 2 Node Berbeda', 'Select Two Distinct Nodes'),
        });
        return;
      }
      setSavingLink(true);
      try {
        const parsedSignal =
          linkSignalDbm.trim() !== '' && Number.isFinite(Number(linkSignalDbm))
            ? Number(linkSignalDbm)
            : undefined;
        await apiFetch<NetworkLinkDto>('/monitoring/links', {
          method: 'POST',
          body: JSON.stringify({
            fromAssetId: linkFromId,
            toAssetId: linkToId,
            linkType,
            localPort: linkLocalPort.trim() || undefined,
            remotePort: linkRemotePort.trim() || undefined,
            ...(parsedSignal !== undefined ? { signalDbm: parsedSignal } : {}),
          }),
        });
        setLinkLocalPort('');
        setLinkRemotePort('');
        setLinkSignalDbm('');
        void triggerHaptic('success');
        toast({
          tone: 'success',
          title: t(`Link ${linkType} Disimpan`, `${linkType} Link Saved`),
        });
        await loadTopology();
      } catch (err) {
        toast({
          tone: 'danger',
          title: t('Gagal Menyimpan Link', 'Failed to Save Link'),
          description: err instanceof Error ? err.message : 'Error',
        });
      } finally {
        setSavingLink(false);
      }
    },
    [
      linkFromId,
      linkToId,
      linkType,
      linkLocalPort,
      linkRemotePort,
      linkSignalDbm,
      toast,
      t,
      loadTopology,
    ],
  );

  const handleDeleteLink = useCallback(
    async (linkId: string) => {
      try {
        await apiFetch<{ deleted: boolean }>(`/monitoring/links/${linkId}`, {
          method: 'DELETE',
        });
        void triggerHaptic('success');
        toast({
          tone: 'success',
          title: t('Link Dihapus', 'Link Removed'),
        });
        await loadTopology();
      } catch (err) {
        toast({
          tone: 'danger',
          title: t('Gagal Menghapus Link', 'Failed to Delete Link'),
          description: err instanceof Error ? err.message : 'Error',
        });
      }
    },
    [toast, t, loadTopology],
  );

  const handleToggleLinkType = useCallback((type: NetworkLinkType) => {
    setVisibleLinkTypes((prev) => ({ ...prev, [type]: !prev[type] }));
  }, []);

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
          id: 'net-manage-links',
          label: t(
            `Kelola Link (${topology?.links?.length ?? 0})`,
            `Links (${topology?.links?.length ?? 0})`,
          ),
          shortLabel: 'Links',
          icon: Link2,
          variant: 'secondary',
          hidden: !canManage || summary.totalNodes < 2,
          onClick: () => {
            const nodesList = topology?.nodes ?? [];
            if (!linkFromId && nodesList[0]) setLinkFromId(nodesList[0].id);
            if (!linkToId && nodesList[1]) setLinkToId(nodesList[1].id);
            setLinkModalOpen(true);
          },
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
              visibleLinkTypes={visibleLinkTypes}
              onToggleLinkType={handleToggleLinkType}
              selectedAssetId={selectedAssetId}
              onSelectAsset={setSelectedAssetId}
              pinningAssetId={pinningAssetId}
              onStartPinAsset={setPinningAssetId}
              onPinCoordinates={handlePinCoordinates}
              onUpdateAsset={handleUpdateAsset}
              onDeleteAsset={handleDeleteAsset}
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

      {/* Manual Link Manager Modal (LAN / WLAN / MESH) */}
      <GlassModal
        open={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        title={t('Kelola Link Topologi (LAN / WLAN / MESH)', 'Manage Topology Links (LAN / WLAN / MESH)')}
        subtitle={t(
          'Hubungkan perangkat yang tidak mendukung LLDP (misal router rumahan, Wi-Fi bridge, atau backhaul Mesh). Link manual dipertahankan saat full sync.',
          'Connect devices without LLDP (home routers, Wi-Fi bridges, or Mesh backhauls). Manual links persist across collector full sync.',
        )}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreateManualLink} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="link-from">
                {t('Dari Node (Source)', 'From Node (Source)')}
              </FieldLabel>
              <SelectInput
                id="link-from"
                value={linkFromId}
                onChange={(e) => setLinkFromId(e.target.value)}
                required
              >
                <option value="">-- Pilih Node --</option>
                {(topology?.nodes ?? []).map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.displayName} ({n.ipAddress})
                  </option>
                ))}
              </SelectInput>
            </div>
            <div>
              <FieldLabel htmlFor="link-to">
                {t('Ke Node (Target)', 'To Node (Target)')}
              </FieldLabel>
              <SelectInput
                id="link-to"
                value={linkToId}
                onChange={(e) => setLinkToId(e.target.value)}
                required
              >
                <option value="">-- Pilih Node --</option>
                {(topology?.nodes ?? []).map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.displayName} ({n.ipAddress})
                  </option>
                ))}
              </SelectInput>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <FieldLabel htmlFor="link-type">{t('Tipe Jalur', 'Link Type')}</FieldLabel>
              <SelectInput
                id="link-type"
                value={linkType}
                onChange={(e) => setLinkType(e.target.value as NetworkLinkType)}
              >
                <option value="LAN">LAN (Kabel / Fiber — Solid)</option>
                <option value="WLAN">WLAN (Wi-Fi / PtP — Dashed)</option>
                <option value="MESH">MESH (Backhaul — Dot-Dash)</option>
              </SelectInput>
            </div>
            <div>
              <FieldLabel htmlFor="link-local-port">Port Lokal</FieldLabel>
              <TextInput
                id="link-local-port"
                value={linkLocalPort}
                onChange={(e) => setLinkLocalPort(e.target.value)}
                placeholder="eth0 / wlan0"
              />
            </div>
            <div>
              <FieldLabel htmlFor="link-remote-port">Port Remote</FieldLabel>
              <TextInput
                id="link-remote-port"
                value={linkRemotePort}
                onChange={(e) => setLinkRemotePort(e.target.value)}
                placeholder="lan1 / mesh0"
              />
            </div>
            <div>
              <FieldLabel htmlFor="link-signal">Signal (dBm)</FieldLabel>
              <TextInput
                id="link-signal"
                type="number"
                min={-120}
                max={0}
                value={linkSignalDbm}
                onChange={(e) => setLinkSignalDbm(e.target.value)}
                placeholder="-62"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="sm" disabled={savingLink}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {savingLink
                  ? t('Menyimpan...', 'Saving...')
                  : t('Simpan Link Topologi', 'Save Topology Link')}
              </span>
            </Button>
          </div>
        </form>

        <div className="mt-5 border-t border-mc-border pt-4">
          <div className="mb-2 text-xs font-bold text-mc-text">
            {t(
              `Daftar Link Aktif (${topology?.links?.length ?? 0})`,
              `Active Links (${topology?.links?.length ?? 0})`,
            )}
          </div>
          {(topology?.links?.length ?? 0) === 0 ? (
            <div className="rounded-ctrl border border-mc-border bg-mc-secondary/40 p-4 text-center text-xs text-mc-text-secondary">
              {t(
                'Belum ada link topologi. Buat link manual di atas atau aktifkan SNMP LLDP di perangkat site.',
                'No links yet. Add a manual link above or enable SNMP LLDP on site devices.',
              )}
            </div>
          ) : (
            <div className="max-h-60 divide-y divide-mc-border overflow-y-auto rounded-ctrl border border-mc-border">
              {(topology?.links ?? []).map((l) => {
                const from = topology?.nodes.find((n) => n.id === l.fromAssetId);
                const to = topology?.nodes.find((n) => n.id === l.toAssetId);
                const lt = String(l.linkType || 'LAN').toUpperCase();
                const badgeCls =
                  lt === 'MESH'
                    ? 'border-purple-400/40 bg-purple-500/15 text-purple-400'
                    : lt === 'WLAN'
                      ? 'border-sky-400/40 bg-sky-500/15 text-sky-400'
                      : 'border-cyan-400/40 bg-cyan-500/15 text-cyan-400';
                return (
                  <div
                    key={l.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded border px-1.5 py-0.2 font-mono text-[10px] font-bold ${badgeCls}`}
                        >
                          {lt}
                        </span>
                        <span className="truncate font-semibold text-mc-text">
                          {from?.displayName ?? l.fromAssetId} ↔ {to?.displayName ?? l.toAssetId}
                        </span>
                        {l.isManual && (
                          <span className="rounded bg-mc-secondary px-1.5 py-0.2 font-mono text-[9.5px] text-mc-text-secondary">
                            Manual
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[10.5px] text-mc-text-secondary">
                        {[
                          l.localPort || l.remotePort
                            ? `${l.localPort ?? '?'} ↔ ${l.remotePort ?? '?'}`
                            : null,
                          l.signalDbm != null ? `${l.signalDbm} dBm` : null,
                          `Status: ${l.status}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteLink(l.id)}
                      className="tactile-btn-secondary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-ctrl text-status-critical hover:bg-status-critical-bg"
                      title={t('Hapus link', 'Delete link')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </GlassModal>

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
