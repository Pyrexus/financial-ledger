/**
 * User management (11 section 2).
 *
 * MAX_USERS is enforced by the SAME server-side check as self-signup - the
 * count shown here comes from the Worker, never computed client-side.
 * Delete defaults to deactivation; permanent purge is a separate, clearly
 * dangerous action behind extra confirmation (11 s2.4).
 */
import { useState } from 'react';
import { CircleCheck, CirclePause, KeyRound, ShieldCheck, Trash2, TriangleAlert, UserRoundPlus, UsersRound } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LIMITS } from '../../../shared/constants';
import { ownerCreateUserSchema, type OwnerCreateUserInput } from '../../../shared/validation';
import type { OwnerUserRow } from '../../../shared/types';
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
} from '../../components/ui/primitives';
import { Modal, useToast } from '../../components/ui/overlays';
import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from '../../lib/api';
import { formatDateMedium, formatNumber, formatRelative } from '../../lib/format';
import { AvatarChip } from '../../components/ui/shell-primitives';
import { CapacityCard } from './HealthCard';
import { LoadingRows, OwnerList, QueryNotice } from './OwnerUI';

interface UsersResponse {
  items: OwnerUserRow[];
  userCount: number;
  maxUsers: number;
}

export function OwnerUsers() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [purgeTarget, setPurgeTarget] = useState<OwnerUserRow | null>(null);
  const [purgeConfirmText, setPurgeConfirmText] = useState('');

  const users = useQuery({
    queryKey: ['owner', 'users'],
    queryFn: () => apiGet<UsersResponse>('/api/owner/users'),
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['owner'] });
  };

  const create = useMutation({
    mutationFn: (input: OwnerCreateUserInput) => apiPost('/api/owner/users', input),
    onSuccess: () => {
      invalidate();
      setAddOpen(false);
      toast({ title: 'User created', description: 'Share the temporary password securely.', tone: 'success' });
    },
  });

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'DISABLED' }) =>
      apiPatch(`/api/owner/users/${id}`, { status }),
    onSuccess: (_d, v) => {
      invalidate();
      toast({
        title: v.status === 'ACTIVE' ? 'User reactivated' : 'User deactivated',
        description: v.status === 'DISABLED' ? 'Their data is fully retained.' : undefined,
        tone: 'success',
      });
    },
  });

  const purge = useMutation({
    mutationFn: (id: string) => apiDelete(`/api/owner/users/${id}?purge=true`),
    onSuccess: () => {
      invalidate();
      setPurgeTarget(null);
      setPurgeConfirmText('');
      toast({ title: 'User data purged', tone: 'neutral' });
    },
    onError: (e) =>
      toast({ title: 'Purge failed', description: e instanceof ApiError ? e.message : undefined, tone: 'danger' }),
  });

  const [resetTarget, setResetTarget] = useState<OwnerUserRow | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const meetsPasswordMinimum = newPassword.length >= LIMITS.passwordMin;
  const [resetError, setResetError] = useState<string | null>(null);

  const resetPasswordMut = useMutation({
    mutationFn: ({ id, password }: { id: string; password: string }) =>
      apiPatch(`/api/owner/users/${id}`, { password }),
    onSuccess: () => {
      invalidate();
      setResetTarget(null);
      setNewPassword('');
      toast({
        title: 'Password updated',
        description: 'New password has been set. Share it securely with the user.',
        tone: 'success',
      });
    },
    onError: (e) => {
      setResetError(e instanceof ApiError ? e.message : 'Could not update password');
    },
  });

  const { data, isLoading } = users;
  const atCapacity = data ? data.userCount >= data.maxUsers : false;

  return (
    <Page
      title="Users"
      actions={
        <Button variant="primary" disabled={atCapacity} onClick={() => setAddOpen(true)}>
          <UserRoundPlus aria-hidden size={17} />
          Add user
        </Button>
      }
    >
      <QueryNotice query={users} resource="user accounts" />
      {setStatus.isError && (
        <div role="alert" className="mb-4 rounded-[14px] bg-[var(--danger-soft)] p-4 text-[13px] text-[var(--danger)]">
          {setStatus.error instanceof ApiError ? setStatus.error.message : 'Could not update this account.'}
        </div>
      )}
      {setStatus.isPaused && (
        <p role="status" className="mb-4 text-[13px] text-[var(--warning)]">
          Waiting for a connection to update this account.
        </p>
      )}
      {isLoading ? (
        <Card><LoadingRows /></Card>
      ) : data ? (
        <Card padded={false} className="overflow-hidden">
          <CapacityCard used={data.userCount} max={data.maxUsers} compact />
          {data.items.length === 0 ? (
            <EmptyState
              icon={<UsersRound aria-hidden size={22} />}
              title="No users yet"
              description="Create the first account to get started."
            />
          ) : (
            <OwnerList
              variant="users"
              label="User accounts"
              headings={['Account', 'Joined', 'Activity', 'Status', 'Actions']}
            >
              {data.items.map((u) => (
                <li key={u.id} className="owner-row">
                  <div className="flex min-w-0 items-center gap-3">
                    <AvatarChip name={u.displayName} email={u.email} size={38} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold">{u.displayName || '—'}</span>
                        {u.role === 'OWNER' && <Badge tone="accent"><ShieldCheck size={13} aria-hidden />Owner</Badge>}
                        {u.authProvider === 'GOOGLE' && <Badge tone="neutral">Google</Badge>}
                      </div>
                      <p className="mt-0.5 text-[12px] text-[var(--text-3)]">{u.email}</p>
                    </div>
                  </div>

                  <div className="owner-user-history">
                    <time dateTime={new Date(u.createdAt).toISOString()} className="text-[12px] tabular-nums text-[var(--text-3)]">
                      <span className="owner-joined">Joined </span>
                      {formatDateMedium(new Date(u.createdAt).toISOString().slice(0, 10))}
                    </time>
                    <div className="owner-user-activity">
                      <span>
                        <span className="num">{formatNumber(u.transactionCount)}</span>{' '}
                        {u.transactionCount === 1 ? 'transaction' : 'transactions'}
                      </span>
                      <span className="text-[12px] text-[var(--text-3)]">Last seen {formatRelative(u.lastLoginAt)}</span>
                    </div>
                  </div>

                  <div className="owner-user-state">
                    {u.status === 'DISABLED'
                      ? <Badge tone="danger"><CirclePause aria-hidden size={13} />Disabled</Badge>
                      : <Badge tone="success"><CircleCheck aria-hidden size={13} />Active</Badge>}
                  </div>

                  {u.role !== 'OWNER' && (
                    <div className="owner-actions" role="group" aria-label={`Actions for ${u.displayName || u.email}`}>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setResetTarget(u);
                          setNewPassword('');
                          setResetError(null);
                        }}
                      >
                        <KeyRound className="owner-action-detail" size={14} aria-hidden />
                        Reset password
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={setStatus.isPending && setStatus.variables?.id === u.id}
                        onClick={() =>
                          setStatus.mutate({
                            id: u.id,
                            status: u.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE',
                          })
                        }
                      >
                        {u.status === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-[var(--danger)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        aria-label={`Purge ${u.displayName || u.email}`}
                        title="Purge user data"
                        onClick={() => setPurgeTarget(u)}
                      >
                        <Trash2 size={15} aria-hidden />
                        <span className="owner-action-detail">Purge</span>
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </OwnerList>
          )}
        </Card>
      ) : null}

      <AddUserModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSubmit={(v) => create.mutate(v)}
        submitting={create.isPending}
        error={create.error instanceof ApiError ? create.error.message : null}
      />

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => {
          setResetTarget(null);
          setNewPassword('');
          setResetError(null);
        }}
        title="Reset Password"
        description="Changing the password signs this user out of every existing session."
        footer={
          <>
            <Button
              variant="ghost"
              data-close
              onClick={() => {
                setResetTarget(null);
                setNewPassword('');
                setResetError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={resetPasswordMut.isPending}
              disabled={!meetsPasswordMinimum}
              onClick={() => {
                if (resetTarget && meetsPasswordMinimum) {
                  resetPasswordMut.mutate({ id: resetTarget.id, password: newPassword });
                }
              }}
            >
              Set new password
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {resetTarget && (
            <div className="flex items-center gap-3 rounded-[14px] bg-[var(--surface-2)] p-3">
              <AvatarChip name={resetTarget.displayName} email={resetTarget.email} />
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="text-[13px] font-semibold">{resetTarget.displayName}</p>
                <p className="text-[12px] text-[var(--text-3)]">{resetTarget.email}</p>
              </div>
            </div>
          )}
          {resetError && (
            <div
              role="alert"
              className="rounded-md px-3 py-2 text-[12.5px]"
              style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              {resetError}
            </div>
          )}
          <Label htmlFor="reset-pw" className="!mb-0" required>New password</Label>
          <Input
            id="reset-pw"
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            minLength={LIMITS.passwordMin}
            placeholder={`At least ${LIMITS.passwordMin} characters`}
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              setResetError(null);
            }}
          />
          <Hint>Share the new password through a secure channel.</Hint>
        </div>
      </Modal>

      {/* Purge requires typing the email: a deliberate friction step. */}
      <Modal
        open={Boolean(purgeTarget)}
        onClose={() => {
          setPurgeTarget(null);
          setPurgeConfirmText('');
        }}
        title="Permanently Purge User Data"
        description="This deletes all of their transactions, customers and ledger days. Audit records are retained without a user reference."
        footer={
          <>
            <Button
              variant="ghost"
              data-close
              onClick={() => {
                setPurgeTarget(null);
                setPurgeConfirmText('');
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={purge.isPending}
              disabled={purgeConfirmText !== purgeTarget?.email}
              onClick={() => purgeTarget && purge.mutate(purgeTarget.id)}
            >
              Purge permanently
            </Button>
          </>
        }
      >
        <div className="mb-4 flex items-start gap-2.5 rounded-[14px] bg-[var(--danger-soft)] p-3 text-[13px] text-[var(--danger)]">
          <TriangleAlert size={17} aria-hidden className="mt-0.5 shrink-0" />
          <p><strong>Purging cannot be undone.</strong> Deactivating blocks access and keeps all records.</p>
        </div>
        <Label htmlFor="purge-confirm">
          Type <span className="font-mono text-[var(--text-1)] [overflow-wrap:anywhere]">{purgeTarget?.email}</span> to confirm
        </Label>
        <Input
          id="purge-confirm"
          value={purgeConfirmText}
          onChange={(e) => setPurgeConfirmText(e.target.value)}
          autoComplete="off"
        />
      </Modal>

    </Page>
  );
}

function AddUserModal({
  open,
  onClose,
  onSubmit,
  submitting,
  error,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (v: OwnerCreateUserInput) => void;
  submitting: boolean;
  error: string | null;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<OwnerCreateUserInput>({ resolver: zodResolver(ownerCreateUserSchema) });

  const submit = handleSubmit((v) => onSubmit(v));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add User"
      description="This account will use one of the available user slots."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} data-close>Cancel</Button>
          <Button variant="primary" loading={submitting} onClick={() => void submit()}>
            Create user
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
          <Label htmlFor="ou-name" required>Display name</Label>
          <Input id="ou-name" invalid={Boolean(errors.displayName)} {...register('displayName')} />
          <FieldError>{errors.displayName?.message}</FieldError>
        </div>
        <div>
          <Label htmlFor="ou-email" required>Email</Label>
          <Input id="ou-email" type="email" autoCapitalize="none" spellCheck={false} invalid={Boolean(errors.email)} {...register('email')} />
          <FieldError>{errors.email?.message}</FieldError>
        </div>
        <div>
          <Label htmlFor="ou-pw" required>Temporary password</Label>
          <Input id="ou-pw" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} invalid={Boolean(errors.tempPassword)} {...register('tempPassword')} />
          <FieldError>{errors.tempPassword?.message}</FieldError>
          <Hint>Share this password through a secure channel. Only its hash is stored.</Hint>
        </div>
      </form>
    </Modal>
  );
}
