import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { ModulePlaceholder } from '../module-placeholder';

export default async function Page() {
  const t = dict(await readLocale());
  return <ModulePlaceholder title={t.inventory} icon="box" summary="Provider-defined items and categories, add, remove, archive, and a usage ledger. The tables and seed data exist; the API and screens are not written yet." />;
}
