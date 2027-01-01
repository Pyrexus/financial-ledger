/**
 * User Backup Center (14 section 2).
 *
 * Honesty rule (14 s4): an export is only recorded as SUCCESS if it really
 * completed. Every failure path reports FAILURE to /api/backup/export with
 * the reason, so the history never lies.
 */
import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Cloud, Download, FileJson, FileSpreadsheet, FileText, History, Laptop, ListChecks,
  Upload, type LucideIcon,
} from 'lucide-react';
import type { BackupStatusResponse } from '../../../shared/types';
import { QueryNotice } from '../../components/ui/query-states';
import { IconChip } from '../../components/ui/shell-primitives';
import { Badge, Button, Card, EmptyState, SectionTitle, Skeleton, Spinner } from '../../components/ui/primitives';
import { Modal, useToast } from '../../components/ui/overlays';
import { useSession } from '../../hooks/use-session';
import { useSyncState } from '../../components/SyncStatusPill';
import { ApiError, apiGet, apiPost } from '../../lib/api';
import { formatBytes, formatDateTime, formatRelative } from '../../lib/format';
import type { PdfProgress } from '../backup/pdf';

export function BackupTab() {
  const { db } = useSession();
  const { toast } = useToast();
  const qc = useQueryClient();
  const sync = useSyncState();
  const [busy, setBusy] = useState<string | null>(null);
  const [pdfProgress, setPdfProgress] = useState<PdfProgress | null>(null);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const status = useQuery({
    queryKey: ['backup', 'status'],
    queryFn: () => apiGet<BackupStatusResponse>('/api/backup/status'),
  });

  const pending = useLiveQuery(
    async () => (db ? await db.syncQueue.where('status').anyOf('PENDING', 'FAILED', 'SYNCING').count() : 0),
    [db],
    0,
  );

  /** Reports the true outcome of a client-side export (14 s4). */
  const report = async (
    type: 'JSON' | 'CSV' | 'PDF',
    outcome: 'SUCCESS' | 'FAILURE',
    sizeBytes?: number,
    errorMessage?: string,
  ) => {
    try {
      await apiPost('/api/backup/export', {
        type,
        status: outcome,
        ...(sizeBytes !== undefined ? { sizeBytes } : {}),
        ...(errorMessage ? { errorMessage: errorMessage.slice(0, 500) } : {}),
      });
    } catch {
      /* recording the record must never mask the export result itself */
    }
    void qc.invalidateQueries({ queryKey: ['backup', 'status'] });
  };

  const download = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = async () => {
    setBusy('JSON');
    try {
      const data = await apiGet<Record<string, unknown>>('/api/export/all');
      const text = JSON.stringify(data, null, 2);
      const blob = new Blob([text], { type: 'application/json' });
      download(blob, `ledger-backup-${new Date().toISOString().slice(0, 10)}.json`);
      await report('JSON', 'SUCCESS', blob.size);
      toast({ title: 'JSON backup downloaded', tone: 'success' });
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Export failed';
      await report('JSON', 'FAILURE', undefined, msg);
      toast({ title: 'Backup failed', description: msg, tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  const exportCsv = async () => {
    setBusy('CSV');
    try {
      const data = await apiGet<{ transactions: Array<Record<string, unknown>> }>('/api/export/all');
      const csv = toCsv(data.transactions ?? []);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      download(blob, `ledger-transactions-${new Date().toISOString().slice(0, 10)}.csv`);
      await report('CSV', 'SUCCESS', blob.size);
      toast({ title: 'CSV downloaded', tone: 'success' });
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Export failed';
      await report('CSV', 'FAILURE', undefined, msg);
      toast({ title: 'Export failed', description: msg, tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  const exportPdf = async () => {
    setBusy('PDF');
    setPdfProgress(null);
    try {
      // Loaded lazily so jsPDF never enters the initial bundle (15 s2).
      const { generateFullPdf } = await import('../backup/pdf');
      await generateFullPdf((p) => setPdfProgress(p));
      await report('PDF', 'SUCCESS');
      toast({ title: 'PDF generated', tone: 'success' });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'PDF generation failed';
      if (msg === 'NO_DATA') {
        toast({ title: 'Nothing to export yet', description: 'Record some transactions first.', tone: 'info' });
      } else {
        // The ledger data itself is untouched - PDF export is read-only (15 s5).
        await report('PDF', 'FAILURE', undefined, msg);
        toast({
          title: 'PDF generation failed',
          description: 'Your ledger data is unaffected. Try a smaller range or retry.',
          tone: 'danger',
        });
      }
    } finally {
      setBusy(null);
      setPdfProgress(null);
    }
  };

  const onPickFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ImportPayloadShape;
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.transactions)) {
        throw new Error('This does not look like a Ledger backup file.');
      }
      setImportPreview({
        fileName: file.name,
        exportedAt: parsed.exportedAt,
        customers: parsed.customers?.length ?? 0,
        ledgerDays: parsed.ledgerDays?.length ?? 0,
        transactions: parsed.transactions.length,
        payload: parsed,
      });
    } catch (e) {
      toast({
        title: 'Could not read that file',
        description: e instanceof Error ? e.message : 'Invalid JSON',
        tone: 'danger',
      });
    }
  };

  const runImport = async () => {
    if (!importPreview) return;
    setBusy('IMPORT');
    try {
      const res = await apiPost<{ transactions: number; skipped: number }>(
        '/api/backup/import',
        importPreview.payload,
      );
      toast({
        title: 'Backup restored',
        description: `${res.transactions} transactions processed, ${res.skipped} skipped`,
        tone: 'success',
      });
      setImportPreview(null);
      void qc.invalidateQueries();
    } catch (e) {
      toast({
        title: 'Import failed',
        description: e instanceof ApiError ? e.message : 'Please try again',
        tone: 'danger',
      });
    } finally {
      setBusy(null);
    }
  };

  const s = status.data;

  const offline = status.isPaused || sync.phase === 'OFFLINE';

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle title="Data status" />
        <QueryNotice query={status} resource="cloud and export history" />
        {status.isLoading ? (
          <div role="status" className="account-status">
            <span className="sr-only">Loading data status</span>
            {[1, 2, 3, 4].map((key) => <Skeleton key={key} className="h-20" />)}
          </div>
        ) : (
          <dl className="account-status">
            <StatusRow
              icon={Laptop}
              label="On this device"
              value={pending > 0 ? `${pending} pending sync` : offline ? 'Offline' : 'Up to date'}
              tone={pending > 0 || offline ? 'warning' : 'success'}
              detail={sync.lastSyncAt ? `Last sync ${formatRelative(sync.lastSyncAt)}` : 'No recent sync'}
            />
            <StatusRow
              icon={Cloud}
              label="Cloud storage"
              value={!s ? 'Unavailable' : s.lastSyncAt ? `Synced ${formatRelative(s.lastSyncAt)}` : 'No sync recorded'}
              tone={s?.lastSyncAt ? 'success' : 'neutral'}
              detail="Cloudflare D1"
            />
            <StatusRow
              icon={Download}
              label="Last export"
              value={!s ? 'Unavailable' : s.lastExportAt
                ? `${s.lastExportType?.replace('USER_EXPORT_', '')} · ${formatRelative(s.lastExportAt)}`
                : 'No recent export'}
              tone={s?.lastExportStatus === 'SUCCESS' ? 'success' : s?.lastExportAt ? 'danger' : 'neutral'}
              detail={s?.lastExportAt ? formatDateTime(s.lastExportAt) : undefined}
            />
            <StatusRow
              icon={ListChecks}
              label="Sync queue"
              value={sync.failed > 0 ? `${sync.failed} failed` : sync.pending > 0 ? `${sync.pending} queued` : 'Empty'}
              tone={sync.failed > 0 ? 'danger' : sync.pending > 0 ? 'warning' : 'success'}
              detail={sync.lastError ?? 'No errors'}
            />
          </dl>
        )}
      </Card>

      <div className="account-transfers">
        <Card>
          <SectionTitle title="Export your data" subtitle="Download a copy of your synced records." />
          <div className="account-exports">
            <ExportButton
              title="JSON" icon={FileJson}
              description="Restorable backup"
              loading={busy === 'JSON'}
              disabled={Boolean(busy) || offline}
              onClick={() => void exportJson()}
            />
            <ExportButton
              title="CSV" icon={FileSpreadsheet}
              description="Transaction spreadsheet"
              loading={busy === 'CSV'}
              disabled={Boolean(busy) || offline}
              onClick={() => void exportCsv()}
            />
            <ExportButton
              title="PDF" icon={FileText}
              description="Full ledger history"
              loading={busy === 'PDF'}
              disabled={Boolean(busy) || offline}
              onClick={() => void exportPdf()}
            />
          </div>

          {pdfProgress && (
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[13px]" role="status">
                <span>Building PDF…</span>
                <span className="tabular-nums text-content-2">
                  {pdfProgress.daysDone} / {pdfProgress.totalDays} days
                </span>
              </div>
              <progress
                aria-label="PDF generation"
                className="w-full h-2 block"
                value={pdfProgress.daysDone}
                max={Math.max(1, pdfProgress.totalDays)}
              />
            </div>
          )}
          <p className="mt-3 text-[12.5px] text-content-3">
            JSON backups exclude USDT purchase amounts and transaction images.
          </p>
        </Card>

        <Card className="flex flex-col items-start">
          <SectionTitle
            title="Restore from a backup"
            subtitle="Choose a Ledger JSON file to preview the records before you confirm."
          />
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Ledger JSON backup"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onPickFile(f);
              e.target.value = '';
            }}
          />
          <Button className="mt-auto" onClick={() => fileRef.current?.click()} disabled={Boolean(busy) || offline}>
            <Upload size={16} aria-hidden />
            Choose backup file
          </Button>
        </Card>
      </div>

      {s && (
        <Card>
          <SectionTitle title="Export history" />
          {s.recent.length === 0 ? (
            <EmptyState
              icon={<History size={22} />}
              title="No exports yet"
              description="Your recent downloads will appear here."
              className="py-8"
            />
          ) : (
            <ul className="divide-y divide-line border-t border-line" aria-label="Recent exports">
              {s.recent.map((r) => (
                <li key={r.id} className="account-log">
                  <IconChip tone="neutral"><Download size={18} /></IconChip>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-semibold">
                      {r.type.replace('USER_EXPORT_', '').replace('SYSTEM_R2_BACKUP', 'R2 backup')}
                    </span>
                    {r.sizeBytes != null && <span className="tabular-nums text-content-3">{formatBytes(r.sizeBytes)}</span>}
                    {r.status === 'IN_PROGRESS' ? (
                      <Badge tone="warning">In progress</Badge>
                    ) : (
                      <Badge tone={r.status === 'SUCCESS' ? 'success' : 'danger'}>
                        {r.status === 'SUCCESS' ? 'Success' : 'Failed'}
                      </Badge>
                    )}
                  </div>
                  <time dateTime={new Date(r.createdAt).toISOString()}>{formatDateTime(r.createdAt)}</time>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Modal
        open={Boolean(importPreview)}
        onClose={() => setImportPreview(null)}
        title="Confirm restore"
        description={importPreview?.fileName}
        footer={
          <>
            <Button variant="ghost" onClick={() => setImportPreview(null)} data-close>Cancel</Button>
            <Button variant="primary" loading={busy === 'IMPORT'} disabled={offline} onClick={() => void runImport()}>
              Restore into my account
            </Button>
          </>
        }
      >
        {importPreview && (
          <div className="space-y-4">
            <p className="text-[13px] text-content-2">
              This backup was created {formatDateTime(importPreview.exportedAt)}.
            </p>
            <dl className="rounded-md bg-surface-2 py-1 px-4 divide-y divide-line">
              <PreviewStat label="Transactions" value={importPreview.transactions} />
              <PreviewStat label="Ledger days" value={importPreview.ledgerDays} />
              <PreviewStat label="Customers" value={importPreview.customers} />
            </dl>
            <p className="text-[13px] leading-relaxed rounded-md bg-warning-soft text-warning p-3">
              Existing transactions keep their details. For matching dates, restoring can replace
              day notes, attachments and rates, and reset USDT purchase amounts. Transaction
              images and custom column values aren’t restored.
            </p>
            {offline && <p role="status" className="text-sm text-warning">Reconnect to restore.</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}

function PreviewStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-2 py-2.5">
      <dt className="text-[13px] text-content-2">{label}</dt>
      <dd className="num">{value}</dd>
    </div>
  );
}

function StatusRow({
  icon: Icon, label, value, detail, tone,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  detail?: string;
  tone: 'success' | 'warning' | 'danger' | 'neutral';
}) {
  return (
    <div>
      <dt className="flex items-center gap-2 text-[13px] font-medium text-content-2">
        <IconChip tone={tone} size="sm"><Icon size={17} /></IconChip>
        {label}
      </dt>
      <dd className="mt-2 font-semibold tabular-nums">{value}</dd>
      {detail && <dd className="mt-0.5 text-xs text-content-3">{detail}</dd>}
    </div>
  );
}

function ExportButton({
  icon: Icon, title, description, onClick, loading, disabled,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  onClick: () => void;
  loading: boolean;
  disabled: boolean;
}) {
  return (
    <button
      type="button" onClick={onClick}
      disabled={disabled} aria-busy={loading}
      className="account-export"
    >
      <Icon aria-hidden size={22} className="text-accent" />
      <span className="font-semibold">{title}</span>
      <span className="text-[12.5px] text-content-3">{description}</span>
      {loading ? <Spinner className="h-4 w-4" /> : <Download aria-hidden size={16} className="text-content-2" />}
    </button>
  );
}

interface ImportPayloadShape {
  version: number;
  exportedAt: number;
  customers?: unknown[];
  ledgerDays?: unknown[];
  transactions: unknown[];
}

interface ImportPreview {
  fileName: string;
  exportedAt: number;
  customers: number;
  ledgerDays: number;
  transactions: number;
  payload: ImportPayloadShape;
}

/** RFC-4180 style escaping so notes with commas/quotes survive round-trip. */
function toCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return 'date,srNumber,customerName,inr,inrReceived,usdt,finalRub,extras,orderDone,status,note\n';
  const header = [
    'date', 'srNumber', 'customerName', 'inr', 'inrReceived',
    'usdt', 'finalRub', 'extras', 'orderDone', 'status', 'note',
  ];
  const esc = (v: unknown): string => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = rows.map((r) =>
    [
      r.date, r.srNumber, r.customerNameSnapshot, r.inrAmount,
      r.inrReceived ? 'yes' : 'no', r.usdtAmount, r.finalRubAmount,
      r.extrasAmount, r.orderDone ? 'yes' : 'no', r.status, r.note,
    ]
      .map(esc)
      .join(','),
  );
  return [header.join(','), ...lines].join('\n');
}
