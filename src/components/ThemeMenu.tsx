import { Moon, Sun } from 'lucide-react';
import { useSession } from '../hooks/use-session';
import { isLightTheme } from '../lib/theme';

/** Fast light/dark switch. All saved tints are available from Account. */
export function ThemeMenu() {
  const { theme, setTheme } = useSession();
  const light = isLightTheme(theme);
  const Icon = light ? Moon : Sun;
  const label = light ? 'Switch to dark theme' : 'Switch to light theme';
  return (
    <button
      type="button"
      onClick={() => setTheme(light ? 'dark' : 'light')}
      aria-label={label}
      title={label}
      className="theme-switch btn btn-icon btn-secondary"
    >
      <Icon aria-hidden key={theme} size={19} />
    </button>
  );
}
