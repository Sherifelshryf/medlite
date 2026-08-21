import 'server-only';
import { cookies } from 'next/headers';
import type { Locale } from './i18n';

const LOCALE = 'medlite_locale';

export async function readLocale(): Promise<Locale> {
  const value = (await cookies()).get(LOCALE)?.value;
  return value === 'ar' ? 'ar' : 'en';
}

export async function writeLocale(locale: Locale): Promise<void> {
  (await cookies()).set(LOCALE, locale, { path: '/', maxAge: 60 * 60 * 24 * 365 });
}
