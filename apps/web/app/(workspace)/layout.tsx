import Link from 'next/link';
import { redirect } from 'next/navigation';
import { api } from '@/lib/api';
import { readAccessToken } from '@/lib/session';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import type { AuthUser } from '@/lib/types';
import { signOutAction, toggleLocaleAction } from '../actions';
import { NavLink } from './nav-link';

/**
 * Navigation follows the source structure. Each entry declares the permission
 * that reveals it, so the sidebar reflects what the signed-in user may
 * actually do rather than showing dead links.
 */
const NAV = [
  { href: '/', key: 'dashboard', permission: 'dashboard:view', icon: '▦' },
  { href: '/reservations', key: 'reservations', permission: 'appointment:view', icon: '▣' },
  { href: '/packages', key: 'packages', permission: 'package:view', icon: '◇' },
  { href: '/patients', key: 'patients', permission: 'patient:view', icon: '♟' },
  { href: '/doctors', key: 'doctors', permission: 'doctor:view', icon: '✚' },
  { href: '/reports', key: 'reports', permission: 'report:view', icon: '◔' },
  { href: '/inventory', key: 'inventory', permission: 'inventory:view', icon: '▤' },
] as const;

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  if (!(await readAccessToken())) redirect('/login');

  const locale = await readLocale();
  const t = dict(locale);
  const me = await api<AuthUser>('/auth/me');
  const allowed = new Set(me.permissions);

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-e border-line bg-surface px-3 py-5 md:flex">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-lg font-bold text-white">
            ن
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold tracking-tight">Nabta</p>
            <p className="truncate text-xs text-muted">{t.providerWorkspace}</p>
          </div>
        </div>

        <nav className="flex flex-col gap-0.5">
          {NAV.filter((item) => allowed.has(item.permission)).map((item) => (
            <NavLink key={item.href} href={item.href} icon={item.icon} label={t[item.key]} />
          ))}
        </nav>

        <div className="mt-auto space-y-1 border-t border-line pt-3">
          <form action={toggleLocaleAction}>
            <button
              type="submit"
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted transition hover:bg-canvas hover:text-ink"
            >
              <span className="w-4 text-center">⌘</span>
              {t.language}
            </button>
          </form>

          <div className="rounded-lg px-3 py-2">
            <p className="truncate text-sm font-medium">{me.email}</p>
            <p className="text-xs text-muted">{me.permissions.length} permissions</p>
          </div>

          <form action={signOutAction}>
            <button
              type="submit"
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted transition hover:bg-canvas hover:text-ink"
            >
              <span className="w-4 text-center">⏻</span>
              {t.signOut}
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Compact nav for narrow screens; the system is desktop-first but
            must not become unusable on a tablet at the front desk. */}
        <div className="flex gap-1 overflow-x-auto border-b border-line bg-surface px-3 py-2 md:hidden">
          {NAV.filter((item) => allowed.has(item.permission)).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted"
            >
              {t[item.key]}
            </Link>
          ))}
        </div>
        {children}
      </div>
    </div>
  );
}
