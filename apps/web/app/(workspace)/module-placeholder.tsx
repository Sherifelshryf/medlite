import { PageHeader } from './page-header';

/**
 * An honest placeholder. The brief forbids fake buttons and dead navigation,
 * so these pages state plainly that the module is not built yet rather than
 * showing controls that do nothing.
 */
export function ModulePlaceholder({ title, summary }: { title: string; summary: string }) {
  return (
    <>
      <PageHeader title={title} context={title} />
      <main className="p-6">
        <section className="rounded-2xl border border-dashed border-line bg-surface px-6 py-16 text-center">
          <p className="text-sm font-medium tracking-wide text-muted uppercase">Not built yet</p>
          <h2 className="mt-2 text-lg font-semibold">{title}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">{summary}</p>
        </section>
      </main>
    </>
  );
}
