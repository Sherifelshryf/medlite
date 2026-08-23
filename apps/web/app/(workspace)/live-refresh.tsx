'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';

export interface LiveLabels {
  live: string;
  paused: string;
  justNow: string;
  /** Rendered with the number of seconds, e.g. "{n}s ago". */
  secondsAgo: string;
}

/**
 * Keeps a server-rendered queue current without a reload. The reception desk
 * and the doctor's screen are looking at the same appointments, so a check-in
 * on one has to appear on the other without anyone pressing anything.
 *
 * router.refresh() re-runs the server components and patches the result in,
 * so client state — an open dialog, a half-typed note — survives the update.
 */
export function LiveRefresh({
  intervalMs = 15_000,
  labels,
}: {
  intervalMs?: number;
  labels: LiveLabels;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [updatedAt, setUpdatedAt] = useState(() => Date.now());
  const [age, setAge] = useState(0);
  const [active, setActive] = useState(true);
  const updating = useRef(false);

  // A hidden tab is nobody watching, and this runs on a small server.
  useEffect(() => {
    const onVisibility = () => setActive(document.visibilityState === 'visible');
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!active) return;

    const timer = setInterval(() => {
      // Dialogs in this app are full-screen overlays. Refreshing under one is
      // no use to someone mid-way through completing a visit or taking
      // payment, so wait until they are done.
      if (document.querySelector('div.fixed.inset-0')) return;
      if (updating.current) return;

      updating.current = true;
      start(() => {
        router.refresh();
        setUpdatedAt(Date.now());
        updating.current = false;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [active, intervalMs, router]);

  // Drives the "how long ago" text without re-rendering the page itself.
  useEffect(() => {
    const tick = setInterval(() => setAge(Math.round((Date.now() - updatedAt) / 1000)), 1000);
    return () => clearInterval(tick);
  }, [updatedAt]);

  const when = age < 5 ? labels.justNow : labels.secondsAgo.replace('{n}', String(age));

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap',
        active
          ? 'border-[color:var(--color-brand-ring)] bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand)]'
          : 'border-line text-muted',
      )}
      title={when}
    >
      <span className="relative grid h-2 w-2 place-items-center">
        <span
          className={clsx(
            'absolute inline-flex h-2 w-2 rounded-full',
            active ? 'bg-[color:var(--color-brand)]' : 'bg-slate-400',
            active && pending && 'animate-ping',
          )}
        />
        {active && !pending && (
          <span className="absolute inline-flex h-2 w-2 animate-pulse rounded-full bg-[color:var(--color-brand)]" />
        )}
      </span>
      {active ? labels.live : labels.paused}
      <span className="font-medium opacity-70 tabular-nums">· {when}</span>
    </span>
  );
}
