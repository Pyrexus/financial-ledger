/**
 * Owner Backup Center (11 section 5 / 14 section 3).
 *
 * The status shown here mirrors backup_records exactly: an unverified or
 * failed backup is never displayed as green (14 s4).
 */
import { useState } from 'react';
import { Cloud, CloudOff, CloudUpload, Database, DatabaseBackup, HardDrive } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { BackupRecord, HealthReport, ListResponse } from '../../../shared/types';
import { Page } from '../../components/AppShell';
import { Button, Card, EmptyState, SectionTitle } from '../../components/ui/primitives';
import { useToast } from '../../components/ui/overlays';
import { ApiError, apiGet, apiPost } from '../../lib/api';
import { formatBytes, formatDateTime } from '../../lib/format';
import { BackupBadge, LastBackup, ServiceRow } from './HealthCard';
import { LoadingRows, OwnerList, QueryNotice } from './OwnerUI';

const BACKUP_NAMES: Record<BackupRecord['type'], string> = {
  SYSTEM_R2_BACKUP: 'R2 system backup',
  USER_EXPORT_CSV: 'CSV export',
  USER_EXPORT_JSON: 'JSON export',
  USER_EXPORT_PDF: 'PDF export',
};

export function OwnerSystem() {
  const qc = useQueryClient();
  const { toast } = useToast();

  const health = useQuery({
    queryKey: ['owner', 'health'],
    queryFn: () => apiGet<HealthReport>('/api/owner/health'),
  });

  const history = useQuery({
    queryKey: ['owner', 'backup', 'history'],
    queryFn: () => apiGet<ListResponse<BackupRecord>>('/api/owner/backup/history'),
  });

  const [starting, setStarting] = useState(false);
  const trigger = async () => {
    setStarting(true);
    try {
      const res = await apiPost<{ status: string; record?: BackupRecord }>('/api/owner/backup/trigger');
      void qc.invalidateQueries({ queryKey: ['owner'] });
      // The Worker reports the real outcome; we never assume success.
      if (res.status === 'SUCCESS') {
        toast({ title: 'Backup completed and verified', tone: 'success' });
      } else if (res.status === 'NOT_CONFIGURED') {
        toast({
          title: 'R2 is not configured',
          description: 'Bind a BACKUP_BUCKET to enable scheduled backups.',
          tone: 'warning',
        });
      } else {
        toast({
          title: 'Backup failed',
          description: res.record?.errorMessage ?? 'See backup history for detail.',
          tone: 'danger',
        });
      }
    } catch (e) {
      toast({
        title: 'Backup failed',
        description: e instanceof ApiError ? e.message : undefined,
        tone: 'danger',
      });
    } finally {
      setStarting(false);
    }
  };

  const h = health.data;
  const items = history.data?.items ?? [];

  return (
    <Page
      title="Backup and Storage"
      actions={
        <Button
          variant="primary"
          loading={starting}
          disabled={h?.r2 === 'NOT_CONFIGURED'}
          onClick={() => void trigger()}
        >
          {!starting && <CloudUpload aria-hidden size={17} />}
          Trigger backup now
        </Button>
      }
    >
      <QueryNotice query={health} resource="storage status" />
      {health.isLoading ? (
        <Card className="mb-5"><LoadingRows count={3} /></Card>
      ) : h ? (
        <Card className="mb-5">
          <div className="grid divide-y divide-[var(--border)] lg:grid-cols-3 lg:divide-x lg:divide-y-0">
            <div className="lg:pr-6">
              <ServiceRow
                icon={Cloud}
                title="R2 Bucket"
                status={h.r2}
                detail={h.r2 === 'NOT_CONFIGURED' ? 'No bucket bound' : 'Object storage'}
              />
            </div>
            <div className="lg:px-6">
              <ServiceRow icon={Database} title="D1 Database" status={h.d1} detail={`${h.dbLatencyMs} ms ping`} />
            </div>
            <div className="flex items-center gap-2 py-3.5 sm:gap-3 lg:pl-6">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px] bg-[var(--surface-2)] text-[var(--text-2)]">
                <DatabaseBackup size={18} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="mb-1 text-[13px] font-semibold">Last Backup</p>
                <LastBackup report={h} />
              </div>
            </div>
          </div>
          {h.r2 === 'NOT_CONFIGURED' && (
            <div
              className="mt-3 flex items-start gap-3 rounded-[16px] bg-[var(--warning-soft)] p-4 text-[13px] leading-relaxed"
              role="status"
            >
              <CloudOff aria-hidden size={18} className="mt-0.5 shrink-0 text-[var(--warning)]" />
              <div>
                <p className="font-semibold text-[var(--warning)]">Scheduled backups are off</p>
                <p className="mt-1 text-[var(--text-2)]">
                  Bind <code className="font-mono text-[12px]">BACKUP_BUCKET</code> to enable R2 snapshots.
                  D1 Time Travel still provides short-term recovery, and users can export their own data.
                </p>
              </div>
            </div>
          )}
        </Card>
      ) : null}

      <Card padded={false} className="overflow-hidden">
        <div className="px-4 pt-5 sm:px-6">
          <SectionTitle title="Backup History" />
          <QueryNotice query={history} resource="backup history" />
        </div>
        {history.isLoading ? (
          <div className="px-5 pb-5"><LoadingRows /></div>
        ) : items.length > 0 ? (
          <OwnerList variant="backups" label="Backup history" headings={['Backup', 'Size', 'Created', 'Status']}>
            {items.map((r) => (
              <li key={r.id} className="owner-row">
                <div>
                  <p className="font-semibold">{BACKUP_NAMES[r.type] ?? r.type.replace(/_/g, ' ')}</p>
                  {r.errorMessage && (
                    <p className="mt-1 text-[12px] text-[var(--danger)]">{r.errorMessage}</p>
                  )}
                  {r.fileRef && !r.errorMessage && (
                    <p className="mt-1 font-mono text-[12px] text-[var(--text-3)]">{r.fileRef}</p>
                  )}
                </div>
                <span className="owner-file-size num text-[12px] text-[var(--text-2)]">
                  {r.sizeBytes ? formatBytes(r.sizeBytes) : '—'}
                </span>
                <time className="text-[12px] tabular-nums text-[var(--text-2)]" dateTime={new Date(r.createdAt).toISOString()}>
                  {formatDateTime(r.createdAt)}
                </time>
                <span className="owner-outcome"><BackupBadge status={r.status} /></span>
              </li>
            ))}
          </OwnerList>
        ) : history.data ? (
          <EmptyState
            icon={<HardDrive size={22} aria-hidden />}
            title="No backups recorded"
            description="Scheduled and manual backup attempts will appear here."
          />
        ) : null}
      </Card>
    </Page>
  );
}
