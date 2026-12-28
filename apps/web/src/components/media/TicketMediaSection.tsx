'use client';

import { DragEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  AlertOctagon,
  Camera,
  CheckCircle2,
  CheckSquare,
  Clock,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  MapPin,
  Printer,
  RefreshCw,
  ShieldAlert,
  Square,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import {
  canRoleDeleteMedia,
  MediaAttachmentDto,
  MediaCategory,
  MediaEntityType,
} from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import { FieldLabel, SelectInput, TextInput } from '@/components/ui/FormControls';
import { GlassModal, Panel } from '@/components/ui/Surface';
import {
  apiFetch,
  apiUploadWithProgress,
  isNetworkOrOfflineError,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { getCurrentPositionNativeAware, triggerHaptic } from '@/lib/capacitor-bridge';
import { useDevice } from '@/lib/device-context';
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
  canDelete?: boolean;
  isTerminalLocked: boolean;
}

type StagedItemStatus = 'ready' | 'uploading' | 'done' | 'queued_offline' | 'error';

interface StagedMediaFile {
  id: string;
  file: File;
  previewUrl: string | null;
  checked: boolean;
  category: MediaCategory;
  caption: string;
  validationError: string | null;
  status: StagedItemStatus;
  progress: number;
  errorMessage: string | null;
}

interface UploadPopupItem {
  id: string;
  fileName: string;
  sizeBytes: number;
  category: MediaCategory;
  status: 'waiting' | 'uploading' | 'done' | 'queued_offline' | 'error';
  progress: number;
  errorMessage?: string;
}

interface UploadPopupState {
  visible: boolean;
  phase: 'gps' | 'uploading' | 'done' | 'partial_error' | 'error';
  headline: string;
  overallPercent: number;
  items: UploadPopupItem[];
  autoHideMs: number | null;
}

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif', '.pdf'];
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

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
    tone: 'border-mc-border-strong bg-mc-secondary text-mc-text',
  },
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function validateMediaFile(file: File, locale: 'id' | 'en'): string | null {
  if (file.size <= 0) {
    return locale === 'id' ? 'File kosong (0 B).' : 'File is empty (0 B).';
  }
  if (file.size > MAX_FILE_BYTES) {
    return locale === 'id'
      ? `Ukuran ${formatFileSize(file.size)} melebihi batas 15 MB.`
      : `Size ${formatFileSize(file.size)} exceeds the 15 MB limit.`;
  }
  const lower = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
  const hasAllowedMime = file.type ? ALLOWED_MIME_TYPES.has(file.type.toLowerCase()) : false;
  if (!hasAllowedExt && !hasAllowedMime) {
    return locale === 'id'
      ? 'Format tidak didukung. Gunakan JPG, PNG, WebP, HEIC/HEIF, atau PDF.'
      : 'Unsupported format. Use JPG, PNG, WebP, HEIC/HEIF, or PDF.';
  }
  return null;
}

