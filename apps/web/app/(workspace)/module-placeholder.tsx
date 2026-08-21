import { Card, PageHeaderCard } from '@/components/ui';
import { Icon, type IconName } from '@/components/icons';

/**
 * An honest placeholder. The brief forbids fake buttons and dead navigation,
 * so these state plainly what is not built rather than showing inert controls.
 */
export function ModulePlaceholder({
  title,
  summary,
  icon,
}: {
  title: string;
  summary: string;
  icon: IconName;
}) {
  return (
    <main className="space-y-4 p-4 lg:p-6">
      <PageHeaderCard title={title} />
      <Card className="px-6 py-16 text-center">
        <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-canvas text-faint">
          <Icon name={icon} className="h-6 w-6" />
        </span>
        <p className="text-[11px] font-bold tracking-widest text-faint uppercase">Not built yet</p>
        <h2 className="mt-1.5 text-lg font-bold">{title}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">{summary}</p>
      </Card>
    </main>
  );
}
