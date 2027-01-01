import { CircleAlert, RefreshCw, WifiOff } from 'lucide-react';
import { Button, Skeleton } from './primitives';

interface QueryState {
  data: unknown;
  isError: boolean;
  isPaused: boolean;
  isFetching: boolean;
  refetch: () => Promise<unknown>;
}

/** A failed refresh can still have useful, previously loaded data. */
export function QueryNotice({ query, resource }: { query: QueryState; resource: string }) {
  if (!query.isError && !query.isPaused) return null;
  const offline = query.isPaused;
  const Icon = offline ? WifiOff : CircleAlert;
  return (
    <div
      role={offline ? 'status' : 'alert'}
      className="mb-4 flex items-center gap-3 rounded-[16px] px-4 py-3 text-[13px]"
      style={{
        background: offline ? 'var(--warning-soft)' : 'var(--danger-soft)',
        color: offline ? 'var(--warning)' : 'var(--danger)',
      }}
    >
      <Icon aria-hidden size={18} className="shrink-0" />
      <p className="min-w-0 flex-1">
        {offline ? 'Reconnect to load ' : 'Could not load '}{resource}.
        {query.data != null && ' Showing the last available data.'}
      </p>
      {!offline && (
        <Button size="sm" variant="secondary" loading={query.isFetching} onClick={() => void query.refetch()}>
          {!query.isFetching && <RefreshCw aria-hidden size={14} />}
          Retry
        </Button>
      )}
    </div>
  );
}

export function LoadingRows({ count = 4 }: { count?: number }) {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Loading</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} aria-hidden className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-2.5 w-2/3" />
          </div>
          <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}
