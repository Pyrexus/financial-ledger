/**
 * Global audit log (11 section 3 / 12 section 7).
 * Filterable by user, action and date range. Secrets are never written to
 * audit_logs server-side, so nothing here needs redaction at render time.
 */
import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, CircleCheck, CircleX, ClipboardList, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import type { AuditEntry, ListResponse, OwnerUserRow } from '../../../shared/types';
import { Page } from '../../components/AppShell';
import { Badge, Button, Card, EmptyState, Input, Label } from '../../components/ui/primitives';
import { apiGet } from '../../lib/api';
import { formatDateTime, formatNumber } from '../../lib/format';
import { LoadingRows, OwnerList, OwnerSelect, QueryNotice } from './OwnerUI';

const ACTION_GROUPS = [
  { value: '', label: 'All actions' },
  { value: 'LOGIN', label: 'Sign-in' },
  { value: 'TRANSACTION', label: 'Transactions' },
  { value: 'CUSTOMER', label: 'Customers' },
  { value: 'LEDGER_DAY', label: 'Ledger days' },
  { value: 'SYNC', label: 'Sync' },
  { value: 'BACKUP', label: 'Backup' },
  { value: 'OWNER', label: 'Owner actions' },
  { value: 'COLUMN', label: 'Columns' },
];

export function OwnerAudit() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [userId, setUserId] = useState('');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [from, to, userId, action]);

  const users = useQuery({
    queryKey: ['owner', 'users'],
    queryFn: () => apiGet<{ items: OwnerUserRow[] }>('/api/owner/users'),
  });

  const buildQs = useCallback(() => {
    const qs = new URLSearchParams({ page: String(page), pageSize: '50' });
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    if (userId) qs.set('userId', userId);
    if (action) qs.set('action', action);
    return qs.toString();
  }, [page, from, to, userId, action]);

  const audit = useQuery({
    queryKey: ['owner', 'audit', buildQs()],
    queryFn: () => apiGet<ListResponse<AuditEntry>>(`/api/owner/audit?${buildQs()}`),
  });

  const { data, isLoading } = audit;
  const items = data?.items ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <Page
      title="Audit Log"
      subtitle={data ? `${formatNumber(data.total)} ${data.total === 1 ? 'entry' : 'entries'}` : undefined}
      actions={(from || to || userId || action) && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setFrom('');
            setTo('');
            setUserId('');
            setAction('');
          }}
        >
          <X aria-hidden size={15} />
          Clear filters
        </Button>
      )}
    >
      <QueryNotice query={users} resource="the user list" />
      <div role="group" aria-label="Audit filters" className="glass mb-5 rounded-[var(--radius-lg)] p-4 sm:p-5">
        <div className="grid gap-3 min-[375px]:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0">
            <Label htmlFor="a-from">From</Label>
            <Input id="a-from" type="date" className="max-sm:px-2" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="min-w-0">
            <Label htmlFor="a-to">To</Label>
            <Input id="a-to" type="date" className="max-sm:px-2" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="min-w-0">
            <Label htmlFor="a-user">User</Label>
            <OwnerSelect id="a-user" value={userId} onChange={(e) => setUserId(e.target.value)}>
              <option value="">All users</option>
              {users.data?.items.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.displayName || u.email}
                </option>
              ))}
            </OwnerSelect>
          </div>
          <div className="min-w-0">
            <Label htmlFor="a-action">Action</Label>
            <OwnerSelect id="a-action" value={action} onChange={(e) => setAction(e.target.value)}>
              {ACTION_GROUPS.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </OwnerSelect>
          </div>
        </div>
      </div>

      <QueryNotice query={audit} resource="the audit log" />
      {isLoading ? (
        <Card><LoadingRows count={8} /></Card>
      ) : data ? (
        <Card padded={false} className="overflow-hidden">
          {items.length === 0 ? (
            <EmptyState
              icon={<ClipboardList aria-hidden size={22} />}
              title="No audit entries"
              description={(from || to || userId || action) ? 'No activity matches these filters.' : 'No activity has been recorded.'}
            />
          ) : (
            <OwnerList variant="audit" label="Audit entries" headings={['Action', 'Actor and resource', 'Time', 'Result']}>
              {items.map((e) => (
                <li key={e.id} className="owner-row">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="min-w-0 font-mono text-[12px] font-semibold">{e.action}</code>
                    {e.scope === 'GLOBAL' && <Badge tone="accent">Global</Badge>}
                  </div>
                  <div className="owner-context">
                    <p className="text-[13px] font-medium">{e.actorEmail ?? 'System'}</p>
                    <p className="mt-0.5 text-[12px] text-[var(--text-3)]">
                      {e.resourceType}
                      {e.resourceId && <span className="font-mono"> · {e.resourceId.slice(0, 8)}…</span>}
                    </p>
                  </div>
                  <time className="text-[12px] tabular-nums text-[var(--text-2)]" dateTime={new Date(e.createdAt).toISOString()}>
                    {formatDateTime(e.createdAt)}
                  </time>
                  <span className="owner-outcome">
                    {e.result === 'FAILURE'
                      ? <Badge tone="danger"><CircleX size={13} aria-hidden />Failure</Badge>
                      : <Badge tone="success"><CircleCheck size={13} aria-hidden />Success</Badge>}
                  </span>
                </li>
              ))}
            </OwnerList>
          )}
        </Card>
      ) : null}

      {totalPages > 1 && (
        <nav aria-label="Audit pages" className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            <ChevronLeft size={15} aria-hidden />
            Previous
          </Button>
          <span aria-live="polite" className="text-[12px] tabular-nums text-[var(--text-3)]">
            Page {page} of {totalPages}
          </span>
          <Button
            size="sm"
            variant="secondary"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
            <ChevronRight size={15} aria-hidden />
          </Button>
        </nav>
      )}
    </Page>
  );
}
