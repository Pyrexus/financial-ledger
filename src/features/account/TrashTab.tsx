/**
 * Trash (07 section 6): soft-deleted rows, restorable. Permanent purge is
 * explicit and irreversible, and the Worker refuses to purge anything that
 * is not already soft-deleted.
 */
import { RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ListResponse, Transaction } from '../../../shared/types';
import { AvatarChip } from '../../components/ui/shell-primitives';
import { LoadingRows, QueryNotice } from '../../components/ui/query-states';
import { Button, Card, EmptyState, SectionTitle } from '../../components/ui/primitives';
import { ConfirmDialog, useToast } from '../../components/ui/overlays';
import { ApiError, apiDelete, apiGet, apiPost } from '../../lib/api';
import { formatDateMedium, formatMoney, formatRelative } from '../../lib/format';

export function TrashTab() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [purgeTarget, setPurgeTarget] = useState<Transaction | null>(null);

  const trash = useQuery({
    queryKey: ['trash'],
    queryFn: () => apiGet<ListResponse<Transaction>>('/api/transactions/trash?pageSize=100'),
  });

  const restore = useMutation({
    mutationFn: (id: string) => apiPost(`/api/transactions/${id}/restore`),
    onError: (e) => toast({
      title: 'Could not restore the row',
      description: e instanceof ApiError ? e.message : 'Try again in a moment.',
      tone: 'danger',
    }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['trash'] });
      toast({ title: 'Row restored', description: 'It is back on its original day.', tone: 'success' });
    },
  });

  const purge = useMutation({
    mutationFn: (id: string) => apiDelete(`/api/transactions/${id}/purge`),
    onError: (e) => toast({
      title: 'Could not delete the row',
      description: e instanceof ApiError ? e.message : 'Try again in a moment.',
      tone: 'danger',
    }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['trash'] });
      setPurgeTarget(null);
      toast({ title: 'Permanently deleted', tone: 'neutral' });
    },
  });

  const { data, isLoading } = trash;
  return (
    <Card>
      <SectionTitle
        title="Trash"
        subtitle="Restore a deleted row to its original day or delete it permanently."
      />
      <QueryNotice query={trash} resource="deleted rows" />
      {isLoading && <LoadingRows count={3} />}
      {data && (data.items.length === 0 ? (
        <EmptyState
          icon={<Trash2 size={22} />}
          title="Trash is empty"
          description="Rows you delete from the ledger will appear here."
        />
      ) : (
        <ul aria-label="Deleted rows" className="divide-y divide-line border-t border-line">
          {data.items.map((t) => (
            <li key={t.id} className="account-log account-trash-row">
              <AvatarChip name={t.customerNameSnapshot} />
              <div>
                <p className="text-sm font-semibold">{t.customerNameSnapshot || 'Unnamed row'}</p>
                <p className="mt-1 text-xs text-content-3">
                  {t.date && formatDateMedium(t.date)}{t.date && ' · '}Deleted {formatRelative(t.deletedAt)}
                </p>
              </div>
              <span className="num">{formatMoney(t.inrAmount, 'INR')}</span>
              <div className="account-trash-actions flex items-center gap-2">
                <Button
                  size="sm"
                  disabled={restore.isPending || purge.isPending}
                  loading={restore.isPending && restore.variables === t.id}
                  onClick={() => restore.mutate(t.id)}
                >
                  {!(restore.isPending && restore.variables === t.id) && <RotateCcw aria-hidden size={15} />}
                  Restore
                </Button>
                <Button
                  size="sm" variant="ghost" className="text-danger"
                  disabled={restore.isPending || purge.isPending}
                  onClick={() => setPurgeTarget(t)}
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ))}

      <ConfirmDialog
        open={Boolean(purgeTarget)}
        onClose={() => setPurgeTarget(null)}
        onConfirm={() => purgeTarget && purge.mutate(purgeTarget.id)}
        title="Permanently delete this row?"
        description={(purgeTarget?.customerNameSnapshot || 'Unnamed row') +
          (purgeTarget?.date ? ' · ' + formatDateMedium(purgeTarget.date) : '') +
          '. This removes the row from the database and cannot be undone.'}
        confirmLabel="Delete forever"
        destructive
        loading={purge.isPending}
      />
    </Card>
  );
}
