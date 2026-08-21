import type { Metadata } from 'next';
import { readLocale } from '@/lib/locale';
import './globals.css';

export const metadata: Metadata = {
  title: 'MedLite | Provider workspace',
  description: 'Provider medical management system',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await readLocale();
  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <body className="bg-canvas text-ink antialiased">{children}</body>
    </html>
  );
}
