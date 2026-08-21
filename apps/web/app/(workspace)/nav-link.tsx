'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import { Icon, type IconName } from '@/components/icons';

export function NavLink({
  href,
  icon,
  label,
  badge,
}: {
  href: string;
  icon: IconName;
  label: string;
  badge?: number;
}) {
  const pathname = usePathname();
  const active = href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    // Prefetch is off across the workspace: these routes are all
    // server-rendered per request, so prefetching one costs a full render
    // and several API calls for a page the user may never open.
    <Link
      prefetch={false}
      href={href}
      aria-current={active ? 'page' : undefined}
      className={clsx(
        'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition',
        active
          ? 'bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand)] ring-1 ring-[color:var(--color-brand-ring)]'
          : 'text-body hover:bg-subtle',
      )}
    >
      <Icon name={icon} className="h-[18px] w-[18px] shrink-0" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {badge !== undefined && badge > 0 && (
        <span
          className={clsx(
            'grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-[11px] font-bold',
            active
              ? 'bg-[color:var(--color-brand)] text-white'
              : 'bg-[color:var(--color-warn-soft)] text-[color:var(--color-warn)]',
          )}
        >
          {badge}
        </span>
      )}
    </Link>
  );
}
