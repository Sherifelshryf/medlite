import { redirect } from 'next/navigation';
import { readAccessToken } from '@/lib/session';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { toggleLocaleAction } from '../actions';
import { LoginForm } from './login-form';

export default async function LoginPage() {
  if (await readAccessToken()) redirect('/');

  const locale = await readLocale();
  const t = dict(locale);

  return (
    <main className="grid min-h-screen place-items-center px-6 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand text-xl font-bold text-white">
            ن
          </span>
          <div>
            <p className="text-lg font-semibold tracking-tight">Nabta</p>
            <p className="text-sm text-muted">{t.providerWorkspace}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <h1 className="text-xl font-semibold tracking-tight">{t.signIn}</h1>
          <p className="mt-1 mb-6 text-sm text-muted">
            Your provider and role are determined after you sign in.
          </p>
          <LoginForm labels={{ email: t.email, password: t.password, signIn: t.signIn }} />
        </div>

        <form action={toggleLocaleAction} className="mt-6 text-center">
          <button type="submit" className="text-sm font-medium text-brand hover:underline">
            {t.language}
          </button>
        </form>
      </div>
    </main>
  );
}
