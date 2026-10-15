import { redirect } from 'next/navigation';
import { api } from '@/lib/api';
import { getMe, getReference } from '@/lib/format';
import { readAccessToken } from '@/lib/session';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import type { IconName } from '@/components/icons';
import type { AuthUser, DaySummary, Notice } from '@/lib/types';
import { signOutAction } from '../actions';
import { NavLink } from './nav-link';
import { PaymentAlerts } from './payment-alerts';
import { TopBar } from './top-bar';

/**
 * Navigation follows the source structure. Each entry declares the permission
 * that reveals it and, where the provider has switched the module off, it
 * disappears entirely — so the sidebar only ever offers what this user can do.
 */
const NAV: {
  href: string;
  key:
    | 'dashboard'
    | 'reservations'
    | 'patients'
    | 'doctors'
    | 'packages'
    | 'inventory'
    | 'reports'
    | 'auditTrail'
    | 'staffAccounts'
    | 'myAppointments';
  /** Absent for screens that are not a module a provider can switch off. */
  moduleKey?: string;
  permission: string;
  icon: IconName;
}[] = [
  { href: '/', key: 'dashboard', moduleKey: 'dashboard', permission: 'dashboard:view', icon: 'grid' },
  // A clinician's own list. Only shown to users who can record against a
  // visit, which is what distinguishes a doctor from the front desk.
  { href: '/my-clinic', key: 'myAppointments', moduleKey: 'reservations', permission: 'appointment:clinical', icon: 'stethoscope' },
  { href: '/reservations', key: 'reservations', moduleKey: 'reservations', permission: 'appointment:view', icon: 'calendar' },
  { href: '/patients', key: 'patients', moduleKey: 'patients', permission: 'patient:view', icon: 'users' },
  { href: '/doctors', key: 'doctors', moduleKey: 'doctors', permission: 'doctor:view', icon: 'stethoscope' },
  { href: '/packages', key: 'packages', moduleKey: 'packages', permission: 'package:view', icon: 'package' },
  { href: '/inventory', key: 'inventory', moduleKey: 'inventory', permission: 'inventory:view', icon: 'box' },
  { href: '/reports', key: 'reports', moduleKey: 'reports', permission: 'report:view', icon: 'chart' },
  { href: '/audit', key: 'auditTrail', moduleKey: 'audit', permission: 'audit:view', icon: 'shield' },
  { href: '/users', key: 'staffAccounts', permission: 'user:manage', icon: 'users' },
];

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  if (!(await readAccessToken())) redirect('/login');

  const locale = await readLocale();
  const t = dict(locale);

  const [me, reference] = await Promise.all([getMe(), getReference()]);
  const [summary, notices] = await Promise.all([
    api<DaySummary>('/appointments/summary').catch(() => null),
    api<{ items: Notice[] }>('/notifications')
      .then((r) => r.items)
      .catch(() => [] as Notice[]),
  ]);

  const allowed = new Set(me.permissions);
  const enabled = new Set(reference.modules.map((m) => m.key));
  const visible = NAV.filter((item) => {
    // A personal clinic list only exists for a user who is actually a doctor.
    if (item.key === 'myAppointments' && !me.doctorId) return false;
    return allowed.has(item.permission) && (!item.moduleKey || enabled.has(item.moduleKey));
  });

  const badges: Record<string, number | undefined> = {
    reservations: summary ? summary.waiting + summary.inClinic : undefined,
  };

  const roleLabel = allowed.has('user:manage')
    ? t.providerAdmin
    : allowed.has('appointment:clinical')
      ? t.doctors.replace(/s$/, '')
      : t.clinicalStaff;

  return (
    <div className="min-h-screen">
      {/* Only whoever takes the money can answer a blocked visit. */}
      {allowed.has('appointment:payment') && (
        <PaymentAlerts
          initial={notices.filter((notice) => notice.urgent)}
          labels={{
            title: t.paymentBlockedTitle,
            hint: t.paymentBlockedHint,
            takePayment: t.takePayment,
            later: t.dismissForNow,
          }}
          paymentLabels={{
            howWasItPaid: t.howWasItPaid,
            cash: t.payInCash,
            card: t.payByCard,
            cardGoesToBank: t.cardGoesToBank,
            cancel: t.cancel2,
          }}
        />
      )}

      <TopBar
        reference={reference}
        me={me}
        t={t}
        canBook={allowed.has('appointment:create')}
        canRegister={allowed.has('patient:create')}
        roleLabel={roleLabel}
        notices={notices}
        locale={locale}
      />

      <div className="flex">
        <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-56 shrink-0 flex-col border-e border-line bg-surface px-3 py-4 md:flex">
          <p className="px-3 pb-2 text-[11px] font-bold tracking-widest text-faint uppercase">
            {t.clinicalModules}
          </p>

          <nav className="flex flex-col gap-1">
            {visible.map((item) => (
              <NavLink
                key={item.href}
                href={item.href}
                icon={item.icon}
                label={t[item.key]}
                badge={badges[item.key]}
              />
            ))}
          </nav>

          <div className="mt-auto space-y-3 pt-4">
            <form action={signOutAction}>
              <button
                type="submit"
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-muted transition hover:bg-subtle hover:text-ink"
              >
                <span className="h-[18px] w-[18px]">⏻</span>
                {t.signOut}
              </button>
            </form>

            <div className="rounded-lg bg-subtle px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold">MedLite Core</p>
                <span className="mono rounded bg-surface px-1.5 py-0.5 text-muted">v0.3</span>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-muted">{reference.provider.timezone}</p>
            </div>
          </div>
        </aside>

        {/* Narrow screens get the same destinations as a scrolling strip. */}
        <div className="min-w-0 flex-1">
          <div className="flex gap-1 overflow-x-auto border-b border-line bg-surface px-3 py-2 md:hidden">
            {visible.map((item) => (
              <NavLink key={item.href} href={item.href} icon={item.icon} label={t[item.key]} />
            ))}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
