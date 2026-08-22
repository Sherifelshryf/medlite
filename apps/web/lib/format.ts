import 'server-only';
import { cache } from 'react';
import { api } from './api';
import type { Locale } from './i18n';
import type { AuthUser, Reference } from './types';

/**
 * Provider configuration, fetched once per request render.
 *
 * Appointment times are absolute instants. Formatting them in the server's
 * timezone would show a Cairo clinic its 09:00 appointment as 06:00, so every
 * time shown to staff is rendered in the provider's own zone.
 */
export const getReference = cache(() => api<Reference>('/reference'));

/**
 * The signed-in user, fetched once per render. The layout and the page both
 * need it, and without this every screen costs two identical calls.
 */
export const getMe = cache(() => api<AuthUser>('/auth/me'));

export const getTimezone = cache(async (): Promise<string> => {
  try {
    return (await getReference()).provider.timezone;
  } catch {
    return 'UTC';
  }
});

const tag = (locale: Locale) => (locale === 'ar' ? 'ar-EG' : 'en-GB');

/**
 * Clinics here read the clock in 12-hour form, so every time the product shows
 * is formatted through these rather than each screen choosing for itself.
 */
const CLOCK: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hour12: true };

export function formatTime(iso: string, timeZone: string, locale: Locale): string {
  return new Date(iso).toLocaleTimeString(tag(locale), { timeZone, ...CLOCK });
}

/** Minutes from midnight, as a 12-hour clock reading. */
export function formatMinutes(minutes: number, locale: Locale): string {
  const base = new Date(Date.UTC(2000, 0, 1, Math.floor(minutes / 60) % 24, minutes % 60));
  return base.toLocaleTimeString(tag(locale), { timeZone: 'UTC', ...CLOCK });
}

export function formatDateTime(iso: string, timeZone: string, locale: Locale): string {
  return new Date(iso).toLocaleString(tag(locale), {
    timeZone,
    day: '2-digit',
    month: 'short',
    ...CLOCK,
  });
}

/** The provider's current calendar date, which is what "today" must mean. */
export function providerToday(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Age as staff say it: years, months and days. A bare number of years is not
 * enough for an infant, where the difference between two months and ten
 * matters clinically.
 */
export function formatAge(
  dateOfBirth: string | null,
  fallbackYears: number | null,
  words: { years: string; months: string; days: string; old: string },
): string {
  if (!dateOfBirth) return fallbackYears === null ? '—' : `${fallbackYears} ${words.years}`;

  const born = new Date(dateOfBirth);
  const now = new Date();
  if (Number.isNaN(born.getTime()) || born > now) return '—';

  let years = now.getUTCFullYear() - born.getUTCFullYear();
  let months = now.getUTCMonth() - born.getUTCMonth();
  let days = now.getUTCDate() - born.getUTCDate();

  if (days < 0) {
    // Borrow from the previous month, whose length varies.
    const previous = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)).getUTCDate();
    days += previous;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  return `${years} ${words.years} ${months} ${words.months} ${days} ${words.days} ${words.old}`.trim();
}
