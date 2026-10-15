import { api } from '@/lib/api';
import { formatDateTime, getMe, getTimezone } from '@/lib/format';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { Avatar, Card, EmptyState, PageHeaderCard } from '@/components/ui';
import { NoAccess } from '@/components/no-access';
import { SetPasswordButton } from './set-password';

export const dynamic = 'force-dynamic';

interface StaffAccount {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  lastLoginAt: string | null;
  roles: { key: string; name: string; nameAr: string }[];
}

/**
 * The provider's sign-ins. Administrators set every password from here,
 * their own included; nobody else can change one.
 */
export default async function UsersPage() {
  const locale = await readLocale();
  const t = dict(locale);

  const me = await getMe();
  if (!me.permissions.includes('user:manage')) {
    return <NoAccess title={t.staffAccounts} message={t.notPermitted} />;
  }

  const [accounts, timeZone] = await Promise.all([api<StaffAccount[]>('/users'), getTimezone()]);

  const labels = {
    setPassword: t.setPassword,
    newPassword: t.newPassword,
    confirmPassword: t.confirmPassword,
    passwordRule: t.passwordRule,
    passwordSaved: t.passwordSaved,
    save: t.save,
    cancel: t.cancel2,
  };

  return (
    <main className="space-y-4 p-4 lg:p-6">
      <PageHeaderCard title={t.staffAccounts} subtitle={t.staffAccountsSubtitle} />

      <Card className="overflow-hidden">
        {accounts.length === 0 ? (
          <EmptyState message={t.noResults} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line bg-subtle text-[11px] font-bold tracking-wide text-faint uppercase">
                  <th className="px-4 py-2.5 text-start">{t.staffMember}</th>
                  <th className="px-4 py-2.5 text-start">{t.role}</th>
                  <th className="px-4 py-2.5 text-start">{t.lastSignIn}</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {accounts.map((account) => (
                  <tr key={account.id} className="border-b border-line last:border-0 hover:bg-subtle">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={account.fullName} size="sm" />
                        <div className="min-w-0">
                          <p className="font-semibold whitespace-nowrap">
                            {account.fullName}
                            {account.id === me.userId && (
                              <span className="ms-2 rounded bg-[color:var(--color-brand-soft)] px-1.5 py-0.5 text-[11px] font-bold text-[color:var(--color-brand)]">
                                {t.you}
                              </span>
                            )}
                            {!account.isActive && (
                              <span className="ms-2 rounded bg-subtle px-1.5 py-0.5 text-[11px] font-bold text-muted">
                                {t.accountDisabled}
                              </span>
                            )}
                          </p>
                          <p className="text-xs whitespace-nowrap text-muted">{account.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {account.roles.map((role) => (locale === 'ar' ? role.nameAr : role.name)).join(', ') || '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted">
                      {account.lastLoginAt ? formatDateTime(account.lastLoginAt, timeZone, locale) : t.neverSignedIn}
                    </td>
                    <td className="px-4 py-3">
                      <SetPasswordButton userId={account.id} name={account.fullName} labels={labels} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </main>
  );
}
