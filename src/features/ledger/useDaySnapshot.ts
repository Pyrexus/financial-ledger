import { useLiveQuery } from 'dexie-react-hooks';
import type { LocalTransaction } from '../../../shared/types';
import type { LedgerDexie } from '../../offline/db';
import { listDayRows } from '../../offline/ledger-repo';

const empty: LocalTransaction[] = [];

/** Read a day and its rows together so date changes never mix two ledgers. */
export function useDaySnapshot(db: LedgerDexie | null, date: string) {
  const snapshot = useLiveQuery(async () => {
    if (!db) return;
    const day = await db.ledgerDays.where('date').equals(date).first();
    const rows = day ? await listDayRows(db, day.id) : empty;
    return { date, day, rows };
  }, [db, date]);

  if (snapshot?.date !== date) return { day: null, rows: empty, pending: true };
  return { day: snapshot.day ?? null, rows: snapshot.rows, pending: false };
}
