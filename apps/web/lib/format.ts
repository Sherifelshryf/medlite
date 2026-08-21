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

export function formatTime(iso: string, timeZone: string, locale: Locale): string {
  return new Date(iso).toLocaleTimeString(tag(locale), {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
}

export function formatDateTime(iso: string, timeZone: string, locale: Locale): string {
  return new Date(iso).toLocaleString(tag(locale), {
    timeZone,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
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
