import { Link, useParams } from 'react-router-dom';
import { DatabaseBackup, History, Trash2, UserRound } from 'lucide-react';
import { Page } from '../../components/AppShell';
import { ProfileTab } from './ProfileTab';
import { BackupTab } from './BackupTab';
import { TrashTab } from './TrashTab';
import { ActivityTab } from './ActivityTab';
import './account.css';

const sections = [
  { path: '', label: 'Profile', icon: UserRound, screen: ProfileTab },
  { path: 'backup', label: 'Backup', icon: DatabaseBackup, screen: BackupTab },
  { path: 'trash', label: 'Trash', icon: Trash2, screen: TrashTab },
  { path: 'activity', label: 'Activity', icon: History, screen: ActivityTab },
];

export function AccountPage() {
  const { '*': path } = useParams();
  const current = sections.find((item) => item.path === path) ?? sections[0];
  const Screen = current.screen;

  return (
    <Page
      title="Account"
      actions={
        <nav className="segment account-nav" aria-label="Account">
          {sections.map(({ path, label, icon: Icon }) => (
            <Link
              key={path}
              to={path ? '/account/' + path : '/account'}
              aria-current={current.path === path ? 'page' : undefined}
            >
              <Icon aria-hidden size={16} />
              {label}
            </Link>
          ))}
        </nav>
      }
    >
      <div className="account-content animate-fade-rise" key={current.path}>
        <Screen />
      </div>
    </Page>
  );
}
