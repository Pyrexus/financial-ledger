import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { formatMoney, formatNumber, type CurrencyKey } from '../../lib/format';
import { cn } from '../../lib/cn';

interface NumberFlowProps {
  value: number;
  currency?: CurrencyKey;
  className?: string;
  decimals?: number;
}

/**
 * Keep the exact, formatted value in the accessibility tree and use it to
 * reserve width. Only the visible copy changes while the figure settles.
 * Direct text updates avoid rendering the ledger on every animation frame.
 */
export function NumberFlow({ value, currency, decimals = 0, className }: NumberFlowProps) {
  const display = useRef<HTMLSpanElement>(null);
  const current = useRef(0);
  const mounted = useRef(false);
  const formatted = currency ? formatMoney(value, currency) : formatNumber(value, decimals);

  useLayoutEffect(() => {
    const el = display.current;
    if (!el) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const from = current.current;
    const duration = mounted.current ? 240 : 480;
    const start = performance.now();
    let frame: number;
    const finish = () => {
      current.current = value;
      mounted.current = true;
      el.textContent = formatted;
    };
    if (motion.matches || value === from) {
      finish();
      return;
    }
    const digits = currency ? 2 : decimals;
    const formatter = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: digits, maximumFractionDigits: digits,
    });
    const prefix = formatted.match(/^[^\d-]*/)?.[0] ?? '';
    const tick = (now: number) => {
      const t = Math.max(0, (now - start) / duration);
      if (t >= 1 || motion.matches) return finish();
      current.current = from + (value - from) * (1 - (1 - t) ** 4);
      el.textContent = prefix + formatter.format(current.current);
      frame = requestAnimationFrame(tick);
    };
    tick(start);
    return () => cancelAnimationFrame(frame);
  }, [value, currency, decimals, formatted]);

  return (
    <span className={cn('num figure', formatted.length > 11 && 'figure-long',
      formatted.length > 15 && 'figure-wide', className)}
      style={{ '--figure-length': formatted.length } as CSSProperties}>
      <span className="figure-value">{formatted}</span>
      <span aria-hidden="true" ref={display} className="figure-motion" />
    </span>
  );
}
