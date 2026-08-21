import { getMe } from '@/lib/format';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { NoAccess } from '@/components/no-access';
import { ModulePlaceholder } from '../module-placeholder';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const t = dict(await readLocale());
  const me = await getMe();
  if (!me.permissions.includes('report:view')) {
    return <NoAccess title={t.reports} message={t.notPermitted} />;
  }
  return <ModulePlaceholder title={t.reports} icon="chart" summary="Money, number of appointments, branch performance, and monthly outcome. The appointment data needed to compute these is already recorded." />;
}
