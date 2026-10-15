'use client';

import { useActionState, useEffect, useState } from 'react';
import { Icon } from '@/components/icons';
import { setPasswordAction } from './actions';

const field =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]';

export interface SetPasswordLabels {
  setPassword: string;
  newPassword: string;
  confirmPassword: string;
  passwordRule: string;
  passwordSaved: string;
  save: string;
  cancel: string;
}

export function SetPasswordButton({
  userId,
  name,
  labels,
}: {
  userId: string;
  name: string;
  labels: SetPasswordLabels;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(setPasswordAction, null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (state?.ok) {
      setOpen(false);
      setSaved(true);
    }
  }, [state]);

  return (
    <div className="flex items-center justify-end gap-2">
      {saved && !open && (
        <span className="text-xs font-semibold text-[color:var(--color-brand)]">{labels.passwordSaved}</span>
      )}
      <button
        type="button"
        onClick={() => {
          setSaved(false);
          setOpen(true);
        }}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition hover:bg-subtle"
      >
        <Icon name="shield" className="h-3.5 w-3.5" />
        {labels.setPassword}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" onClick={() => setOpen(false)}>
          <div
            className="w-full max-w-md rounded-xl bg-surface text-start shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <div className="min-w-0">
                <h2 className="font-semibold">{labels.setPassword}</h2>
                <p className="truncate text-xs text-muted">{name}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="text-muted hover:text-ink" aria-label="Close">
                ✕
              </button>
            </header>

            <form action={action} className="space-y-4 p-5">
              <input type="hidden" name="userId" value={userId} />

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">{labels.newPassword}</span>
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  className={field}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">{labels.confirmPassword}</span>
                <input
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  className={field}
                />
              </label>
              <p className="text-xs text-muted">{labels.passwordRule}</p>

              {state?.error && (
                <p role="alert" className="rounded-lg bg-[color:var(--color-danger-soft)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
                  {state.error}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-line pt-4">
                <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-4 py-2 text-sm font-semibold text-muted">
                  {labels.cancel}
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="rounded-lg bg-[color:var(--color-brand)] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {pending ? '…' : labels.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
