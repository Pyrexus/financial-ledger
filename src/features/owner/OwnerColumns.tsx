/**
 * Column management (11 section 7).
 *
 * The protective rules live in the Worker; this UI makes them legible:
 *  - system columns (is_system=1) show a lock and expose no destructive
 *    controls at all (11 s7.7)
 *  - "Delete" on a custom column ARCHIVES it (is_active=0); historical
 *    values are preserved and it can be reactivated (11 s7.6)
 *  - a true hard delete is only offered when the column has zero stored
 *    values, and still requires confirmation
 *  - retyping a column with existing data requires explicit confirmation
 *    (11 s7.5)
 */
import { useState } from 'react';
import { Archive, ArchiveRestore, Columns3, LockKeyhole, PencilLine, Plus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { COLUMN_TYPES } from '../../../shared/constants';
import { columnCreateSchema, type ColumnCreateInput } from '../../../shared/validation';
import type { ColumnDefinition } from '../../../shared/types';
import { Page } from '../../components/AppShell';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldError,
  Hint,
  Input,
  Label,
  SectionTitle,
} from '../../components/ui/primitives';
import { ConfirmDialog, Modal, useToast } from '../../components/ui/overlays';
import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from '../../lib/api';
import { LoadingRows, OwnerSelect, QueryNotice } from './OwnerUI';

const TYPE_LABEL: Record<ColumnDefinition['type'], string> = {
  TEXT: 'Text',
  NUMBER: 'Number',
  CURRENCY: 'Currency',
  CHECKBOX: 'Checkbox',
  DATE: 'Date',
  LONG_TEXT: 'Long text',
  SELECT: 'Select',
};

interface ColumnsResponse {
  items: Array<ColumnDefinition & { valueCount?: number }>;
}

export function OwnerColumns() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<ColumnDefinition | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [archiveTarget, setArchiveTarget] = useState<ColumnDefinition | null>(null);

  const columns = useQuery({
    queryKey: ['owner', 'columns'],
    queryFn: () => apiGet<ColumnsResponse>('/api/owner/columns'),
  });

  const invalidate = () => void qc.invalidateQueries({ queryKey: ['owner', 'columns'] });

  const create = useMutation({
    mutationFn: (v: ColumnCreateInput) => apiPost('/api/owner/columns', v),
    onSuccess: () => {
      invalidate();
      setAddOpen(false);
      toast({ title: 'Column added', description: 'It appears at the end of the ledger table.', tone: 'success' });
    },
  });

  const patch = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      apiPatch(`/api/owner/columns/${id}`, body),
    onSuccess: () => {
      invalidate();
      setRenameTarget(null);
      toast({ title: 'Column updated', tone: 'success' });
    },
    onError: (e) =>
      toast({
        title: 'Could not update column',
        description: e instanceof ApiError ? e.message : undefined,
        tone: 'danger',
      }),
  });

  const archive = useMutation({
    mutationFn: (id: string) => apiDelete(`/api/owner/columns/${id}`),
    onSuccess: () => {
      invalidate();
      setArchiveTarget(null);
      toast({
        title: 'Column archived',
        description: 'Existing values are preserved and it can be restored.',
        tone: 'neutral',
      });
    },
    onError: (e) =>
      toast({
        title: 'Could not archive column',
        description: e instanceof ApiError ? e.message : undefined,
        tone: 'danger',
      }),
  });

  const { data, isLoading } = columns;
  const items = data?.items ?? [];
  const system = items.filter((c) => c.isSystem).sort((a, b) => a.position - b.position);
  const custom = items.filter((c) => !c.isSystem).sort((a, b) => a.position - b.position);

  return (
    <Page
      title="Ledger Columns"
      subtitle="These settings apply to every user’s ledger."
      actions={
        <Button variant="primary" onClick={() => setAddOpen(true)}>
          <Plus aria-hidden size={17} />
          Add column
        </Button>
      }
    >
      <QueryNotice query={columns} resource="ledger columns" />
      {(isLoading || data) && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-5">
          <Card>
            <SectionTitle
              title="Standard Columns"
              action={<Badge tone="neutral"><LockKeyhole aria-hidden size={13} />Protected</Badge>}
            />
            <p className="mb-3 text-[13px] text-[var(--text-3)]">
              The order and type are fixed. These columns cannot be archived.
            </p>
            {isLoading ? (
              <LoadingRows count={5} />
            ) : (
              <ol aria-label="Standard columns" className="-mb-2 divide-y divide-[var(--border)]">
                {system.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-3">
                    <span className="num w-5 shrink-0 text-[12px] text-[var(--text-3)]">{c.position}</span>
                    <span className="min-w-0 flex-1 text-[13px] font-medium [overflow-wrap:anywhere]">{c.label}</span>
                    <Badge tone="neutral">{TYPE_LABEL[c.type] ?? c.type}</Badge>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Card>
            <SectionTitle
              title="Custom Columns"
              subtitle="These follow the standard columns in the order shown."
            />
            {isLoading ? (
              <LoadingRows count={2} />
            ) : custom.length === 0 ? (
              <EmptyState
                icon={<Columns3 size={22} aria-hidden />}
                title="No custom columns"
                description="The ledger shows only the nine standard columns."
                className="rounded-[16px] bg-[var(--surface-2)] px-4 py-10"
              />
            ) : (
              <ol aria-label="Custom columns" className="owner-custom-columns -mb-2 divide-y divide-[var(--border)]">
                {custom.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-4">
                    <span className="num w-5 shrink-0 text-[12px] text-[var(--text-3)]">{c.position}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13px] font-semibold [overflow-wrap:anywhere]">{c.label}</span>
                        <Badge tone="neutral">{TYPE_LABEL[c.type] ?? c.type}</Badge>
                        {c.isRequired && <Badge tone="warning">Required</Badge>}
                        {!c.isActive && <Badge tone="danger">Archived</Badge>}
                      </div>
                      <p className="mt-1 font-mono text-[12px] text-[var(--text-3)] [overflow-wrap:anywhere]">
                        {c.key}
                      </p>
                    </div>
                    <div
                      role="group"
                      aria-label={`Actions for ${c.label}`}
                      className="owner-column-actions flex items-center gap-1"
                    >
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setRenameTarget(c);
                          setRenameValue(c.label);
                        }}
                      >
                        <PencilLine size={14} aria-hidden />
                        Rename
                      </Button>
                      {c.isActive ? (
                        <Button size="sm" variant="ghost" onClick={() => setArchiveTarget(c)}>
                          <Archive size={14} aria-hidden />
                          Archive
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="subtle"
                          loading={patch.isPending && patch.variables?.id === c.id}
                          onClick={() => patch.mutate({ id: c.id, body: { isActive: true } })}
                        >
                          <ArchiveRestore size={14} aria-hidden />
                          Restore
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      )}

      <AddColumnModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSubmit={(v) => create.mutate(v)}
        submitting={create.isPending}
        error={create.error instanceof ApiError ? create.error.message : null}
      />

      <Modal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Rename Column"
        description="The storage key and existing values stay the same."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenameTarget(null)} data-close>Cancel</Button>
            <Button
              variant="primary"
              loading={patch.isPending}
              onClick={() =>
                renameTarget && patch.mutate({ id: renameTarget.id, body: { label: renameValue.trim() } })
              }
            >
              Save label
            </Button>
          </>
        }
      >
        <Label htmlFor="rename-label" required>Label</Label>
        <Input
          id="rename-label"
          value={renameValue}
          onChange={(e) => setRenameValue(e.target.value)}
          maxLength={60}
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => archiveTarget && archive.mutate(archiveTarget.id)}
        title={`Archive “${archiveTarget?.label}”?`}
        description="This hides the column from every ledger. You can restore it later with its existing values."
        confirmLabel="Archive column"
        loading={archive.isPending}
      />
    </Page>
  );
}

