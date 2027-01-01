import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  BookOpen, ChartNoAxesCombined, ChevronDown, Columns3, DatabaseBackup, History,
  LayoutDashboard, LogOut, ScrollText, Settings2, UserRound, UsersRound,
} from 'lucide-react';
import { useSession } from '../hooks/use-session';
import { cn } from '../lib/cn';
import { initials } from '../lib/format';
import { isThemeId, THEMES } from '../lib/theme';
import { Brand } from './Brand';
import { SyncStatusPill } from './SyncStatusPill';
import { ThemeMenu } from './ThemeMenu';
import { AvatarChip, PageHeader } from './ui/shell-primitives';
import { Popover } from './ui/overlays';
import { Label, Select } from './ui/primitives';

const userNavigation = [
  { to: '/home', label: 'Dashboard', short: 'Home', icon: LayoutDashboard },
  { to: '/ledger', label: 'Daily Ledger', short: 'Ledger', icon: BookOpen },
  { to: '/timeline', label: 'Timeline', icon: History },
  { to: '/analytics', label: 'Analytics', icon: ChartNoAxesCombined },
  { to: '/customers', label: 'Customers', short: 'Clients', icon: UsersRound },
];

const ownerNavigation = [
  { to: '/owner', label: 'Overview', icon: LayoutDashboard },
  { to: '/owner/users', label: 'Users', icon: UsersRound },
  { to: '/owner/columns', label: 'Columns', icon: Columns3 },
  { to: '/owner/audit', label: 'Audit', icon: ScrollText },
  { to: '/owner/system', label: 'System', icon: Settings2 },
];

function Navigation({ owner, mobile }: { owner: boolean; mobile?: boolean }) {
  const nav = useRef<HTMLElement>(null);
  const active = useRef<HTMLSpanElement>(null);
  const { pathname } = useLocation();
  const items: typeof userNavigation = owner ? ownerNavigation : userNavigation;

  useLayoutEffect(() => {
    const element = nav.current;
    const indicator = active.current;
    if (!element || !indicator) return;
    const link = element.querySelector<HTMLAnchorElement>('[aria-current="page"]');
    const place = () => {
      indicator.hidden = !link;
      if (!link) return;
      indicator.style.width = link.offsetWidth + 'px';
      indicator.style.transform = 'translateX(' + link.offsetLeft + 'px)';
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(element);
    for (const child of element.querySelectorAll('a')) observer.observe(child);
    return () => observer.disconnect();
  }, [pathname]);

  return (
    <nav className={cn('primary-nav no-print', mobile ? 'mobile-nav glass' : 'desktop-nav')} ref={nav} aria-label="Primary">
      <span className="nav-indicator" aria-hidden ref={active} />
      {items.map(({ to, icon: Icon, label, short }) => (
        <NavLink key={to} to={to} end={to === '/owner'}>
          <Icon size={mobile ? 20 : 17} aria-hidden />
          {mobile ? short ?? label : label}
        </NavLink>
      ))}
    </nav>
  );
}

function ProfileMenu() {
  const { user, signOut, theme, setTheme } = useSession();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const owner = user?.role === 'OWNER';
  const avatarName = user?.displayName || user?.email || '?';
  return (
    <>
      <button type="button" ref={ref} className="profile-trigger" aria-label={`Account menu for ${initials(avatarName)}`}
        aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}
        aria-current={pathname.startsWith('/account') ? 'page' : undefined}>
        <AvatarChip className="self-avatar" name={avatarName} />
        <ChevronDown size={15} aria-hidden />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} anchorRef={ref} width={260} label="Account menu">
        <div className="px-2 py-2.5 mb-1.5 border-b">
          <p className="text-[15px] font-semibold truncate">{user?.displayName}</p>
          <p className="truncate text-content-3 text-[13px]">{user?.email}</p>
        </div>
        {owner ? (
          <div className="px-2 py-2">
            <Label htmlFor="owner-theme">Appearance</Label>
            <Select
              id="owner-theme"
              value={theme}
              onChange={({ target }) => {
                if (isThemeId(target.value)) setTheme(target.value);
              }}
            >
              {THEMES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </Select>
          </div>
        ) : (
          <>
            <Link to="/account" className="menu-item" onClick={() => setOpen(false)}>
              <UserRound size={17} /> Account
            </Link>
            <Link to="/account/backup" className="menu-item" onClick={() => setOpen(false)}>
              <DatabaseBackup size={17} /> Backup and export
            </Link>
          </>
        )}
        <button className="menu-item" type="button" onClick={() => { setOpen(false); void signOut(); }}>
          <LogOut size={17} /> Sign out
        </button>
      </Popover>
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const { pathname } = useLocation();
  const owner = user?.role === 'OWNER';
  const main = useRef<HTMLElement>(null);
  const lastPath = useRef(pathname);

  useEffect(() => {
    if (pathname !== lastPath.current) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      main.current?.focus({ preventScroll: true });
    }
    lastPath.current = pathname;
    const heading = [...(owner ? ownerNavigation : userNavigation)].reverse()
      .find(({ to }) => pathname === to || pathname.startsWith(to + '/'));
    document.title = (heading?.label ?? 'Account') + ' · Ledger';
  }, [pathname, owner]);

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="app-bar glass no-print">
        <div className="app-bar-inner">
          <Brand to={owner ? '/owner' : '/home'} owner={owner} />
          <Navigation owner={owner} />
          <div className="app-tools">
            {!owner && <SyncStatusPill compact />}
            <ThemeMenu />
            <ProfileMenu key={pathname} />
          </div>
        </div>
      </header>
      <main tabIndex={-1} ref={main} id="main" className="app-main">
        {children}
      </main>
      <Navigation owner={owner} mobile />
    </>
  );
}

export function Page({ title, subtitle, actions, children, wide }: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={cn('page', wide && 'page-wide')}>
      {(title || actions) && <PageHeader title={title} subtitle={subtitle} actions={actions} />}
      {children}
    </div>
  );
}
