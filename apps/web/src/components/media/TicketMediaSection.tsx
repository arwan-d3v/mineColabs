'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Clock,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Trash2,
  Upload,
  WifiOff,
} from 'lucide-react';
import {
  MediaAttachmentDto,
  MediaCategory,
  MediaEntityType,
} from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import { FieldLabel, SelectInput, TextInput } from '@/components/ui/FormControls';
import { GlassModal, Panel } from '@/components/ui/Surface';
import { apiFetch, isNetworkOrOfflineError } from '@/lib/api';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';
import {
  SYNC_COMPLETED_EVENT,
  useOfflineSync,
} from '@/lib/offline-sync-context';

interface TicketMediaSectionProps {
  ticketId: string;
  ticketCode: string;
  canUpload: boolean;
  isTerminalLocked: boolean;
}

const CATEGORY_LABELS: Record<MediaCategory, { label: string; tone: string }> = {
  [MediaCategory.BEFORE]: {
    label: 'BEFORE',
    tone: 'border-status-warning-border bg-status-warning-bg text-status-warning',
  },
  [MediaCategory.PROGRESS]: {
    label: 'PROGRESS',
    tone: 'border-status-info-border bg-status-info-bg text-status-info',
  },
  [MediaCategory.AFTER]: {
    label: 'AFTER',
    tone: 'border-status-success-border bg-status-success-bg text-status-success',
  },
  [MediaCategory.DOCUMENT]: {
    label: 'DOCUMENT',
    tone: 'border-mc-border bg-mc-secondary text-mc-text-secondary',
  },
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function TicketMediaSection({
  ticketId,
  ticketCode,
  canUpload,
  isTerminalLocked,
}: TicketMediaSectionProps) {
  const { t } = useI18n();
  const { confirm, toast } = useFeedback();
  const { isOnline, outbox, enqueueMutation, readCache, writeCache } = useOfflineSync();

  const [attachments, setAttachments] = useState<MediaAttachmentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [filterCat, setFilterCat] = useState<'ALL' | MediaCategory>('ALL');

  // Upload form state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [category, setCategory] = useState<MediaCategory>(MediaCategory.PROGRESS);
  const [caption, setCaption] = useState('');
  const [attachGps, setAttachGps] = useState(true);

  // Lightbox modal state
  const [previewItem, setPreviewItem] = useState<MediaAttachmentDto | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const cacheKey = `media:ticket:${ticketId}`;

  const loadAttachments = useCallback(async () => {
    try {
      const list = await apiFetch<MediaAttachmentDto[]>(
        `/media?entityType=${MediaEntityType.TICKET}&entityId=${encodeURIComponent(ticketId)}`,
      );
      setAttachments(list);
      await writeCache(cacheKey, list);
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        const cached = await readCache<MediaAttachmentDto[]>(cacheKey);
        if (cached) setAttachments(cached);
      }
    } finally {
      setLoading(false);
    }
  }, [ticketId, cacheKey, readCache, writeCache]);

  useEffect(() => {
    void loadAttachments();
  }, [loadAttachments]);

  // Refresh gallery automatically when offline outbox finishes syncing
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSynced = () => {
      void loadAttachments();
    };
    window.addEventListener(SYNC_COMPLETED_EVENT, onSynced);
    return () => window.removeEventListener(SYNC_COMPLETED_EVENT, onSynced);
  }, [loadAttachments]);

  // Manage local object URL lifecycle for selected file preview
  useEffect(() => {
    if (!selectedFile || selectedFile.type === 'application/pdf') {
      setLocalPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setLocalPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  // Pending offline media uploads for this ticket
  const pendingOfflineUploads = useMemo(
    () =>
      outbox.filter(
        (item) =>
          item.kind === 'MEDIA_UPLOAD' &&
          item.entityType === MediaEntityType.TICKET &&
          item.entityId === ticketId,
      ),
    [outbox, ticketId],
  );

  const filteredAttachments = useMemo(() => {
    if (filterCat === 'ALL') return attachments;
    return attachments.filter((a) => a.category === filterCat);
  }, [attachments, filterCat]);

  const handleFilePicked = (file: File | null) => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      toast({
        tone: 'danger',
        title: t('Ukuran File Terlalu Besar', 'File Too Large'),
        description: t(
          'Maksimum ukuran lampiran adalah 15 MB per file.',
          'Maximum attachment size is 15 MB per file.',
        ),
      });
      return;
    }
    setSelectedFile(file);
    if (
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf')
    ) {
      setCategory(MediaCategory.DOCUMENT);
    }
  };

  const captureGps = async (): Promise<{
    lat?: number;
    lng?: number;
    accuracy?: number;
  }> => {
    if (!attachGps || typeof navigator === 'undefined' || !navigator.geolocation) {
      return {};
    }
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 3500,
        }),
      );
      return {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: Math.round(pos.coords.accuracy),
      };
    } catch {
      return {};
    }
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;

    setUploading(true);
    try {
      const gps = await captureGps();
      const capturedAt = new Date().toISOString();

      const metaPayload: Record<string, unknown> = {
        entityType: MediaEntityType.TICKET,
        entityId: ticketId,
        category,
        caption: caption.trim() || undefined,
        capturedAt,
        ...(gps.lat !== undefined ? { gpsLat: gps.lat } : {}),
        ...(gps.lng !== undefined ? { gpsLng: gps.lng } : {}),
        ...(gps.accuracy !== undefined ? { gpsAccuracyM: gps.accuracy } : {}),
      };

      if (!isOnline) {
        await enqueueMutation({
          kind: 'MEDIA_UPLOAD',
          label: `Upload ${category} (${ticketCode})`,
          method: 'POST',
          path: '/media/upload',
          payload: metaPayload,
          fileBlob: selectedFile,
          fileName: selectedFile.name,
          fileType: selectedFile.type,
          entityType: MediaEntityType.TICKET,
          entityId: ticketId,
        });
        setSelectedFile(null);
        setCaption('');
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (cameraInputRef.current) cameraInputRef.current.value = '';
        return;
      }

      const fd = new FormData();
      fd.append('file', selectedFile, selectedFile.name);
      for (const [k, v] of Object.entries(metaPayload)) {
        if (v !== undefined && v !== null) fd.append(k, String(v));
      }

      try {
        const uploaded = await apiFetch<MediaAttachmentDto>('/media/upload', {
          method: 'POST',
          body: fd,
        });
        setAttachments((prev) => {
          const next = [uploaded, ...prev];
          void writeCache(cacheKey, next);
          return next;
        });
        setSelectedFile(null);
        setCaption('');
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (cameraInputRef.current) cameraInputRef.current.value = '';
        toast({
          tone: 'success',
          title: t('Lampiran Berhasil Diunggah', 'Attachment Uploaded'),
          description: `${uploaded.originalFilename} (${formatFileSize(uploaded.sizeBytes)})`,
        });
      } catch (err) {
        if (isNetworkOrOfflineError(err)) {
          await enqueueMutation({
            kind: 'MEDIA_UPLOAD',
            label: `Upload ${category} (${ticketCode})`,
            method: 'POST',
            path: '/media/upload',
            payload: metaPayload,
            fileBlob: selectedFile,
            fileName: selectedFile.name,
            fileType: selectedFile.type,
            entityType: MediaEntityType.TICKET,
            entityId: ticketId,
          });
          setSelectedFile(null);
          setCaption('');
        } else {
          throw err;
        }
      }
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Mengunggah Lampiran', 'Upload Failed'),
        description: err instanceof Error ? err.message : 'Upload error',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (att: MediaAttachmentDto) => {
    const ok = await confirm({
      tone: 'danger',
      title: t('Hapus Lampiran Media?', 'Delete Media Attachment?'),
      description: t(
        `File "${att.originalFilename}" (${att.category}) akan dihapus permanen dari Work Order ini.`,
        `File "${att.originalFilename}" (${att.category}) will be permanently removed from this Work Order.`,
      ),
      confirmLabel: t('Ya, Hapus Lampiran', 'Yes, Delete'),
    });
    if (!ok) return;

    try {
      await apiFetch(`/media/${att.id}`, { method: 'DELETE' });
      setAttachments((prev) => {
        const next = prev.filter((item) => item.id !== att.id);
        void writeCache(cacheKey, next);
        return next;
      });
      if (previewItem?.id === att.id) setPreviewItem(null);
      toast({ tone: 'info', title: t('Lampiran Dihapus', 'Attachment Deleted') });
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Menghapus', 'Delete Failed'),
        description: err instanceof Error ? err.message : 'Delete error',
      });
    }
  };

  return (
    <Panel className="scroll-mt-20 overflow-hidden">
      <div
        id="sec-6-media"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-mc-border bg-mc-secondary/45 px-5 py-3.5"
      >
        <h2 className="flex items-center gap-2 text-base font-semibold text-mc-text">
          <Camera className="h-4 w-4 text-mc-accent" aria-hidden="true" />
          <span>6. Field Photos &amp; Documents</span>
        </h2>
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', ...Object.values(MediaCategory)] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(cat)}
              className={`rounded-ctrl px-2 py-0.5 font-mono text-[10.5px] font-semibold transition ${
                filterCat === cat
                  ? 'tactile-btn-primary'
                  : 'border border-mc-border bg-mc-surface text-mc-text-secondary hover:text-mc-text'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Pending Offline Media Queue Banner */}
      {pendingOfflineUploads.length > 0 && (
        <div className="flex items-center gap-2 border-b border-status-warning-border bg-status-warning-bg px-5 py-2.5 text-xs text-status-warning">
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {t(
              `${pendingOfflineUploads.length} lampiran tersimpan di antrean offline dan akan otomatis terunggah saat sinyal kembali.`,
              `${pendingOfflineUploads.length} attachment(s) queued in IndexedDB and will auto-upload when online.`,
            )}
          </span>
        </div>
      )}

      {/* Gallery Grid */}
      <div className="p-4">
        {loading ? (
          <div className="py-6 text-center text-xs text-mc-text-secondary">
            {t('Memuat galeri dokumentasi lapangan…', 'Loading field media gallery…')}
          </div>
        ) : filteredAttachments.length === 0 && pendingOfflineUploads.length === 0 ? (
          <div className="rounded-card border border-dashed border-mc-border py-6 text-center text-xs text-mc-text-secondary">
            {t(
              'Belum ada foto BEFORE / PROGRESS / AFTER atau dokumen PDF terlampir.',
              'No BEFORE / PROGRESS / AFTER photos or PDF documents attached yet.',
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {/* Offline pending placeholders */}
            {pendingOfflineUploads.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-card border border-dashed border-status-warning-border bg-status-warning-bg/50 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="rounded-ctrl border border-status-warning-border bg-mc-surface px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-status-warning">
                    PENDING SYNC
                  </span>
                  <span className="font-mono text-[10px] text-mc-text-secondary">
                    {String(item.payload.category || 'MEDIA')}
                  </span>
                </div>
                <div className="my-3 flex items-center gap-2 text-mc-text">
                  <Upload className="h-4 w-4 shrink-0 text-status-warning" />
                  <span className="truncate font-medium">{item.fileName}</span>
                </div>
                <div className="font-mono text-[10px] text-mc-text-secondary tabular-nums">
                  {new Date(item.createdAt).toLocaleTimeString()}
                </div>
              </div>
            ))}

            {/* Uploaded attachments with signed URLs */}
            {filteredAttachments.map((att) => {
              const isPdf = att.mimeType === 'application/pdf';
              const catMeta = CATEGORY_LABELS[att.category];
              return (
                <div
                  key={att.id}
                  className="group relative flex flex-col overflow-hidden rounded-card border border-mc-border bg-mc-secondary/35 transition hover:border-mc-accent"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewItem(att)}
                    className="relative block aspect-[4/3] w-full overflow-hidden bg-mc-secondary text-left"
                  >
                    {isPdf ? (
                      <div className="flex h-full flex-col items-center justify-center gap-1.5 p-3 text-mc-text-secondary">
                        <FileText className="h-8 w-8 text-mc-accent" aria-hidden="true" />
                        <span className="line-clamp-2 text-center font-mono text-[10.5px] font-semibold text-mc-text">
                          {att.originalFilename}
                        </span>
                      </div>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={att.thumbUrl || att.url}
                        alt={att.caption || att.originalFilename}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                      />
                    )}
                    <span
                      className={`absolute left-2 top-2 rounded-ctrl border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${catMeta.tone}`}
                    >
                      {catMeta.label}
                    </span>
                    {att.gpsLat !== null && att.gpsLng !== null && (
                      <span
                        title={`${att.gpsLat.toFixed(5)}, ${att.gpsLng.toFixed(5)}`}
                        className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-0.5 rounded-ctrl bg-[#0F172A]/75 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-white"
                      >
                        <MapPin className="h-2.5 w-2.5" aria-hidden="true" />
                        GPS
                      </span>
                    )}
                  </button>

                  <div className="flex items-start justify-between gap-1.5 p-2 text-[11px]">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-mc-text">
                        {att.caption || att.originalFilename}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 font-mono text-[10px] text-mc-text-secondary tabular-nums">
                        <span>{formatFileSize(att.sizeBytes)}</span>
                        <span>·</span>
                        <span>{new Date(att.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                    {canUpload && !isTerminalLocked && (
                      <button
                        type="button"
                        onClick={() => handleDelete(att)}
                        aria-label={`Delete ${att.originalFilename}`}
                        className="rounded-ctrl p-1 text-mc-text-secondary hover:bg-status-critical-bg hover:text-status-critical"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload Composer */}
      {canUpload && !isTerminalLocked && (
        <form
          onSubmit={handleUpload}
          className="space-y-3 border-t border-mc-border bg-mc-secondary/30 p-4"
        >
          <div className="flex flex-wrap items-center gap-2">
            {/* Hidden file & mobile camera inputs */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,application/pdf"
              onChange={(e) => handleFilePicked(e.target.files?.[0] ?? null)}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => handleFilePicked(e.target.files?.[0] ?? null)}
              className="hidden"
            />

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => cameraInputRef.current?.click()}
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('Ambil Foto', 'Take Photo')}</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('Pilih JPG / PNG / HEIC / PDF', 'Choose File / PDF')}</span>
            </Button>

            <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-mc-text-secondary">
              <input
                type="checkbox"
                checked={attachGps}
                onChange={(e) => setAttachGps(e.target.checked)}
                className="h-3.5 w-3.5 accent-[var(--mc-accent)]"
              />
              <MapPin className="h-3 w-3 text-mc-accent" aria-hidden="true" />
              <span>{t('Sematkan GPS', 'Geotag GPS')}</span>
            </label>
          </div>

          {selectedFile && (
            <div className="flex flex-col gap-3 rounded-card border border-mc-border bg-mc-surface p-3 sm:flex-row sm:items-center">
              {localPreviewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={localPreviewUrl}
                  alt="Preview"
                  className="h-16 w-20 shrink-0 rounded-ctrl border border-mc-border object-cover"
                />
              ) : (
                <div className="flex h-16 w-20 shrink-0 items-center justify-center rounded-ctrl border border-mc-border bg-mc-secondary text-mc-accent">
                  <FileText className="h-6 w-6" />
                </div>
              )}

              <div className="grid flex-1 gap-2 sm:grid-cols-3">
                <div>
                  <FieldLabel htmlFor="media-cat">
                    {t('Label Tahap', 'Stage Label')}
                  </FieldLabel>
                  <SelectInput
                    id="media-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as MediaCategory)}
                    className="text-xs"
                  >
                    <option value={MediaCategory.BEFORE}>BEFORE (Sebelum)</option>
                    <option value={MediaCategory.PROGRESS}>PROGRESS (Proses)</option>
                    <option value={MediaCategory.AFTER}>AFTER (Sesudah)</option>
                    <option value={MediaCategory.DOCUMENT}>DOCUMENT (PDF / LOTO)</option>
                  </SelectInput>
                </div>

                <div className="sm:col-span-2">
                  <FieldLabel htmlFor="media-cap">
                    {t('Keterangan Lapangan', 'Field Caption')}
                  </FieldLabel>
                  <TextInput
                    id="media-cap"
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder={t(
                      'Contoh: Kondisi seal pompa bocor sebelum penggantian',
                      'e.g. Hydraulic seal leak before replacement',
                    )}
                    className="text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setSelectedFile(null)}
                >
                  {t('Batal', 'Cancel')}
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={uploading}>
                  {uploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isOnline
                      ? t('Unggah', 'Upload')
                      : t('Simpan Offline', 'Queue Offline')}
                  </span>
                </Button>
              </div>
            </div>
          )}
        </form>
      )}

      {/* Full-Resolution Lightbox Modal */}
      <GlassModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.caption || previewItem?.originalFilename || 'Media Preview'}
        subtitle={
          previewItem
            ? `${previewItem.category} · ${formatFileSize(previewItem.sizeBytes)} · ${previewItem.mimeType}`
            : undefined
        }
      >
        {previewItem && (
          <div className="space-y-4">
            {previewItem.mimeType === 'application/pdf' ? (
              <div className="flex flex-col items-center gap-3 rounded-card border border-mc-border bg-mc-secondary/40 p-6 text-center">
                <FileText className="h-12 w-12 text-mc-accent" />
                <div className="text-sm font-semibold text-mc-text">
                  {previewItem.originalFilename}
                </div>
                <a
                  href={previewItem.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-ctrl px-4 py-2 text-xs font-semibold"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{t('Buka Dokumen PDF (Signed URL)', 'Open PDF Document')}</span>
                </a>
              </div>
            ) : (
              <div className="overflow-hidden rounded-card border border-mc-border bg-[#0F172A]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewItem.url}
                  alt={previewItem.caption || previewItem.originalFilename}
                  className="max-h-[60vh] w-full object-contain"
                />
              </div>
            )}

            <div className="grid gap-2 rounded-card border border-mc-border bg-mc-secondary/40 p-3 text-xs sm:grid-cols-2">
              <div>
                <div className="text-[10.5px] font-semibold uppercase text-mc-text-secondary">
                  {t('Diunggah Oleh', 'Uploaded By')}
                </div>
                <div className="font-semibold text-mc-text">
                  {previewItem.uploadedBy?.fullName || '—'}
                </div>
              </div>
              <div>
                <div className="text-[10.5px] font-semibold uppercase text-mc-text-secondary">
                  {t('Waktu Pengambilan', 'Captured At')}
                </div>
                <div className="flex items-center gap-1 font-mono text-[11px] text-mc-text tabular-nums">
                  <Clock className="h-3 w-3 text-mc-accent" />
                  {new Date(previewItem.capturedAt || previewItem.createdAt).toLocaleString()}
                </div>
              </div>
              {previewItem.gpsLat !== null && previewItem.gpsLng !== null && (
                <div className="sm:col-span-2">
                  <div className="text-[10.5px] font-semibold uppercase text-mc-text-secondary">
                    GPS Geotag
                  </div>
                  <div className="font-mono text-[11px] text-mc-accent tabular-nums">
                    {previewItem.gpsLat.toFixed(6)}, {previewItem.gpsLng.toFixed(6)}
                    {previewItem.gpsAccuracyM !== null
                      ? ` (±${previewItem.gpsAccuracyM}m)`
                      : ''}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-between gap-2 border-t border-mc-border pt-3">
              <a
                href={previewItem.url}
                target="_blank"
                rel="noopener noreferrer"
                className="tactile-btn-secondary inline-flex items-center gap-1.5 rounded-ctrl px-3 py-1.5 text-xs font-semibold text-mc-text"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{t('Buka Asli', 'Open Original')}</span>
              </a>
              <Button variant="secondary" size="sm" onClick={() => setPreviewItem(null)}>
                {t('Tutup', 'Close')}
              </Button>
            </div>
          </div>
        )}
      </GlassModal>
    </Panel>
  );
}
