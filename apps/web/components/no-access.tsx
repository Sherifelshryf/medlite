import { Card, PageHeaderCard } from './ui';
import { Icon } from './icons';

/**
 * Shown when someone reaches a page their role does not cover — by typing the
 * URL, or from a stale link. The nav already hides these, but a hidden link is
 * not an access control, and a blunt error would read like a fault.
 */
export function NoAccess({ title, message }: { title: string; message: string }) {
  return (
    <main className="space-y-4 p-4 lg:p-6">
      <PageHeaderCard title={title} />
      <Card className="px-6 py-16 text-center">
        <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-canvas text-faint">
          <Icon name="shield" className="h-6 w-6" />
        </span>
        <h2 className="text-lg font-bold">{message}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          Your role does not include this section. Ask an administrator if you need it.
        </p>
      </Card>
    </main>
  );
}
