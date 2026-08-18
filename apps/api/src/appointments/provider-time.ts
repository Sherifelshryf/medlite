/**
 * Doctor schedules are stored as a weekday plus minutes from midnight in the
 * provider's own timezone. An appointment is an absolute instant. These helpers
 * translate between the two without pulling in a date library, so a clinic in
 * Cairo and one in Dubai each get their own idea of "Tuesday 09:00".
 */

export interface LocalMoment {
  /** 0 = Sunday .. 6 = Saturday, in the provider's timezone. */
  dayOfWeek: number;
  /** Minutes from local midnight. */
  minutes: number;
}

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function toProviderLocal(instant: Date, timeZone: string): LocalMoment {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);

  const lookup = (type: string): string =>
    parts.find((part) => part.type === type)?.value ?? '0';

  return {
    dayOfWeek: WEEKDAY_INDEX[lookup('weekday')] ?? 0,
    minutes: Number(lookup('hour')) * 60 + Number(lookup('minute')),
  };
}

/** Local calendar date as YYYY-MM-DD, used to group a provider's day. */
export function toProviderDateKey(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

/**
 * Start and end instants of a provider-local calendar day.
 *
 * Derived by probing rather than by assuming a fixed offset, so it stays
 * correct across daylight-saving changes and timezones far from UTC.
 */
export function providerDayRange(dateKey: string, timeZone: string): { start: Date; end: Date } {
  const [year, month, day] = dateKey.split('-').map(Number);

  // Start from midday UTC and walk to the instant whose provider-local
  // clock reads 00:00 on the requested date.
  let cursor = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const local = toProviderLocal(cursor, timeZone);
    const candidate = new Date(cursor.getTime() - local.minutes * 60_000);
    if (toProviderDateKey(candidate, timeZone) === dateKey) {
      return { start: candidate, end: new Date(candidate.getTime() + 24 * 60 * 60_000) };
    }
    // Local date drifted past the target; step back a day and retry.
    cursor = new Date(cursor.getTime() - 12 * 60 * 60_000);
  }

  const fallback = new Date(Date.UTC(year, month - 1, day));
  return { start: fallback, end: new Date(fallback.getTime() + 24 * 60 * 60_000) };
}

export const minutesToLabel = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
