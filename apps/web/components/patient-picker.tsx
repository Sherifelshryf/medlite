'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@/components/icons';
import { searchPatientsAction } from '@/app/actions';
import type { PatientSummary } from '@/lib/types';

/** Long enough that a keystroke does not cost a request, short enough to feel live. */
const DEBOUNCE_MS = 250;

export interface PatientPickerLabels {
  search: string;
  clear: string;
}

/**
 * Type-ahead over the patient list. Every screen that needs a patient uses
 * this one, so searching for someone works the same whether a visit is being
 * booked or a package sold — a list of everyone is only workable while the
 * provider is small.
 */
export function PatientPicker({
  name,
  selected,
  onSelect,
  labels,
  autoFocus = false,
  children,
}: {
  /** Field the chosen patient's id is submitted under. */
  name: string;
  selected: PatientSummary | null;
  onSelect: (patient: PatientSummary | null) => void;
  labels: PatientPickerLabels;
  autoFocus?: boolean;
  /** Anything to offer below the search box, such as registering someone new. */
  children?: React.ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<PatientSummary[]>([]);

  useEffect(() => {
    const timer = setTimeout(async () => setMatches(await searchPatientsAction(query)), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  if (selected) {
    return (
      <>
        <input type="hidden" name={name} value={selected.id} />
        <div className="flex items-center justify-between rounded-lg bg-[color:var(--color-brand-soft)] px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-medium">{selected.fullName}</p>
            <p className="truncate text-sm text-muted">
              {selected.code} · {selected.mobile}
            </p>
          </div>
          <button
            type="button"
            aria-label={labels.clear}
            onClick={() => onSelect(null)}
            className="shrink-0 text-sm font-medium text-[color:var(--color-brand-dark)] hover:underline"
          >
            ✕
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      {/* Nothing is submitted until someone is chosen, so a half-typed name
          cannot be mistaken for a selection. */}
      <input type="hidden" name={name} value="" />
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 start-3 grid place-items-center text-muted">
          <Icon name="search" className="h-4 w-4" />
        </span>
        <input
          value={query}
          autoFocus={autoFocus}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={labels.search}
          className="w-full rounded-lg border border-line bg-surface ps-9 pe-3 py-2 text-sm outline-none focus:border-[color:var(--color-brand)] focus:ring-2 focus:ring-[color:var(--color-brand-ring)]"
        />
      </div>

      {matches.length > 0 && (
        <ul className="mt-2 divide-y divide-line overflow-hidden rounded-lg border border-line">
          {matches.map((match) => (
            <li key={match.id}>
              <button
                type="button"
                onClick={() => {
                  onSelect(match);
                  setMatches([]);
                  setQuery('');
                }}
                className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-start text-sm hover:bg-canvas"
              >
                <span className="min-w-0 truncate font-medium">{match.fullName}</span>
                <span className="shrink-0 text-muted">{match.mobile}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {children}
    </>
  );
}
