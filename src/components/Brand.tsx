import { Link } from 'react-router-dom';
import { cn } from '../lib/cn';

export function Brand({ to = '/', owner, className }: {
  to?: string;
  owner?: boolean;
  className?: string;
}) {
  return (
    <Link to={to} className={cn('brand', className)} aria-label={owner ? 'Ledger owner overview' : 'Ledger home'}>
      <img src="/favicon.svg" width="38" height="38" alt="" />
      <span>Ledger</span>
      {owner && <small>Owner</small>}
    </Link>
  );
}
