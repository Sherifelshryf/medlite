import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { ModulePlaceholder } from '../module-placeholder';

export default async function PackagesPage() {
  const t = dict(await readLocale());
  return (
    <ModulePlaceholder
      title={t.packages}
      summary="Package creation, service allowances, assignment to patients, and usage tracking. The database tables exist; the API and screens are not written yet."
    />
  );
}