export function TicketMediaSection({
  ticketId,
  ticketCode,
  canUpload,
  canDelete,
  isTerminalLocked,
}: TicketMediaSectionProps) {
  const { user } = useAuth();
  const { locale, t } = useI18n();
  const { isMobileLayout } = useDevice();
  const { confirm, toast, startProgress, updateProgress, finishProgress } = useFeedback();
  const { isOnline, outbox, enqueueMutation, readCache, writeCache } = useOfflineSync();

  // RBAC: Delete document/photo attachments is strictly restricted to Foreman and above
  const effectiveCanDelete =
    canDelete !== undefined
      ? canDelete && canRoleDeleteMedia(user?.role)
      : canUpload && canRoleDeleteMedia(user?.role);

  const [mounted, setMounted] = useState(false);
  const [attachments, setAttachments] = useState<MediaAttachmentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [filterCat, setFilterCat] = useState<'ALL' | MediaCategory>('ALL');

  // Multi-file staging queue + checklist state
  const [stagedItems, setStagedItems] = useState<StagedMediaFile[]>([]);
  const [defaultCategory, setDefaultCategory] = useState<MediaCategory>(MediaCategory.BEFORE);
  const [attachGps, setAttachGps] = useState(true);
  const [isDragging, setIsDragging] = useState(false);

  // Gallery checklist mode (for batch delete or selective print)
  const [gallerySelectMode, setGallerySelectMode] = useState(false);
  const [selectedGalleryIds, setSelectedGalleryIds] = useState<string[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Floating upload progress & error pop-up with auto-hide
  const [uploadPopup, setUploadPopup] = useState<UploadPopupState | null>(null);
  const autoHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Lightbox modal state
  const [previewItem, setPreviewItem] = useState<MediaAttachmentDto | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const stagedRef = useRef<StagedMediaFile[]>([]);
  stagedRef.current = stagedItems;

  const cacheKey = `media:ticket:${ticketId}`;

  useEffect(() => {
    setMounted(true);
    return () => {
      if (autoHideTimerRef.current) clearTimeout(autoHideTimerRef.current);
      // Clean up any remaining preview object URLs on unmount
      for (const item of stagedRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const clearAutoHide = useCallback(() => {
    if (autoHideTimerRef.current) {
      clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
  }, []);

  const scheduleAutoHide = useCallback(
    (delayMs: number) => {
      clearAutoHide();
      autoHideTimerRef.current = setTimeout(() => {
        setUploadPopup(null);
        autoHideTimerRef.current = null;
      }, delayMs);
    },
    [clearAutoHide],
  );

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

  // Keep selectedGalleryIds synced if attachments change
  useEffect(() => {
    const validIds = new Set(attachments.map((a) => a.id));
    setSelectedGalleryIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [attachments]);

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

  const categoryCounts = useMemo(() => {
    const counts: Record<'ALL' | MediaCategory, number> = {
      ALL: attachments.length,
      [MediaCategory.BEFORE]: 0,
      [MediaCategory.PROGRESS]: 0,
      [MediaCategory.AFTER]: 0,
      [MediaCategory.DOCUMENT]: 0,
    };
    for (const a of attachments) {
      if (counts[a.category] !== undefined) counts[a.category] += 1;
    }
    return counts;
  }, [attachments]);

  const filteredAttachments = useMemo(() => {
    if (filterCat === 'ALL') return attachments;
    return attachments.filter((a) => a.category === filterCat);
  }, [attachments, filterCat]);

  const addFilesToStaging = useCallback(
    (fileList: FileList | File[] | null) => {
      if (!fileList || fileList.length === 0) return;
      const incoming = Array.from(fileList);
      const invalidMessages: string[] = [];

      const created: StagedMediaFile[] = incoming.map((file) => {
        const validationError = validateMediaFile(file, locale);
        if (validationError) {
          invalidMessages.push(`${file.name}: ${validationError}`);
        }
        const isPdf =
          file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        const previewUrl =
          !isPdf && !validationError ? URL.createObjectURL(file) : null;

        return {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl,
          checked: !validationError,
          category: isPdf ? MediaCategory.DOCUMENT : defaultCategory,
          caption: '',
          validationError,
          status: validationError ? 'error' : 'ready',
          progress: 0,
          errorMessage: validationError,
        };
      });

      setStagedItems((prev) => [...prev, ...created]);
      void triggerHaptic('light');

      if (invalidMessages.length > 0) {
        clearAutoHide();
        setUploadPopup({
          visible: true,
          phase: 'error',
          headline: t(
            `${invalidMessages.length} file tidak valid untuk diunggah`,
            `${invalidMessages.length} file(s) failed validation`,
          ),
          overallPercent: 0,
          items: created
            .filter((x) => Boolean(x.validationError))
            .map((x) => ({
              id: x.id,
              fileName: x.file.name,
              sizeBytes: x.file.size,
              category: x.category,
              status: 'error',
              progress: 0,
              errorMessage: x.validationError ?? undefined,
            })),
          autoHideMs: null,
        });
      }

      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    },
    [defaultCategory, locale, t, clearAutoHide],
  );

  const removeStagedItem = (id: string) => {
    setStagedItems((prev) => {
      const target = prev.find((x) => x.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((x) => x.id !== id);
    });
  };

  const clearAllStaged = () => {
    setStagedItems((prev) => {
      for (const item of prev) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
      return [];
    });
  };

  const updateStagedItem = (id: string, patch: Partial<StagedMediaFile>) => {
    setStagedItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const applyCategoryToChecked = (nextCat: MediaCategory) => {
    setDefaultCategory(nextCat);
    setStagedItems((prev) =>
      prev.map((item) => (item.checked && !item.validationError ? { ...item, category: nextCat } : item)),
    );
  };

  const validStagedItems = useMemo(
    () => stagedItems.filter((x) => !x.validationError),
    [stagedItems],
  );
  const checkedStagedItems = useMemo(
    () => stagedItems.filter((x) => x.checked && !x.validationError),
    [stagedItems],
  );
  const allValidChecked =
    validStagedItems.length > 0 && checkedStagedItems.length === validStagedItems.length;

  const executeBatchUpload = async (targetItems: StagedMediaFile[]) => {
    if (targetItems.length === 0 || uploading) return;

    clearAutoHide();
    setUploading(true);
    void triggerHaptic('light');
    startProgress(
      t(
        `Menyiapkan unggahan ${targetItems.length} file…`,
        `Preparing upload (${targetItems.length} file(s))…`,
      ),
    );

    const initialPopupItems: UploadPopupItem[] = targetItems.map((it) => ({
      id: it.id,
      fileName: it.file.name,
      sizeBytes: it.file.size,
      category: it.category,
      status: 'waiting',
      progress: 0,
    }));

    setUploadPopup({
      visible: true,
      phase: attachGps ? 'gps' : 'uploading',
      headline: attachGps
        ? t('Mengambil koordinat GPS perangkat…', 'Acquiring device GPS coordinates…')
        : t(
            `Mengunggah 1 dari ${targetItems.length} file…`,
            `Uploading 1 of ${targetItems.length} file(s)…`,
          ),
      overallPercent: 4,
      items: initialPopupItems,
      autoHideMs: null,
    });

    // Fast non-blocking GPS lookup (max 2 seconds so upload never stalls)
    const gps = attachGps ? await getCurrentPositionNativeAware(2000) : null;
    const capturedAt = new Date().toISOString();

    let completedCount = 0;
    let successCount = 0;
    let offlineQueuedCount = 0;
    let errorCount = 0;
    const succeededIds = new Set<string>();
    const newlyUploaded: MediaAttachmentDto[] = [];

    const syncPopupProgress = (
      activeIdx: number,
      itemPatch: Partial<UploadPopupItem> & { id: string },
    ) => {
      setUploadPopup((prev) => {
        if (!prev) return prev;
        const nextItems = prev.items.map((row) =>
          row.id === itemPatch.id ? { ...row, ...itemPatch } : row,
        );
        const totalPct = Math.round(
          nextItems.reduce((sum, r) => sum + r.progress, 0) / Math.max(1, nextItems.length),
        );
        updateProgress(
          Math.max(8, Math.min(98, totalPct)),
          t(
            `Mengunggah ${Math.min(activeIdx + 1, nextItems.length)}/${nextItems.length} file (${totalPct}%)`,
            `Uploading ${Math.min(activeIdx + 1, nextItems.length)}/${nextItems.length} (${totalPct}%)`,
          ),
        );
        return {
          ...prev,
          phase: 'uploading',
          headline: t(
            `Mengunggah file ${Math.min(activeIdx + 1, nextItems.length)} dari ${nextItems.length} (${totalPct}%)`,
            `Uploading file ${Math.min(activeIdx + 1, nextItems.length)} of ${nextItems.length} (${totalPct}%)`,
          ),
          overallPercent: totalPct,
          items: nextItems,
        };
      });
    };

    for (let i = 0; i < targetItems.length; i++) {
      const item = targetItems[i];
      updateStagedItem(item.id, { status: 'uploading', progress: 5, errorMessage: null });
      syncPopupProgress(i, { id: item.id, status: 'uploading', progress: 5, errorMessage: undefined });

      const metaPayload: Record<string, unknown> = {
        entityType: MediaEntityType.TICKET,
        entityId: ticketId,
        category: item.category,
        caption: item.caption.trim() || undefined,
        capturedAt,
        ...(gps ? { gpsLat: gps.lat, gpsLng: gps.lng, gpsAccuracyM: gps.accuracy } : {}),
      };

      const enqueueOffline = async () => {
        await enqueueMutation({
          kind: 'MEDIA_UPLOAD',
          label: `Upload ${item.category} (${ticketCode})`,
          method: 'POST',
          path: '/media/upload',
          payload: metaPayload,
          fileBlob: item.file,
          fileName: item.file.name,
          fileType: item.file.type,
          entityType: MediaEntityType.TICKET,
          entityId: ticketId,
        });
        offlineQueuedCount += 1;
        completedCount += 1;
        succeededIds.add(item.id);
        updateStagedItem(item.id, { status: 'queued_offline', progress: 100 });
        syncPopupProgress(i, { id: item.id, status: 'queued_offline', progress: 100 });
      };

      if (!isOnline) {
        await enqueueOffline();
        continue;
      }

      const fd = new FormData();
      fd.append('file', item.file, item.file.name);
      for (const [k, v] of Object.entries(metaPayload)) {
        if (v !== undefined && v !== null) fd.append(k, String(v));
      }

      try {
        const uploaded = await apiUploadWithProgress<MediaAttachmentDto>(
          '/media/upload',
          fd,
          {
            onProgress: ({ percent }) => {
              const clamped = Math.max(5, Math.min(99, percent));
              updateStagedItem(item.id, { status: 'uploading', progress: clamped });
              syncPopupProgress(i, { id: item.id, status: 'uploading', progress: clamped });
            },
          },
        );
        newlyUploaded.push(uploaded);
        successCount += 1;
        completedCount += 1;
        succeededIds.add(item.id);
        updateStagedItem(item.id, { status: 'done', progress: 100, errorMessage: null });
        syncPopupProgress(i, { id: item.id, status: 'done', progress: 100 });
      } catch (err) {
        if (isNetworkOrOfflineError(err)) {
          await enqueueOffline();
        } else {
          const errMsg =
            err instanceof Error
              ? err.message
              : t('Gagal mengunggah lampiran.', 'Failed to upload attachment.');
          errorCount += 1;
          completedCount += 1;
          updateStagedItem(item.id, {
            status: 'error',
            progress: 0,
            errorMessage: errMsg,
          });
          syncPopupProgress(i, {
            id: item.id,
            status: 'error',
            progress: 0,
            errorMessage: errMsg,
          });
        }
      }
    }

    if (newlyUploaded.length > 0) {
      setAttachments((prev) => {
        const existingIds = new Set(newlyUploaded.map((u) => u.id));
        const next = [...newlyUploaded, ...prev.filter((p) => !existingIds.has(p.id))];
        void writeCache(cacheKey, next);
        return next;
      });
    }

    // Remove successfully uploaded / offline-queued items from staging queue; keep failed items for 1-click Retry
    if (succeededIds.size > 0) {
      setStagedItems((prev) => {
        for (const item of prev) {
          if (succeededIds.has(item.id) && item.previewUrl) {
            URL.revokeObjectURL(item.previewUrl);
          }
        }
        return prev.filter((item) => !succeededIds.has(item.id));
      });
    }

    finishProgress();
    setUploading(false);

    const totalDone = successCount + offlineQueuedCount;
    if (errorCount === 0) {
      const autoHideMs = 3600;
      void triggerHaptic('success');
      setUploadPopup((prev) =>
        prev
          ? {
              ...prev,
              phase: 'done',
              overallPercent: 100,
              headline:
                offlineQueuedCount > 0 && successCount === 0
                  ? t(
                      `${offlineQueuedCount} file disimpan di antrean offline`,
                      `${offlineQueuedCount} file(s) queued for offline sync`,
                    )
                  : t(
                      `${totalDone} file berhasil diunggah!`,
                      `${totalDone} file(s) uploaded successfully!`,
                    ),
              autoHideMs,
            }
          : null,
      );
      scheduleAutoHide(autoHideMs);
    } else {
      void triggerHaptic('error');
      setUploadPopup((prev) =>
        prev
          ? {
              ...prev,
              phase: totalDone > 0 ? 'partial_error' : 'error',
              overallPercent: Math.round((totalDone / Math.max(1, completedCount)) * 100),
              headline:
                totalDone > 0
                  ? t(
                      `${totalDone} berhasil · ${errorCount} gagal diunggah`,
                      `${totalDone} uploaded · ${errorCount} failed`,
                    )
                  : t(
                      `${errorCount} file gagal diunggah — periksa detail error`,
                      `${errorCount} file(s) failed to upload — check details`,
                    ),
              autoHideMs: null,
            }
          : null,
      );
    }
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (checkedStagedItems.length === 0) {
      toast({
        tone: 'warning',
        title: t('Belum Ada File Tercentang', 'No Checked Files'),
        description: t(
          'Centang minimal 1 file valid pada daftar unggahan terlebih dahulu.',
          'Check at least 1 valid file in the staging queue first.',
        ),
      });
      return;
    }
    await executeBatchUpload(checkedStagedItems);
  };

  const handleRetryFailed = async () => {
    const failed = stagedItems.filter((x) => x.status === 'error' && !x.validationError);
    if (failed.length === 0) return;
    await executeBatchUpload(failed);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!canUpload || isTerminalLocked || uploading) return;
    addFilesToStaging(e.dataTransfer.files);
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

  const handleBulkDeleteSelected = async () => {
    if (!effectiveCanDelete || selectedGalleryIds.length === 0) return;
    const ok = await confirm({
      tone: 'danger',
      title: t(
        `Hapus ${selectedGalleryIds.length} Lampiran Terpilih?`,
        `Delete ${selectedGalleryIds.length} Selected Attachments?`,
      ),
      description: t(
        'Seluruh foto/dokumen yang ditandai akan dihapus permanen dari Work Order ini (khusus Foreman ke atas).',
        'All checked photos/documents will be permanently removed from this Work Order (Foreman+ only).',
      ),
      confirmLabel: t('Ya, Hapus Semua Terpilih', 'Yes, Delete Selected'),
    });
    if (!ok) return;

    setBulkDeleting(true);
    try {
      const res = await apiFetch<{
        deletedIds: string[];
        failed: Array<{ id: string; reason: string }>;
      }>('/media/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedGalleryIds }),
      });

      const removedSet = new Set(res.deletedIds);
      if (removedSet.size > 0) {
        setAttachments((prev) => {
          const next = prev.filter((item) => !removedSet.has(item.id));
          void writeCache(cacheKey, next);
          return next;
        });
        setSelectedGalleryIds((prev) => prev.filter((id) => !removedSet.has(id)));
        if (previewItem && removedSet.has(previewItem.id)) {
          setPreviewItem(null);
        }
      }

      toast({
        tone: res.failed.length > 0 ? 'warning' : 'success',
        title:
          res.failed.length > 0
            ? t(
                `${res.deletedIds.length} dihapus · ${res.failed.length} gagal`,
                `${res.deletedIds.length} deleted · ${res.failed.length} failed`,
              )
            : t(
                `${res.deletedIds.length} lampiran berhasil dihapus`,
                `${res.deletedIds.length} attachment(s) deleted`,
              ),
        description:
          res.failed.length > 0 ? res.failed[0]?.reason : undefined,
      });
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Menghapus Lampiran', 'Bulk Delete Failed'),
        description: err instanceof Error ? err.message : 'Delete error',
      });
    } finally {
      setBulkDeleting(false);
    }
  };

  const toggleGallerySelection = (id: string) => {
    setSelectedGalleryIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const selectAllFilteredGallery = () => {
    setSelectedGalleryIds((prev) => {
      const set = new Set(prev);
      for (const a of filteredAttachments) set.add(a.id);
      return Array.from(set);
    });
  };

  const selectAllGalleryAttachments = () => {
    setSelectedGalleryIds(attachments.map((a) => a.id));
  };

  const deselectAllGallery = () => {
    setSelectedGalleryIds([]);
  };

  const failedStagedCount = stagedItems.filter(
    (x) => x.status === 'error' && !x.validationError,
  ).length;

  return (
    <Panel className="scroll-mt-20 overflow-hidden">
      <div
        id="sec-6-media"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-mc-border bg-mc-secondary/45 px-5 py-3.5"
      >
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-mc-text">
            <Camera className="h-4 w-4 text-mc-accent" aria-hidden="true" />
            <span>6. Field Photos &amp; Documents</span>
          </h2>
          {attachments.length > 0 && (
            <span className="rounded-ctrl border border-mc-border-strong bg-mc-surface px-2 py-0.5 font-mono text-[10.5px] font-bold text-mc-text tabular-nums">
              {attachments.length} {t('file', 'files')}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', ...Object.values(MediaCategory)] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(cat)}
              className={`inline-flex items-center gap-1 rounded-ctrl px-2 py-0.5 font-mono text-[10.5px] font-semibold transition ${
                filterCat === cat
                  ? 'tactile-btn-primary'
                  : 'border border-mc-border bg-mc-surface text-mc-text-secondary hover:text-mc-text'
              }`}
            >
              <span>{cat}</span>
              <span className="opacity-80 tabular-nums">({categoryCounts[cat]})</span>
            </button>
          ))}

          {attachments.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setGallerySelectMode((prev) => {
                  if (prev) setSelectedGalleryIds([]);
                  return !prev;
                });
              }}
              className={`ml-1 inline-flex items-center gap-1 rounded-ctrl border px-2.5 py-0.5 text-[11px] font-bold transition ${
                gallerySelectMode
                  ? 'border-mc-accent bg-mc-accent-soft text-mc-accent'
                  : 'border-mc-border-strong bg-mc-surface text-mc-text hover:border-mc-accent hover:text-mc-accent'
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {gallerySelectMode
                  ? t('Tutup Checklist', 'Close Checklist')
                  : effectiveCanDelete && !isTerminalLocked
                    ? t('Checklist / Hapus', 'Checklist / Delete')
                    : t('Checklist Cetak', 'Print Checklist')}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Gallery Checklist Bulk Action Bar (Select All, Deselect All, Print Selected, Foreman+ Bulk Delete) */}
      {gallerySelectMode && attachments.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-mc-border bg-mc-accent-soft/60 px-5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={
                filterCat === 'ALL' ? selectAllGalleryAttachments : selectAllFilteredGallery
              }
              disabled={filteredAttachments.length === 0}
              className="tactile-btn-secondary inline-flex items-center gap-1.5 rounded-ctrl px-2.5 py-1 text-[11px] font-bold text-mc-text disabled:opacity-50"
            >
              <CheckSquare className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
              <span>
                {filterCat === 'ALL'
                  ? t(`Tandai Semua (${attachments.length})`, `Select All (${attachments.length})`)
                  : t(
                      `Tandai Tab Ini (${filteredAttachments.length})`,
                      `Select Tab (${filteredAttachments.length})`,
                    )}
              </span>
            </button>

            {filterCat !== 'ALL' && (
              <button
                type="button"
                onClick={selectAllGalleryAttachments}
                className="tactile-btn-secondary inline-flex items-center gap-1.5 rounded-ctrl px-2.5 py-1 text-[11px] font-bold text-mc-text"
              >
                <span>
                  {t(`Tandai Semua (${attachments.length})`, `Select All (${attachments.length})`)}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={deselectAllGallery}
              disabled={selectedGalleryIds.length === 0}
              className="tactile-btn-secondary inline-flex items-center gap-1.5 rounded-ctrl px-2.5 py-1 text-[11px] font-bold text-mc-text-secondary hover:text-mc-text disabled:opacity-45"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('Deselect All', 'Deselect All')}</span>
            </button>

            <span className="rounded-ctrl border border-mc-accent/35 bg-mc-surface px-2 py-0.5 font-mono text-[11px] font-bold text-mc-accent tabular-nums">
              {selectedGalleryIds.length}/{attachments.length} {t('ditandai', 'selected')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!effectiveCanDelete && !isTerminalLocked && (
              <span className="inline-flex items-center gap-1 rounded-ctrl border border-mc-border-strong bg-mc-surface px-2 py-1 text-[10.5px] font-semibold text-mc-text-secondary">
                <ShieldAlert className="h-3.5 w-3.5 text-status-warning" aria-hidden="true" />
                <span>
                  {t(
                    'Hapus file khusus Foreman ke atas',
                    'Delete restricted to Foreman & above',
                  )}
                </span>
              </span>
            )}

            {selectedGalleryIds.length > 0 && (
              <Link
                href={`/tickets/${ticketId}/print?mediaIds=${encodeURIComponent(
                  selectedGalleryIds.join(','),
                )}`}
                className="tactile-btn-secondary inline-flex items-center gap-1.5 rounded-ctrl px-2.5 py-1 text-[11px] font-bold text-mc-text"
              >
                <Printer className="h-3.5 w-3.5 text-mc-accent" />
                <span>
                  {t(
                    `Cetak ${selectedGalleryIds.length} Terpilih`,
                    `Print ${selectedGalleryIds.length} Selected`,
                  )}
                </span>
              </Link>
            )}

            {effectiveCanDelete && !isTerminalLocked && selectedGalleryIds.length > 0 && (
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={bulkDeleting}
                onClick={() => void handleBulkDeleteSelected()}
              >
                {bulkDeleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                <span>
                  {t(
                    `Hapus Terpilih (${selectedGalleryIds.length})`,
                    `Delete Selected (${selectedGalleryIds.length})`,
                  )}
                </span>
              </Button>
            )}
          </div>
        </div>
      )}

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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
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
              const isChecked = selectedGalleryIds.includes(att.id);
              return (
                <div
                  key={att.id}
                  className={`group relative flex flex-col overflow-hidden rounded-card border bg-mc-secondary/35 transition ${
                    isChecked
                      ? 'border-mc-accent ring-2 ring-mc-accent/35'
                      : 'border-mc-border hover:border-mc-accent'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (gallerySelectMode) {
                        toggleGallerySelection(att.id);
                      } else {
                        setPreviewItem(att);
                      }
                    }}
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

                    {gallerySelectMode && (
                      <span
                        className={`absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-ctrl border shadow-sm ${
                          isChecked
                            ? 'border-mc-accent bg-mc-accent text-white'
                            : 'border-mc-border-strong bg-mc-surface/95 text-mc-text-secondary'
                        }`}
                      >
                        {isChecked ? (
                          <CheckSquare className="h-4 w-4" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </span>
                    )}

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
                    {effectiveCanDelete && !isTerminalLocked && !gallerySelectMode && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(att)}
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

      {/* Multi-File Upload Composer + Drag-and-Drop + Pre-Upload Checklist */}
      {canUpload && !isTerminalLocked && (
        <form
          onSubmit={handleUploadSubmit}
          className="space-y-3 border-t border-mc-border bg-mc-secondary/30 p-4"
        >
          {/* Hidden multi-file & mobile camera inputs */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,application/pdf"
            onChange={(e) => addFilesToStaging(e.target.files)}
            className="hidden"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => addFilesToStaging(e.target.files)}
            className="hidden"
          />

          {/* Dropzone + Picker Controls */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-card border-2 border-dashed p-3 transition ${
              isDragging
                ? 'border-mc-accent bg-mc-accent-soft'
                : 'border-mc-border-strong bg-mc-surface/80'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={uploading}
                onClick={() => cameraInputRef.current?.click()}
                className={isMobileLayout ? 'min-h-[40px]' : ''}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('Ambil Foto', 'Take Photo')}</span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className={isMobileLayout ? 'min-h-[40px]' : ''}
              >
                <ImagePlus className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                <span>
                  {t('Pilih Banyak Foto / PDF', 'Choose Multi Photos / PDF')}
                </span>
              </Button>

              <span className="hidden text-[11px] text-mc-text-secondary md:inline">
                {t(
                  'atau seret & lepas (drag-drop) banyak file ke sini · maks 15 MB/file',
                  'or drag & drop multiple files here · max 15 MB/file',
                )}
              </span>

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
          </div>

          {/* Staging Queue Checklist */}
          {stagedItems.length > 0 && (
            <div className="space-y-2.5 rounded-card border border-mc-border-strong bg-mc-surface p-3 shadow-sm">
              {/* Bulk Staging Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mc-border pb-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-mc-text">
                    {t(
                      `Antrean Unggah (${checkedStagedItems.length}/${stagedItems.length})`,
                      `Upload Queue (${checkedStagedItems.length}/${stagedItems.length})`,
                    )}
                  </span>

                  <button
                    type="button"
                    disabled={uploading || allValidChecked || validStagedItems.length === 0}
                    onClick={() =>
                      setStagedItems((prev) =>
                        prev.map((item) =>
                          item.validationError ? item : { ...item, checked: true },
                        ),
                      )
                    }
                    className="tactile-btn-secondary inline-flex items-center gap-1 rounded-ctrl px-2 py-1 text-[11px] font-bold text-mc-text disabled:opacity-45"
                  >
                    <CheckSquare className="h-3.5 w-3.5 text-mc-accent" />
                    <span>{t('Tandai Semua', 'Select All')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={uploading || checkedStagedItems.length === 0}
                    onClick={() =>
                      setStagedItems((prev) =>
                        prev.map((item) =>
                          item.validationError ? item : { ...item, checked: false },
                        ),
                      )
                    }
                    className="tactile-btn-secondary inline-flex items-center gap-1 rounded-ctrl px-2 py-1 text-[11px] font-bold text-mc-text-secondary hover:text-mc-text disabled:opacity-45"
                  >
                    <Square className="h-3.5 w-3.5" />
                    <span>{t('Deselect All', 'Deselect All')}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-mc-text-secondary">
                      {t('Tahap Massal:', 'Bulk Stage:')}
                    </span>
                    <SelectInput
                      aria-label={t('Tahap massal untuk file tercentang', 'Bulk stage for checked files')}
                      value={defaultCategory}
                      disabled={uploading}
                      onChange={(e) =>
                        applyCategoryToChecked(e.target.value as MediaCategory)
                      }
                      className="min-w-[165px] !py-1 text-xs leading-normal"
                    >
                      <option value={MediaCategory.BEFORE}>BEFORE (Sebelum)</option>
                      <option value={MediaCategory.PROGRESS}>PROGRESS (Proses)</option>
                      <option value={MediaCategory.AFTER}>AFTER (Sesudah)</option>
                      <option value={MediaCategory.DOCUMENT}>DOCUMENT (PDF / LOTO)</option>
                    </SelectInput>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {failedStagedCount > 0 && !uploading && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleRetryFailed()}
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-status-warning" />
                      <span>
                        {t(
                          `Coba Lagi Gagal (${failedStagedCount})`,
                          `Retry Failed (${failedStagedCount})`,
                        )}
                      </span>
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={uploading}
                    onClick={clearAllStaged}
                  >
                    {t('Bersihkan', 'Clear')}
                  </Button>

                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={uploading || checkedStagedItems.length === 0}
                  >
                    {uploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {uploading
                        ? t('Mengunggah…', 'Uploading…')
                        : isOnline
                          ? t(
                              `Unggah ${checkedStagedItems.length} File`,
                              `Upload ${checkedStagedItems.length} File(s)`,
                            )
                          : t(
                              `Simpan Offline (${checkedStagedItems.length})`,
                              `Queue Offline (${checkedStagedItems.length})`,
                            )}
                    </span>
                  </Button>
                </div>
              </div>

              {/* Per-File Staging Rows */}
              <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
                {stagedItems.map((item) => {
                  const isErr = Boolean(item.validationError || item.status === 'error');
                  return (
                    <div
                      key={item.id}
                      className={`rounded-card border p-2.5 transition ${
                        isErr
                          ? 'border-status-critical-border bg-status-critical-bg/50'
                          : item.checked
                            ? 'border-mc-border-strong bg-mc-secondary/35'
                            : 'border-mc-border bg-mc-surface opacity-70'
                      }`}
                    >
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={item.checked}
                            disabled={uploading || Boolean(item.validationError)}
                            onChange={(e) =>
                              updateStagedItem(item.id, { checked: e.target.checked })
                            }
                            aria-label={`Select ${item.file.name}`}
                            className="h-4 w-4 shrink-0 cursor-pointer accent-[var(--mc-accent)]"
                          />

                          {item.previewUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.previewUrl}
                              alt={item.file.name}
                              className="h-14 w-18 shrink-0 rounded-ctrl border border-mc-border object-cover"
                            />
                          ) : (
                            <div className="flex h-14 w-16 shrink-0 items-center justify-center rounded-ctrl border border-mc-border bg-mc-secondary text-mc-accent">
                              {item.file.name.toLowerCase().endsWith('.pdf') ? (
                                <FileText className="h-6 w-6" />
                              ) : (
                                <ImageIcon className="h-6 w-6" />
                              )}
                            </div>
                          )}

                          <div className="min-w-0 sm:hidden">
                            <div className="truncate text-xs font-bold text-mc-text">
                              {item.file.name}
                            </div>
                            <div className="font-mono text-[10.5px] text-mc-text-secondary">
                              {formatFileSize(item.file.size)}
                            </div>
                          </div>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="hidden items-center justify-between gap-2 sm:flex">
                            <span className="truncate text-xs font-bold text-mc-text">
                              {item.file.name}
                            </span>
                            <span className="shrink-0 font-mono text-[10.5px] text-mc-text-secondary tabular-nums">
                              {formatFileSize(item.file.size)}
                            </span>
                          </div>

                          <div className="grid gap-2 sm:grid-cols-3">
                            <div>
                              <FieldLabel htmlFor={`stage-${item.id}`}>
                                {t('Label Tahap', 'Stage Label')}
                              </FieldLabel>
                              <SelectInput
                                id={`stage-${item.id}`}
                                value={item.category}
                                disabled={uploading || Boolean(item.validationError)}
                                onChange={(e) =>
                                  updateStagedItem(item.id, {
                                    category: e.target.value as MediaCategory,
                                  })
                                }
                                className="text-xs"
                              >
                                <option value={MediaCategory.BEFORE}>BEFORE (Sebelum)</option>
                                <option value={MediaCategory.PROGRESS}>PROGRESS (Proses)</option>
                                <option value={MediaCategory.AFTER}>AFTER (Sesudah)</option>
                                <option value={MediaCategory.DOCUMENT}>DOCUMENT (PDF / LOTO)</option>
                              </SelectInput>
                            </div>

                            <div className="sm:col-span-2">
                              <FieldLabel htmlFor={`cap-${item.id}`}>
                                {t('Keterangan Lapangan', 'Field Caption')}
                              </FieldLabel>
                              <TextInput
                                id={`cap-${item.id}`}
                                value={item.caption}
                                disabled={uploading || Boolean(item.validationError)}
                                onChange={(e) =>
                                  updateStagedItem(item.id, { caption: e.target.value })
                                }
                                placeholder={t(
                                  'Contoh: Kondisi seal pompa sebelum penggantian',
                                  'e.g. Hydraulic seal condition before replacement',
                                )}
                                className="text-xs"
                              />
                            </div>
                          </div>

                          {/* Inline Progress Bar or Error Reason */}
                          {item.status === 'uploading' && (
                            <div className="space-y-1 pt-0.5">
                              <div className="flex items-center justify-between font-mono text-[10.5px] font-bold text-mc-accent tabular-nums">
                                <span>{t('Mengunggah…', 'Uploading…')}</span>
                                <span>{item.progress}%</span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-mc-secondary">
                                <div
                                  style={{ width: `${item.progress}%` }}
                                  className="mc-progress-sheen h-full rounded-full bg-[var(--mc-accent)] transition-[width] duration-150"
                                />
                              </div>
                            </div>
                          )}

                          {item.errorMessage && (
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-status-critical">
                              <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
                              <span>{item.errorMessage}</span>
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={uploading}
                          onClick={() => removeStagedItem(item.id)}
                          aria-label={t(`Hapus ${item.file.name} dari antrean`, `Remove ${item.file.name}`)}
                          className="self-end rounded-ctrl border border-mc-border p-1.5 text-mc-text-secondary hover:border-status-critical-border hover:bg-status-critical-bg hover:text-status-critical sm:self-center"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </form>
      )}

      {/* Floating Upload Progress & Error Handling Pop-Up (Auto-Hides on Success) */}
      {mounted &&
        uploadPopup?.visible &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className={`frosted-dialog mc-toast-in fixed z-[92] overflow-hidden rounded-card border-2 shadow-2xl ${
              uploadPopup.phase === 'error'
                ? 'border-status-critical-border'
                : uploadPopup.phase === 'partial_error'
                  ? 'border-status-warning-border'
                  : uploadPopup.phase === 'done'
                    ? 'border-status-success-border'
                    : 'border-mc-accent/60'
            } ${
              isMobileLayout
                ? 'mobile-safe-offset inset-x-3 mx-auto max-w-md'
                : 'bottom-5 right-5 w-[420px]'
            }`}
          >
            <div className="p-3.5">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-card border ${
                      uploadPopup.phase === 'error'
                        ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
                        : uploadPopup.phase === 'partial_error'
                          ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                          : uploadPopup.phase === 'done'
                            ? 'border-status-success-border bg-status-success-bg text-status-success'
                            : 'border-status-info-border bg-status-info-bg text-status-info'
                    }`}
                  >
                    {uploadPopup.phase === 'gps' || uploadPopup.phase === 'uploading' ? (
                      <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden="true" />
                    ) : uploadPopup.phase === 'done' ? (
                      <CheckCircle2 className="h-4.5 w-4.5" aria-hidden="true" />
                    ) : (
                      <AlertOctagon className="h-4.5 w-4.5" aria-hidden="true" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-mc-text">
                      {uploadPopup.headline}
                    </div>
                    <div className="mt-0.5 font-mono text-[10.5px] text-mc-text-secondary tabular-nums">
                      {ticketCode} · {uploadPopup.overallPercent}%
                      {uploadPopup.autoHideMs
                        ? t(' · Menutup otomatis…', ' · Auto-hiding…')
                        : ''}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    clearAutoHide();
                    setUploadPopup(null);
                  }}
                  aria-label={t('Tutup status unggahan', 'Close upload status')}
                  className="rounded-ctrl p-1 text-mc-text-secondary hover:bg-mc-secondary hover:text-mc-text"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Overall Progress Bar */}
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-mc-secondary">
                <div
                  style={{ width: `${Math.max(4, uploadPopup.overallPercent)}%` }}
                  className={`h-full rounded-full transition-[width] duration-200 ${
                    uploadPopup.phase === 'error'
                      ? 'bg-[var(--mc-critical)]'
                      : uploadPopup.phase === 'partial_error'
                        ? 'bg-[var(--mc-warning)]'
                        : uploadPopup.phase === 'done'
                          ? 'bg-[var(--mc-success)]'
                          : 'mc-progress-sheen bg-[var(--mc-accent)]'
                  }`}
                />
              </div>

              {/* Per-File Detail List */}
              {uploadPopup.items.length > 0 && (
                <div className="mt-2.5 max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
                  {uploadPopup.items.map((row) => (
                    <div
                      key={row.id}
                      className="rounded-ctrl border border-mc-border bg-mc-surface/90 px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-mc-text">
                          {row.fileName}
                        </span>
                        <span
                          className={`shrink-0 font-mono text-[10px] font-bold tabular-nums ${
                            row.status === 'done'
                              ? 'text-status-success'
                              : row.status === 'queued_offline'
                                ? 'text-status-warning'
                                : row.status === 'error'
                                  ? 'text-status-critical'
                                  : 'text-mc-accent'
                          }`}
                        >
                          {row.status === 'done'
                            ? 'OK 100%'
                            : row.status === 'queued_offline'
                              ? 'OFFLINE'
                              : row.status === 'error'
                                ? 'ERROR'
                                : row.status === 'uploading'
                                  ? `${row.progress}%`
                                  : t('Antre', 'Queued')}
                        </span>
                      </div>
                      {row.errorMessage && (
                        <div className="mt-0.5 text-[10.5px] leading-snug text-status-critical">
                          {row.errorMessage}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Retry Action when Error */}
              {(uploadPopup.phase === 'error' || uploadPopup.phase === 'partial_error') &&
                failedStagedCount > 0 &&
                !uploading && (
                  <div className="mt-2.5 flex items-center justify-end gap-2 border-t border-mc-border pt-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => void handleRetryFailed()}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>
                        {t(
                          `Coba Lagi (${failedStagedCount})`,
                          `Retry (${failedStagedCount})`,
                        )}
                      </span>
                    </Button>
                  </div>
                )}
            </div>

            {/* Auto-Hide Countdown Strip */}
            {uploadPopup.autoHideMs && (
              <div className="h-[3px] w-full bg-mc-secondary/70">
                <div
                  style={{
                    animation: `mc-countdown-bar ${uploadPopup.autoHideMs}ms linear forwards`,
                    transformOrigin: 'left center',
                  }}
                  className="h-full w-full bg-[var(--mc-success)]"
                />
              </div>
            )}
          </div>,
          document.body,
        )}

      {/* Full-Resolution Lightbox Modal */}
      <GlassModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        maxWidthClass="max-w-3xl"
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
                  className="max-h-[65vh] w-full object-contain"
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
                      ? previewItem.gpsAccuracyM >= 1000
                        ? ` (±${(previewItem.gpsAccuracyM / 1000).toFixed(1)} km)`
                        : ` (±${previewItem.gpsAccuracyM}m)`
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
