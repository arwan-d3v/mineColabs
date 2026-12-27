'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileWarning,
  Loader2,
  Upload,
} from 'lucide-react';
import {
  BATCH_IMPORT_SPECS,
  BatchImportMode,
  BatchImportResultDto,
  BatchImportTarget,
  escapeCsvCell,
  parseDelimitedText,
} from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import { FieldLabel, SelectInput, TextAreaInput } from '@/components/ui/FormControls';
import { GlassModal } from '@/components/ui/Surface';
import { apiFetch } from '@/lib/api';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';

interface BatchImportModalProps {
  open: boolean;
  onClose: () => void;
  target: BatchImportTarget;
  allowTargetSwitch?: BatchImportTarget[];
  onImported: () => Promise<void> | void;
}

export function BatchImportModal({
  open,
  onClose,
  target,
  allowTargetSwitch,
  onImported,
}: BatchImportModalProps) {
  const { t } = useI18n();
  const { confirm, toast, runWithProgress } = useFeedback();

  const [activeTarget, setActiveTarget] = useState<BatchImportTarget>(target);

  useEffect(() => {
    if (open) {
      setActiveTarget(target);
      setPreview(null);
    }
  }, [open, target]);
  const [mode, setMode] = useState<BatchImportMode>('UPSERT');
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [skipInvalidRows, setSkipInvalidRows] = useState(false);
  const [showErrorsOnly, setShowErrorsOnly] = useState(false);
  const [validating, setValidating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [preview, setPreview] = useState<BatchImportResultDto | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync activeTarget when parent opens modal for a specific tab
  const effectiveTarget =
    allowTargetSwitch && allowTargetSwitch.includes(activeTarget)
      ? activeTarget
      : target;
  const spec = BATCH_IMPORT_SPECS[effectiveTarget];

  const parsed = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseDelimitedText(rawText);
  }, [rawText]);

  const resetAll = () => {
    setRawText('');
    setFileName(null);
    setPreview(null);
    setSkipInvalidRows(false);
    setShowErrorsOnly(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const handleDownloadTemplate = () => {
    const headers = spec.columns.map((c) => c.key);
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...spec.sampleRows.map((row) =>
        headers.map((h) => escapeCsvCell(row[h] ?? '')).join(','),
      ),
    ];
    const csv = `\uFEFF${lines.join('\r\n')}\r\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = spec.filename;
    a.click();
    URL.revokeObjectURL(url);
    toast({
      tone: 'info',
      title: t('Template CSV Diunduh', 'CSV Template Downloaded'),
      description: spec.filename,
    });
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast({
        tone: 'danger',
        title: t('File CSV Terlalu Besar', 'CSV File Too Large'),
        description: t('Maksimum 2 MB / 500 baris per batch.', 'Max 2 MB / 500 rows per batch.'),
      });
      return;
    }
    const text = await file.text();
    setFileName(file.name);
    setRawText(text);
    setPreview(null);
  };

  const handleDryRun = async () => {
    if (!parsed || parsed.rows.length === 0) {
      toast({
        tone: 'warning',
        title: t('Data CSV Kosong', 'Empty CSV Data'),
        description: t(
          'Unggah file CSV atau tempel baris dari Excel/Google Sheets terlebih dahulu.',
          'Upload a CSV file or paste rows from Excel/Google Sheets first.',
        ),
      });
      return;
    }
    if (parsed.rows.length > 500) {
      toast({
        tone: 'warning',
        title: t('Melebihi Batas 500 Baris', 'Exceeds 500-Row Limit'),
        description: t(
          `File berisi ${parsed.rows.length} baris. Bagi menjadi beberapa batch (maks 500 baris/batch).`,
          `File has ${parsed.rows.length} rows. Split into batches of max 500 rows.`,
        ),
      });
      return;
    }

    setValidating(true);
    try {
      const res = await apiFetch<BatchImportResultDto>('/imports/execute', {
        method: 'POST',
        body: JSON.stringify({
          target: effectiveTarget,
          mode,
          dryRun: true,
          rows: parsed.rows,
        }),
      });
      setPreview(res);
      setShowErrorsOnly(res.summary.errorCount > 0);
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Validasi Dry-Run Gagal', 'Dry-Run Validation Failed'),
        description: err instanceof Error ? err.message : 'Validation error',
      });
    } finally {
      setValidating(false);
    }
  };

  const handleDownloadErrorReport = () => {
    if (!preview) return;
    const errorRows = preview.rows.filter((r) => r.action === 'ERROR');
    if (errorRows.length === 0) return;

    const lines = [
      ['RowNumber', 'UniqueKey', 'Label', 'Errors'].map(escapeCsvCell).join(','),
      ...errorRows.map((r) =>
        [r.rowNumber, r.keyValue, r.displayLabel, r.errors.join(' | ')]
          .map(escapeCsvCell)
          .join(','),
      ),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}\r\n`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `errors-${spec.filename}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCommit = async () => {
    if (!parsed || !preview) return;
    const validToWrite = preview.summary.createCount + preview.summary.updateCount;
    if (validToWrite === 0) {
      toast({
        tone: 'warning',
        title: t('Tidak Ada Baris yang Akan Disimpan', 'Nothing to Import'),
      });
      return;
    }

    const ok = await confirm({
      tone: preview.summary.errorCount > 0 ? 'warning' : 'info',
      title: t(`Konfirmasi Commit ${spec.title}?`, `Confirm ${spec.title}?`),
      description: t(
        `Sistem akan memproses ${validToWrite} data valid secara atomik dalam 1 transaksi database.`,
        `System will atomically commit ${validToWrite} valid rows in a single database transaction.`,
      ),
      details: [
        `Data Baru (CREATE): ${preview.summary.createCount}`,
        `Perbarui (UPDATE): ${preview.summary.updateCount}`,
        `Dilewati (SKIP): ${preview.summary.skipCount}`,
        ...(preview.summary.errorCount > 0
          ? [`Baris Error Dilewati: ${preview.summary.errorCount}`]
          : []),
      ],
      confirmLabel: t('Ya, Jalankan Batch Import', 'Yes, Commit Import'),
    });
    if (!ok) return;

    setCommitting(true);
    try {
      const committed = await runWithProgress(
        t(`Menyimpan ${validToWrite} baris ke database…`, `Importing ${validToWrite} rows…`),
        async (setStep) => {
          setStep(45);
          return apiFetch<BatchImportResultDto>('/imports/execute', {
            method: 'POST',
            body: JSON.stringify({
              target: effectiveTarget,
              mode,
              dryRun: false,
              skipInvalidRows,
              rows: parsed.rows,
            }),
          });
        },
      );

      toast({
        tone: 'success',
        title: t('Batch Import Berhasil', 'Batch Import Completed'),
        description: t(
          `Baru: ${committed.summary.createCount} · Update: ${committed.summary.updateCount} · Skip: ${committed.summary.skipCount}`,
          `Created: ${committed.summary.createCount} · Updated: ${committed.summary.updateCount} · Skipped: ${committed.summary.skipCount}`,
        ),
      });
      await onImported();
      handleClose();
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Batch Import Gagal', 'Batch Import Failed'),
        description: err instanceof Error ? err.message : 'Commit error',
      });
    } finally {
      setCommitting(false);
    }
  };

  const visibleRows = useMemo(() => {
    if (!preview) return [];
    return showErrorsOnly
      ? preview.rows.filter((r) => r.action === 'ERROR' || r.warnings.length > 0)
      : preview.rows;
  }, [preview, showErrorsOnly]);

  return (
    <GlassModal
      open={open}
      onClose={handleClose}
      title={spec.title}
      subtitle={spec.description}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4 text-xs">
        {/* Step 1 Controls: Target selector (optional), Template download, Conflict Mode */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-mc-border bg-mc-secondary/40 p-3">
          <div className="flex flex-wrap items-center gap-2">
            {allowTargetSwitch && allowTargetSwitch.length > 1 && (
              <SelectInput
                value={effectiveTarget}
                onChange={(e) => {
                  setActiveTarget(e.target.value as BatchImportTarget);
                  setPreview(null);
                }}
                className="py-1 text-xs"
                aria-label="Import target"
              >
                {allowTargetSwitch.map((tg) => (
                  <option key={tg} value={tg}>
                    {BATCH_IMPORT_SPECS[tg].title}
                  </option>
                ))}
              </SelectInput>
            )}

            <SelectInput
              value={mode}
              onChange={(e) => {
                setMode(e.target.value as BatchImportMode);
                setPreview(null);
              }}
              className="py-1 text-xs"
              aria-label="Duplicate handling mode"
            >
              <option value="UPSERT">
                {t('Mode: Upsert (Tambah & Update)', 'Mode: Upsert (Create & Update)')}
              </option>
              <option value="SKIP_EXISTING">
                {t('Mode: Lewati Kode yang Sudah Ada', 'Mode: Skip Existing Keys')}
              </option>
            </SelectInput>
          </div>

          <Button variant="secondary" size="sm" onClick={handleDownloadTemplate}>
            <Download className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
            <span>{t('Unduh Template CSV', 'Download CSV Template')}</span>
          </Button>
        </div>

        {/* Column Guide Chips */}
        <div className="rounded-card border border-mc-border bg-mc-surface p-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-semibold text-mc-text">
              {t('Kolom Didukung', 'Supported Columns')} ({t('Kunci Unik', 'Unique Key')}:{' '}
              <code className="font-mono text-mc-accent">{spec.uniqueKeyLabel}</code>)
            </span>
            <span className="text-[10.5px] text-mc-text-secondary">
              {t('Otomatis deteksi koma (,), titik-koma (;), atau Tab Excel', 'Auto-detects comma, semicolon, or Excel Tab')}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {spec.columns.map((col) => (
              <span
                key={col.key}
                title={col.hint || `Contoh: ${col.example}`}
                className={`rounded-ctrl border px-1.5 py-0.5 font-mono text-[10px] ${
                  col.required
                    ? 'border-mc-accent/50 bg-mc-accent-soft font-bold text-mc-accent'
                    : 'border-mc-border bg-mc-secondary/60 text-mc-text-secondary'
                }`}
              >
                {col.key}
                {col.required ? '*' : ''}
              </span>
            ))}
          </div>
        </div>

        {/* File Picker & Direct Paste Area */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <FieldLabel htmlFor="batch-csv-text">
              {t('Unggah File CSV atau Tempel Langsung dari Excel', 'Upload CSV File or Paste from Excel')}
            </FieldLabel>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.txt,text/csv,text/plain"
                onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{fileName ? fileName : t('Pilih File .CSV', 'Choose .CSV File')}</span>
              </Button>
              {rawText && (
                <Button variant="secondary" size="sm" onClick={resetAll}>
                  {t('Reset', 'Clear')}
                </Button>
              )}
            </div>
          </div>

          <TextAreaInput
            id="batch-csv-text"
            rows={5}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setPreview(null);
            }}
            placeholder={t(
              'Tempel header + baris dari Excel / Google Sheets, atau klik "Pilih File .CSV" di atas…',
              'Paste header + rows from Excel / Google Sheets, or click "Choose .CSV File" above…',
            )}
            className="font-mono text-[11px]"
          />

          {parsed && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-mc-text-secondary">
              <span className="font-mono tabular-nums">
                {t('Terdeteksi', 'Detected')}: <strong>{parsed.rows.length}</strong>{' '}
                {t('baris', 'rows')} · {parsed.headers.length} {t('kolom', 'columns')} · delimiter{' '}
                <code className="rounded bg-mc-secondary px-1">
                  {parsed.delimiter === '\t' ? 'TAB' : parsed.delimiter}
                </code>
              </span>
              <Button
                variant="primary"
                size="sm"
                disabled={validating || parsed.rows.length === 0}
                onClick={handleDryRun}
              >
                {validating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                )}
                <span>{t('Validasi & Preview (Dry-Run)', 'Validate & Preview (Dry-Run)')}</span>
              </Button>
            </div>
          )}
        </div>

        {/* Step 2: Dry-Run Preview Results */}
        {preview && (
          <div className="space-y-3 border-t border-mc-border pt-3">
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-card border border-status-success-border bg-status-success-bg p-2">
                <div className="text-[10px] font-semibold uppercase text-status-success">
                  CREATE
                </div>
                <div className="font-mono text-base font-bold text-status-success tabular-nums">
                  {preview.summary.createCount}
                </div>
              </div>
              <div className="rounded-card border border-status-info-border bg-status-info-bg p-2">
                <div className="text-[10px] font-semibold uppercase text-status-info">
                  UPDATE
                </div>
                <div className="font-mono text-base font-bold text-status-info tabular-nums">
                  {preview.summary.updateCount}
                </div>
              </div>
              <div className="rounded-card border border-mc-border bg-mc-secondary/60 p-2">
                <div className="text-[10px] font-semibold uppercase text-mc-text-secondary">
                  SKIP
                </div>
                <div className="font-mono text-base font-bold text-mc-text-secondary tabular-nums">
                  {preview.summary.skipCount}
                </div>
              </div>
              <div className="rounded-card border border-status-critical-border bg-status-critical-bg p-2">
                <div className="text-[10px] font-semibold uppercase text-status-critical">
                  ERROR
                </div>
                <div className="font-mono text-base font-bold text-status-critical tabular-nums">
                  {preview.summary.errorCount}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowErrorsOnly(false)}
                  className={`rounded-ctrl px-2.5 py-1 text-[11px] font-semibold ${
                    !showErrorsOnly ? 'tactile-btn-primary' : 'tactile-btn-secondary'
                  }`}
                >
                  {t('Semua Baris', 'All Rows')} ({preview.rows.length})
                </button>
                <button
                  type="button"
                  onClick={() => setShowErrorsOnly(true)}
                  className={`rounded-ctrl px-2.5 py-1 text-[11px] font-semibold ${
                    showErrorsOnly ? 'tactile-btn-primary' : 'tactile-btn-secondary'
                  }`}
                >
                  {t('Error & Warning', 'Errors & Warnings')} ({preview.summary.errorCount})
                </button>
              </div>

              {preview.summary.errorCount > 0 && (
                <Button variant="secondary" size="sm" onClick={handleDownloadErrorReport}>
                  <FileWarning className="h-3.5 w-3.5 text-status-critical" />
                  <span>{t('Unduh Laporan Error', 'Download Error CSV')}</span>
                </Button>
              )}
            </div>

            <div className="max-h-[240px] overflow-auto rounded-card border border-mc-border">
              <table className="w-full text-left text-[11px]">
                <thead className="sticky top-0 border-b border-mc-border bg-mc-secondary text-mc-text-secondary">
                  <tr>
                    <th className="w-12 px-2.5 py-1.5">Row</th>
                    <th className="px-2.5 py-1.5">Key</th>
                    <th className="px-2.5 py-1.5">Label</th>
                    <th className="w-20 px-2.5 py-1.5">Action</th>
                    <th className="px-2.5 py-1.5">Validation Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-mc-border bg-mc-surface">
                  {visibleRows.slice(0, 100).map((r) => (
                    <tr key={`${r.rowNumber}-${r.keyValue}`}>
                      <td className="px-2.5 py-1.5 font-mono text-mc-text-secondary tabular-nums">
                        #{r.rowNumber}
                      </td>
                      <td className="px-2.5 py-1.5 font-mono font-bold text-mc-text">
                        {r.keyValue}
                      </td>
                      <td className="px-2.5 py-1.5 text-mc-text">{r.displayLabel}</td>
                      <td className="px-2.5 py-1.5">
                        <span
                          className={`rounded-ctrl border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                            r.action === 'CREATE'
                              ? 'border-status-success-border bg-status-success-bg text-status-success'
                              : r.action === 'UPDATE'
                                ? 'border-status-info-border bg-status-info-bg text-status-info'
                                : r.action === 'SKIP'
                                  ? 'border-mc-border bg-mc-secondary text-mc-text-secondary'
                                  : 'border-status-critical-border bg-status-critical-bg text-status-critical'
                          }`}
                        >
                          {r.action}
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5">
                        {r.errors.length > 0 ? (
                          <div className="text-status-critical">{r.errors.join('; ')}</div>
                        ) : r.warnings.length > 0 ? (
                          <div className="text-status-warning">{r.warnings.join('; ')}</div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-status-success">
                            <CheckCircle2 className="h-3 w-3" /> Valid
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {preview.summary.errorCount > 0 && (
              <label className="flex cursor-pointer items-center gap-2 rounded-card border border-status-warning-border bg-status-warning-bg px-3 py-2 text-[11px] font-medium text-status-warning">
                <input
                  type="checkbox"
                  checked={skipInvalidRows}
                  onChange={(e) => setSkipInvalidRows(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--mc-accent)]"
                />
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {t(
                    `Lewati ${preview.summary.errorCount} baris error dan simpan ${preview.summary.createCount + preview.summary.updateCount} baris valid saja.`,
                    `Skip ${preview.summary.errorCount} invalid row(s) and commit ${preview.summary.createCount + preview.summary.updateCount} valid row(s) only.`,
                  )}
                </span>
              </label>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-mc-border pt-3 sm:flex-row sm:justify-end">
              <Button variant="secondary" size="sm" onClick={handleClose} className="min-h-[42px]">
                {t('Tutup', 'Close')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                className="min-h-[42px]"
                disabled={
                  committing ||
                  preview.summary.createCount + preview.summary.updateCount === 0 ||
                  (preview.summary.errorCount > 0 && !skipInvalidRows)
                }
                onClick={handleCommit}
              >
                {committing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>
                  {t(
                    `Commit ${preview.summary.createCount + preview.summary.updateCount} Data`,
                    `Commit ${preview.summary.createCount + preview.summary.updateCount} Rows`,
                  )}
                </span>
              </Button>
            </div>
          </div>
        )}
      </div>
    </GlassModal>
  );
}
