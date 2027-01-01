import { ArrowUpRight, LockKeyhole } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Brand } from '../../components/Brand';
import { ThemeMenu } from '../../components/ThemeMenu';
import './auth.css';

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  owner = false,
  showReset = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  owner?: boolean;
  showReset?: boolean;
}) {
  return (
    <div className="auth">
      <div className="auth-art" aria-hidden />
      <header className="auth-bar">
        <Brand to="/login" />
        <ThemeMenu />
      </header>
      <main className="auth-main">
        <section className="auth-card elevated-glass" aria-labelledby="auth-title">
          <h1 id="auth-title">{title}</h1>
          {subtitle && <p className="auth-intro">{subtitle}</p>}
          {children}
          {footer && <div className="auth-alternative">{footer}</div>}
        </section>
      </main>
      <footer className="auth-bar">
        <p>
          <LockKeyhole size={15} aria-hidden />
          Private financial records. Access is restricted and audited.
        </p>
        {!owner && (
          <nav aria-label="Account access">
            {showReset && <Link to="/forgot-password">Reset password</Link>}
            <Link to="/owner/login">
              Owner sign-in <ArrowUpRight size={15} aria-hidden />
            </Link>
          </nav>
        )}
      </footer>
    </div>
  );
}
