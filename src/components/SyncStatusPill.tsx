/**
 * Persistent sync/offline indicator (16 s6: Offline, Saving, Syncing,
 * Synced, Sync Failed are first-class designed states).
 *
 * Deliberately quiet: a small pill that only becomes colourful when
 * something needs attention. Never a modal, never a blocking banner.
 */
import { useEffect, useState } from 'react';
import { CloudCheck, CloudAlert, CloudOff, LoaderCircle } from 'lucide-react';
import { formatRelative } from '../lib/format';
import { getSyncEngine, type SyncState } from '../offline/sync-engine';
import { retryAllFailed } from '../offline/queue';
import { useSession } from '../hooks/use-session';
import { useToast } from './ui/overlays';

export function useSyncState(): SyncState {
  const [state, setState] = useState<SyncState>(
    () =>
      getSyncEngine()?.getState() ?? {
        phase: 'IDLE',
        pending: 0,
        failed: 0,
        lastSyncAt: null,
        lastError: null,
        conflicts: [],
      },
  );

  useEffect(() => {
    // The engine is created after the session resolves, so poll briefly
    // until it exists, then subscribe.
    let unsub: (() => void) | undefined;
    const attach = () => {
      const engine = getSyncEngine();
      if (engine) {
        unsub = engine.subscribe(setState);
        return true;
      }
      return false;
    };
    if (!attach()) {
      const t = window.setInterval(() => {
        if (attach()) window.clearInterval(t);
      }, 400);
      return () => {
        window.clearInterval(t);
        unsub?.();
      };
    }
    return () => unsub?.();
  }, []);

  return state;
}

export function SyncStatusPill({ compact }: { compact?: boolean }) {
  const state = useSyncState();
  const { db } = useSession();
  const { toast } = useToast();
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const offline = !online || state.phase === 'OFFLINE';
  const failed = state.failed > 0;
  const syncing = state.phase === 'SYNCING' || (state.pending > 0 && online);

  const tone = offline ? 'warning' : failed ? 'danger' : syncing ? 'info' : 'success';
  const label = offline
    ? compact ? 'Offline' : `Offline · ${state.pending} queued`
    : failed
      ? compact ? 'Retry' : `${state.failed} failed`
      : syncing
        ? compact ? 'Syncing' : `Syncing ${state.pending}`
        : compact
          ? 'Synced'
          : // "Synced never" reads as a glitch; say what is actually true.
            state.lastSyncAt
            ? `Synced ${formatRelative(state.lastSyncAt)}`
            : state.pending > 0
              ? 'Not yet synced'
              : 'Up to date';

  const Icon = offline ? CloudOff : failed ? CloudAlert : syncing ? LoaderCircle : CloudCheck;
  const onRetry = async () => {
    if (!db) return;
    const n = await retryAllFailed(db);
    void getSyncEngine()?.flush();
    toast({ title: n > 0 ? `Retrying ${n} change${n === 1 ? '' : 's'}` : 'Nothing to retry', tone: 'info' });
  };

  return (
    <button
      type="button"
      onClick={failed ? onRetry : () => void getSyncEngine()?.flush()}
      title={state.lastError || (offline
        ? state.pending + ' changes saved locally. Sync resumes when online.'
        : state.lastSyncAt ? 'Last synced ' + formatRelative(state.lastSyncAt) : 'Sync now')}
      aria-label={label + (failed ? ' · retry failed changes' : ' · sync now')}
      className="sync-state"
      data-tone={tone}
    >
      <Icon aria-hidden size={18} className={syncing && !offline && !failed ? 'animate-spin-slow' : undefined} />
      <span aria-live="polite">{label}</span>
    </button>
  );
}

/**
 * Full-width offline notice for the ledger screen. Calm and informative:
 * offline is a supported mode, not an error (13 s1).
 */
export function OfflineBanner() {
  const state = useSyncState();
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  if (online && state.phase !== 'OFFLINE') return null;

  return (
    <div
      className="flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 mb-3 no-print"
      style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}
      role="status"
    >
      <CloudOff size={18} aria-hidden />
      <p className="text-[12.5px] leading-snug">
        <span className="font-semibold">Working offline.</span> Your entries are saved on this
        device and will sync automatically when you reconnect
        {state.pending > 0 ? ` (${state.pending} waiting)` : ''}.
      </p>
    </div>
  );
}
