import { redirect } from 'next/navigation';
import { readAccessToken } from '@/lib/session';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { Icon } from '@/components/icons';
import { toggleLocaleAction } from '../actions';
import { LoginForm } from './login-form';

export default async function LoginPage() {
  if (await readAccessToken()) redirect('/');

  const locale = await readLocale();
  const t = dict(locale);

  return (
    <main className="grid min-h-screen place-items-center px-6 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-7 flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[color:var(--color-brand-light)] to-[color:var(--color-brand-dark)] text-white">
            <Icon name="pulse" className="h-6 w-6" />
          </span>
          <div>
            <p className="flex items-center gap-1.5 text-lg font-bold tracking-tight">
              NABTA
              <span className="rounded bg-[color:var(--color-brand-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[color:var(--color-brand)]">
                PRO
              </span>
            </p>
            <p className="text-sm text-muted">{t.providerWorkspace}</p>
          </div>
        </div>

        <div className="card p-6 shadow-sm">
          <h1 className="text-lg font-bold tracking-tight">{t.signIn}</h1>
          <p className="mt-1 mb-6 text-sm text-muted">
            Your provider and role are determined after you sign in.
          </p>
          <LoginForm labels={{ email: t.email, password: t.password, signIn: t.signIn }} />
        </div>

        <form action={toggleLocaleAction} className="mt-5 text-center">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[color:var(--color-brand)] hover:underline"
          >
            <Icon name="globe" className="h-3.5 w-3.5" />
            {t.language}
          </button>
        </form>
      </div>
    </main>
  );
}
