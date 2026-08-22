import { api } from '@/lib/api';
import { getMe, getReference, getTimezone } from '@/lib/format';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { Icon } from '@/components/icons';
import { Card, Code, EmptyState, PageHeaderCard } from '@/components/ui';
import { NoAccess } from '@/components/no-access';
import { AuditFilters } from './filters';

export const dynamic = 'force-dynamic';

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  actor: { id: string; email: string; fullName: string } | null;
}

interface AuditPage {
  items: AuditRow[];
  total: number;
  entityTypes: { entityType: string; count: number }[];
}

/* Colour by what the action does, so a scan of the log reads at a glance. */
const ACTION_TONE = (action: string): string => {
  if (action.includes('login') || action.includes('password')) return 'bg-[color:var(--color-violet-soft)] text-[color:var(--color-violet)]';
  if (action.includes('created')) return 'bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand)]';
  if (action.includes('cancel')) return 'bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger)]';
  return 'bg-[color:var(--color-info-soft)] text-[color:var(--color-info)]';
};

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const locale = await readLocale();
  const t = dict(locale);
  const timeZone = await getTimezone();

  const query = new URLSearchParams({ pageSize: '60' });
  if (params.entityType) query.set('entityType', params.entityType);
  if (params.q) query.set('q', params.q);

  const me = await getMe();
  if (!me.permissions.includes('audit:view')) {
    return <NoAccess title={t.auditTrail} message={t.notPermitted} />;
  }

  const [reference, log] = await Promise.all([
    getReference(),
    api<AuditPage>(`/audit-logs?${query}`),
  ]);

  return (
    <main className="space-y-4 p-4 lg:p-6">
      <PageHeaderCard
        title={t.auditTrail}
        subtitle={t.auditSubtitle}
        chip={
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[color:var(--color-brand-soft)] px-2 py-1 text-[11px] font-bold text-[color:var(--color-brand)]">
            <Icon name="shield" className="h-3.5 w-3.5" />
            {t.tenantIsolated}: {reference.provider.name}
          </span>
        }
      />

      <Card className="p-3">
        <AuditFilters
          entityType={params.entityType ?? ''}
          entityTypes={log.entityTypes}
          q={params.q ?? ''}
          label={t.allEntities}
          searchPlaceholder={t.searchAudit}
        />
      </Card>

      <Card className="overflow-hidden">
        {log.items.length === 0 ? (
          <EmptyState message={t.noResults} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-line bg-subtle text-[11px] font-bold tracking-wide text-faint uppercase">
                  <th className="px-4 py-2.5 text-start">{t.timestamp}</th>
                  <th className="px-4 py-2.5 text-start">{t.staffMember}</th>
                  <th className="px-4 py-2.5 text-start">{t.action}</th>
                  <th className="px-4 py-2.5 text-start">{t.entity}</th>
                </tr>
              </thead>
              <tbody>
                {log.items.map((row) => (
                  <tr key={row.id} className="border-b border-line last:border-0 hover:bg-subtle">
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <p className="mono font-semibold text-body">
                        {new Date(row.createdAt).toLocaleString('en-GB', {
                          timeZone,
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                          hour12: true,
                        })}
                      </p>
                      {row.ipAddress && <p className="mono text-faint">{row.ipAddress}</p>}
                    </td>

                    <td className="px-4 py-3 align-top">
                      <p className="font-semibold whitespace-nowrap">{row.actor?.fullName ?? '—'}</p>
                      <p className="text-xs whitespace-nowrap text-muted">{row.actor?.email ?? 'system'}</p>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <span
                        className={`mono inline-block rounded px-2 py-1 font-bold uppercase ${ACTION_TONE(row.action)}`}
                      >
                        {row.action.replace(/[.]/g, '_')}
                      </span>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <p className="text-xs font-semibold uppercase">{row.entityType}</p>
                      {row.entityId && <Code>{row.entityId.slice(0, 8)}</Code>}
                      {Object.keys(row.metadata ?? {}).length > 0 && (
                        <p className="mono mt-1 max-w-md truncate text-faint">
                          {JSON.stringify(row.metadata)}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="text-xs text-muted">
        {log.total} {t.recordedActions} · {reference.provider.timezone}
      </p>
    </main>
  );
}
