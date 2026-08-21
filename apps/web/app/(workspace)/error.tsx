'use client';

import { useEffect } from 'react';

/**
 * Anything that escapes a page lands here. Staff need to know whether to wait,
 * retry, or fetch someone — not read a stack trace.
 */
export default function WorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const throttled = error.message?.includes('Too Many Requests') || error.message?.includes('429');

  return (
    <main className="grid min-h-[60vh] place-items-center p-6">
      <div className="card max-w-md p-6 text-center">
        <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-[color:var(--color-warn-soft)] text-2xl">
          !
        </span>

        <h1 className="text-lg font-bold">
          {throttled ? 'Slow down for a moment' : 'Something went wrong'}
        </h1>

        <p className="mt-2 text-sm text-muted">
          {throttled
            ? 'Too many requests were made in a short time. Wait a few seconds and try again.'
            : 'This screen could not load. Trying again usually works; if it keeps happening, tell whoever maintains the system.'}
        </p>

        <div className="mt-5 flex justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-[color:var(--color-brand)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[color:var(--color-brand-dark)]"
          >
            Try again
          </button>
          <a
            href="/app/"
            className="rounded-lg border border-line px-5 py-2.5 text-sm font-semibold transition hover:bg-subtle"
          >
            Dashboard
          </a>
        </div>

        {error.digest && (
          <p className="mono mt-4 text-faint">Reference: {error.digest}</p>
        )}
      </div>
    </main>
  );
}
