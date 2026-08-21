import Link from 'next/link';
import { Icon } from '@/components/icons';
import { Avatar } from '@/components/ui';
import type { Dict } from '@/lib/i18n';
import type { AuthUser, Reference } from '@/lib/types';
import { toggleLocaleAction } from '../actions';

export function TopBar({
  reference,
  me,
  t,
  canBook,
  canRegister,
  roleLabel,
  alertCount,
}: {
  reference: Reference;
  me: AuthUser;
  t: Dict;
  canBook: boolean;
  canRegister: boolean;
  roleLabel: string;
  alertCount: number;
}) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface px-4">
      <Link prefetch={false} href="/" className="flex w-56 shrink-0 items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[color:var(--color-brand-light)] to-[color:var(--color-brand-dark)] text-white">
          <Icon name="pulse" className="h-5 w-5" />
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm font-bold tracking-tight">MEDLITE</span>
            <span className="rounded bg-[color:var(--color-brand-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[color:var(--color-brand)]">
              PRO
            </span>
          </span>
          <span className="block truncate text-[11px] text-muted">{t.providerWorkspace}</span>
        </span>
      </Link>

      {/* The provider is fixed by the session; this shows which one and where. */}
      <div className="hidden min-w-0 items-center gap-2 rounded-lg border border-line bg-subtle px-3 py-2 lg:flex">
        <span className="text-muted">
          <Icon name="building" className="h-4 w-4" />
        </span>
        <span className="truncate text-sm font-semibold">{reference.provider.name}</span>
        <span className="mono shrink-0 rounded bg-canvas px-1.5 py-0.5 text-muted">
          {reference.provider.currency}
        </span>
      </div>

      <div className="ms-auto flex items-center gap-2">
        {canBook && (
          <Link prefetch={false}
            href="/reservations/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--color-brand)] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[color:var(--color-brand-dark)]"
          >
            <Icon name="plus" className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.newAppointment}</span>
          </Link>
        )}

        {canRegister && (
          <Link prefetch={false}
            href="/patients/new"
            className="hidden items-center gap-1.5 rounded-lg border border-line px-3.5 py-2 text-sm font-semibold transition hover:bg-subtle md:inline-flex"
          >
            <Icon name="users" className="h-3.5 w-3.5" />
            {t.addPatient}
          </Link>
        )}

        <form action={toggleLocaleAction}>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm font-semibold transition hover:bg-subtle"
          >
            <Icon name="globe" className="h-3.5 w-3.5" />
            {t.language}
          </button>
        </form>

        <span className="hidden items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-bold tracking-wide text-muted uppercase xl:inline-flex">
          <Icon name="shield" className="h-3.5 w-3.5" />
          {roleLabel}
        </span>

        <Link prefetch={false}
          href="/reservations?status=WAITING"
          aria-label={`${alertCount} ${t.alerts}`}
          className="relative grid h-9 w-9 place-items-center rounded-lg border border-line text-muted transition hover:bg-subtle"
        >
          <Icon name="bell" className="h-4 w-4" />
          {alertCount > 0 && (
            <span className="absolute -top-1 -end-1 grid h-4 min-w-4 place-items-center rounded-full bg-[color:var(--color-danger)] px-1 text-[10px] font-bold text-white">
              {alertCount}
            </span>
          )}
        </Link>

        <div className="flex items-center gap-2 ps-1">
          <Avatar name={me.email} />
          <div className="hidden min-w-0 leading-tight xl:block">
            <p className="truncate text-sm font-semibold">{me.email.split('@')[0]}</p>
            <p className="truncate text-[11px] text-muted">
              {me.permissions.length} {t.permissions}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