function AddColumnModal({
  open,
  onClose,
  onSubmit,
  submitting,
  error,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (v: ColumnCreateInput) => void;
  submitting: boolean;
  error: string | null;
}) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ColumnCreateInput>({
    resolver: zodResolver(columnCreateSchema),
    defaultValues: { type: 'TEXT', isRequired: false },
  });

  const label = watch('label');
  const submit = handleSubmit((v) => onSubmit(v));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a Custom Column"
      description="This column will appear after the standard columns in every ledger."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} data-close>Cancel</Button>
          <Button variant="primary" loading={submitting} onClick={() => void submit()}>
            Add column
          </Button>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-md px-3.5 py-3 text-[13px]"
            style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
          >
            {error}
          </div>
        )}
        <div>
          <Label htmlFor="col-label" required>Label</Label>
          <Input
            id="col-label"
            invalid={Boolean(errors.label)}
            {...register('label', {
              onChange: (e) => {
                // Derive a stable snake_case storage key from the label.
                const slug = String(e.target.value)
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '_')
                  .replace(/^_+|_+$/g, '')
                  .slice(0, 40);
                setValue('key', slug, { shouldValidate: Boolean(slug) });
              },
            })}
          />
          <FieldError>{errors.label?.message}</FieldError>
        </div>

        <div>
          <Label htmlFor="col-key" required>Storage key</Label>
          <Input id="col-key" className="font-mono text-[13px]" invalid={Boolean(errors.key)} {...register('key')} />
          <FieldError>{errors.key?.message}</FieldError>
          <Hint>You cannot change the key after creating the column.</Hint>
        </div>

        <div>
          <Label htmlFor="col-type" required>Type</Label>
          <OwnerSelect id="col-type" {...register('type')}>
            {COLUMN_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </OwnerSelect>
          <Hint>The type controls how values appear. They are stored as text.</Hint>
        </div>

        <label className="flex items-center gap-2.5 cursor-pointer select-none">
          <input type="checkbox" {...register('isRequired')} className="h-4 w-4 accent-[var(--accent)]" />
          <span className="text-[13px] text-[var(--text-2)]">Required field</span>
        </label>

        {label && (
          <div className="flex items-start gap-3 rounded-[14px] bg-[var(--accent-soft)] p-3 text-[13px] text-[var(--accent)]">
            <Columns3 size={17} aria-hidden className="mt-0.5" />
            <p className="min-w-0 [overflow-wrap:anywhere]">Column preview &nbsp; <strong>{label}</strong></p>
          </div>
        )}
      </form>
    </Modal>
  );
}
