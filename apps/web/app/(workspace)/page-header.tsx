import type { ReactNode } from 'react';

export function PageHeader({
  title,
  context,
  action,
}: {
  title: string;
  context?: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line bg-surface px-6 py-5">
      <div>
        {context && <p className="text-xs font-medium tracking-wide text-muted uppercase">{context}</p>}
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h1>
      </div>
      {action}
    </header>
  );
}
