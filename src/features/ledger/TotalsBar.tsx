import { memo } from 'react';
import { CheckCheck, CloudUpload, Plus } from 'lucide-react';
import type { DayTotals } from '../../../shared/types';
import { NumberFlow } from '../../components/ui/NumberFlow';
import { Button } from '../../components/ui/primitives';
import { formatMoney, formatNumber, type CurrencyKey } from '../../lib/format';

const figures = [
  ['INR', 'INR', 'totalInr'],
  ['USDT', 'USDT', 'totalUsdt'],
  ['Final RUB', 'RUB', 'totalRub'],
  ['Extras', 'EXTRAS', 'totalExtras'],
] as const satisfies ReadonlyArray<readonly [string, CurrencyKey, keyof DayTotals]>;

/** Include all local changes in the visible totals, even while offline. */
export const TotalsBar = memo(function TotalsBar({ totals, pendingSync, onAddRow }: {
  totals: DayTotals;
  pendingSync: number;
  onAddRow?: () => void;
}) {
  const { completedCount, rowCount, pendingCount } = totals;
  const pct = rowCount ? Math.round(completedCount / rowCount * 100) : 0;
  return (
    <aside className="ledger-dock elevated-glass no-print" aria-label="Daily totals">
      <dl className="dock-amounts" aria-live="polite" aria-atomic="true">
        {figures.map(([label, currency, key]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd title={formatMoney(totals[key], currency)}>
              <NumberFlow value={totals[key]} currency={currency} />
            </dd>
          </div>
        ))}
      </dl>
      <div className="dock-progress">
        <div className="dock-counts" role="status">
          <span>
            <CheckCheck size={16} aria-hidden />
            {formatNumber(completedCount)} of {formatNumber(rowCount)} done
          </span>
          {pendingSync > 0 ? (
            <span className="dock-pending"><CloudUpload size={14} aria-hidden /> {formatNumber(pendingSync)} unsynced</span>
          ) : pendingCount > 0 ? (
            <span className="dock-pending">{formatNumber(pendingCount)} pending</span>
          ) : (
            <span>100%</span>
          )}
        </div>
        <div className="dock-track" role="progressbar" aria-label="Order completion" aria-valuenow={pct}>
          <span style={{ transform: 'scaleX(' + pct / 100 + ')' }} />
        </div>
      </div>
      {onAddRow && (
        <Button onClick={onAddRow} className="dock-add" variant="primary" type="button">
          <Plus size={18} aria-hidden />Add row
        </Button>
      )}
    </aside>
  );
});
