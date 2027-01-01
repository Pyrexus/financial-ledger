/**
 * Personal activity log (12-audit-logging.txt section 7: users see their own
 * scope, at least the last 7 days). Secrets are never logged server-side, so
 * there is nothing sensitive to hide here.
 */
import { useQuery } from '@tanstack/react-query';
import type { AuditEntry, ListResponse } from '../../../shared/types';
import {
  BookOpen, CircleAlert, CloudCheck, DatabaseBackup, History, LogIn,
  LogOut, Settings2, UserRound, UsersRound,
} from 'lucide-react';
import { IconChip } from '../../components/ui/shell-primitives';
import { LoadingRows, QueryNotice } from '../../components/ui/query-states';
import { Badge, Card, EmptyState, SectionTitle } from '../../components/ui/primitives';
import { apiGet } from '../../lib/api';
import { formatDateTime } from '../../lib/format';

/** Human phrasing for audit action codes. */
const LABELS: Record<string, string> = {
  LOGIN_SUCCESS: 'Signed in',
  LOGIN_FAILURE: 'Failed sign-in attempt',
  LOGOUT: 'Signed out',
  SIGNUP_SUCCESS: 'Account created',
  SIGNUP_FAILURE: 'Failed sign-up attempt',
  PROFILE_CREATED: 'Profile created',
  AVATAR_UPDATED: 'Profile photo updated',
  DISPLAY_NAME_CHANGED: 'Display name updated',
  BIO_CHANGED: 'Bio updated',
  THEME_CHANGED: 'Theme changed',
  NOTE_ADDED: 'Note added',
  NOTE_EDITED: 'Note edited',
  NOTE_REMOVED: 'Note removed',
  DAY_MARKED_OFF: 'Day marked as Day Off',
  DAY_REOPENED: 'Day reopened',
  IMPORT_RESTORED: 'Backup restored',
  SIGNUP: 'Account created',
  PROFILE_UPDATED: 'Profile updated',
  SETTINGS_UPDATED: 'Settings updated',
  TRANSACTION_CREATED: 'Transaction added',
  TRANSACTION_UPDATED: 'Transaction edited',
  TRANSACTION_DELETED: 'Transaction deleted',
  TRANSACTION_RESTORED: 'Transaction restored',
  TRANSACTION_PURGED: 'Transaction permanently deleted',
  TRANSACTION_COMPLETION_REJECTED: 'Completion rejected — required fields missing',
  NOTE_UPDATED: 'Note updated',
  CUSTOMER_CREATED: 'Customer added',
  CUSTOMER_UPDATED: 'Customer updated',
  CUSTOMER_DELETED: 'Customer removed',
  LEDGER_DAY_CREATED: 'Ledger day opened',
  LEDGER_DAY_MARKED_OFF: 'Day marked as Day Off',
  LEDGER_DAY_REOPENED: 'Day reopened',
  SYNC_BATCH_APPLIED: 'Offline changes synced',
  SYNC_CONFLICT_DETECTED: 'Sync conflict resolved',
  EXPORT_GENERATED: 'Data exported',
  BACKUP_IMPORTED: 'Backup imported',
};

function activityIcon(action: string) {
  if (action.startsWith('LOGIN')) return LogIn;
  if (action === 'LOGOUT') return LogOut;
  if (action.startsWith('CUSTOMER')) return UsersRound;
  if (action.startsWith('SYNC')) return CloudCheck;
  if (/^(IMPORT|EXPORT|BACKUP)/.test(action)) return DatabaseBackup;
  if (/^(THEME|SETTINGS)/.test(action)) return Settings2;
  if (/^(PROFILE|DISPLAY|BIO|AVATAR|SIGNUP)/.test(action)) return UserRound;
  return BookOpen;
}

export function ActivityTab() {
  const activity = useQuery({
    queryKey: ['audit', 'me'],
    queryFn: () => apiGet<ListResponse<AuditEntry>>('/api/audit/me?pageSize=60'),
  });
  const { data, isLoading } = activity;

  return (
    <Card>
      <SectionTitle title="Activity" subtitle="Recent actions on your account, newest first." />
      <QueryNotice query={activity} resource="account activity" />
      {isLoading && <LoadingRows count={6} />}
      {data && (data.items.length === 0 ? (
        <EmptyState
          icon={<History size={22} />}
          title="No activity recorded"
          description="Your account actions will appear here."
        />
      ) : (
        <ol aria-label="Account activity" className="divide-y divide-line border-t border-line">
          {data.items.map((e) => {
            const failed = e.result === 'FAILURE';
            const Icon = failed ? CircleAlert : activityIcon(e.action);
            return (
              <li key={e.id} className="account-log">
                <IconChip tone={failed ? 'danger' : 'accent'}><Icon size={18} /></IconChip>
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-semibold text-sm">
                    {LABELS[e.action] ?? e.action.replace(/_/g, ' ').toLowerCase()}
                  </p>
                  {failed && <Badge tone="danger">Failed</Badge>}
                  {e.resourceType && (
                    <p className="text-xs text-content-3 capitalize">{e.resourceType.replace(/_/g, ' ')}</p>
                  )}
                </div>
                <time dateTime={new Date(e.createdAt).toISOString()}>{formatDateTime(e.createdAt)}</time>
              </li>
            );
          })}
        </ol>
      ))}
    </Card>
  );
}
