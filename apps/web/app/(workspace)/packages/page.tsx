import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { ModulePlaceholder } from '../module-placeholder';

export default async function Page() {
  const t = dict(await readLocale());
  return <ModulePlaceholder title={t.packages} icon="package" summary="Package creation, service allowances, assignment to patients, and usage tracking. The tables and seed data exist; the API and screens are not written yet." />;
}
