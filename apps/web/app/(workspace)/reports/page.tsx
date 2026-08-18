import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { ModulePlaceholder } from '../module-placeholder';

export default async function ReportsPage() {
  const t = dict(await readLocale());
  return (
    <ModulePlaceholder
      title={t.reports}
      summary="Money, number of appointments, branch performance, and monthly outcome. The appointment data needed to compute these is already being recorded."
    />
  );
}
