import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { ModulePlaceholder } from '../module-placeholder';

export default async function DoctorsPage() {
  const t = dict(await readLocale());
  return (
    <ModulePlaceholder
      title={t.doctors}
      summary="Doctor profiles, employment type, working days and hours. Schedules already exist and are enforced when booking; the screens to edit them are next."
    />
  );
}
