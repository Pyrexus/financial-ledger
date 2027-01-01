import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowRight, CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, localDateKey, monthKeyOf } from '../../../shared/business-rules';
import { Popover } from '../../components/ui/overlays';
import { Button, Input } from '../../components/ui/primitives';
import { formatDateLong, formatDateMedium, parseDateKey } from '../../lib/format';
import './date-picker.css';

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Clamp to the last day of a shorter month, e.g. 31 March → 28 or 29 February.
function shiftMonth(date: string, by: number) {
  const d = parseDateKey(date);
  const end = new Date(d.getFullYear(), d.getMonth() + by + 1, 0);
  end.setDate(Math.min(d.getDate(), end.getDate()));
  return localDateKey(end);
}

export function DatePicker({ value, onChange, max }: {
  value: string;
  onChange: (next: string) => void;
  max?: string;
}) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  function choose(next: string) {
    if (!next || (max && next > max)) return;
    setOpen(false);
    anchor.current?.focus({ preventScroll: true });
    if (next !== value) onChange(next);
  }

  return (
    <>
      <Button ref={anchor} size="sm" type="button" className="ledger-date-trigger"
        aria-label={`Select ledger date, ${formatDateMedium(value)}`}
        aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        <CalendarDays size={16} aria-hidden />
        {formatDateMedium(value)}
        <ChevronDown size={15} aria-hidden />
      </Button>
      <Popover open={open} anchorRef={anchor} onClose={() => setOpen(false)}
        width={334} label="Select ledger date">
        <Calendar value={value} max={max} onChoose={choose} />
      </Popover>
    </>
  );
}

function Calendar({ value, max, onChoose }: {
  value: string;
  max?: string;
  onChoose: (next: string) => void;
}) {
  const today = localDateKey();
  const [cursor, setCursor] = useState(max && max < value ? max : value);
  const focusedDay = useRef<HTMLButtonElement>(null);
  const dateField = useRef<HTMLInputElement>(null);
  const focusGrid = useRef(false);
  const month = monthKeyOf(cursor);
  const first = month + '-01';
  const start = addDays(first, -parseDateKey(first).getDay());
  const heading = parseDateKey(first).toLocaleDateString('en', { month: 'long', year: 'numeric' });

  useLayoutEffect(() => {
    if (focusGrid.current) {
      focusedDay.current?.focus();
      focusGrid.current = false;
    }
  }, [cursor]);

  function move(next: string, focus = false) {
    const target = max && next > max ? max : next;
    if (target === cursor) return;
    focusGrid.current = focus;
    setCursor(target);
  }

  function navigate(event: KeyboardEvent<HTMLTableElement>) {
    const weekday = parseDateKey(cursor).getDay();
    const jump = event.shiftKey ? 12 : 1;
    const offsets: Record<string, number> = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday, End: 6 - weekday,
    };
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      move(shiftMonth(cursor, event.key === 'PageUp' ? -jump : jump), true);
    } else if (event.key in offsets) {
      move(addDays(cursor, offsets[event.key]), true);
    } else return;
    event.preventDefault();
  }

  return (
    <div className="ledger-calendar">
      <header role="presentation">
        <Button type="button" variant="ghost" size="icon" aria-label="Previous month"
          onClick={() => move(shiftMonth(cursor, -1))}>
          <ChevronLeft size={18} aria-hidden />
        </Button>
        <h2 aria-live="polite">{heading}</h2>
        <Button type="button" variant="ghost" size="icon" aria-label="Next month"
          disabled={!!max && month >= monthKeyOf(max)}
          onClick={() => move(shiftMonth(cursor, 1), true)}>
          <ChevronRight size={18} aria-hidden />
        </Button>
      </header>
      <table role="grid" aria-label={heading} onKeyDown={navigate}>
        <thead>
          <tr>{weekdays.map((day) => <th scope="col" key={day} abbr={day}>{day.slice(0, 2)}</th>)}</tr>
        </thead>
        <tbody>
          {Array.from({ length: 6 }, (_, week) => (
            <tr key={week}>
              {weekdays.map((weekday, index) => {
                const date = addDays(start, week * 7 + index);
                const active = date === cursor;
                return (
                  <td key={weekday} aria-selected={date === value}>
                    <button type="button" ref={active ? focusedDay : undefined}
                      tabIndex={active ? 0 : -1} data-autofocus={active || undefined}
                      aria-label={formatDateLong(date)} aria-current={date === today ? 'date' : undefined}
                      data-outside={monthKeyOf(date) !== month || undefined}
                      disabled={!!max && date > max} onClick={() => onChoose(date)}>
                      {Number(date.slice(-2))}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <form onSubmit={(e) => { e.preventDefault(); onChoose(dateField.current?.value ?? ''); }}>
        <Input key={cursor} ref={dateField} type="date" defaultValue={cursor} required
          max={max} aria-label="Enter ledger date" />
        <Button type="submit" size="icon" variant="subtle" aria-label="Open entered date">
          <ArrowRight size={17} aria-hidden />
        </Button>
        {(!max || today <= max) && (
          <Button type="button" size="sm" variant="ghost" onClick={() => onChoose(today)}>Today</Button>
        )}
      </form>
    </div>
  );
}
