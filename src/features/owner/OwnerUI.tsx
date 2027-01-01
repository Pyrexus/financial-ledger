import type { ReactNode } from 'react';
export { QueryNotice, LoadingRows } from '../../components/ui/query-states';
export { Select as OwnerSelect } from '../../components/ui/primitives';

/** The header is a desktop scanning aid. Each item stays readable on its own on a phone. */
export function OwnerList({
  variant,
  label,
  headings,
  children,
}: {
  variant: 'users' | 'audit' | 'backups';
  label: string;
  headings: string[];
  children: ReactNode;
}) {
  return (
    <div className={'owner-list owner-' + variant}>
      <div className="owner-row owner-head" aria-hidden>
        {headings.map((heading) => <span key={heading}>{heading}</span>)}
      </div>
      <ul aria-label={label} className="divide-y divide-[var(--border)]">
        {children}
      </ul>
    </div>
  );
}
