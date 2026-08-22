import type { DailyCash } from '@/lib/types';
import { Card, CardHeader } from '@/components/ui';

export interface CashLabels {
  dailyCash: string;
  fromAppointments: string;
  ofWhichVaccines: string;
  fromPackages: string;
  sessionsRedeemed: string;
  outstanding: string;
  discountsGiven: string;
  expectedInRegister: string;
  reconcileHint: string;
  noRevenue: string;
  collectedTotal: string;
  byCash: string;
  byCard: string;
}

/**
 * The day's cash sheet. Its job is to be checked against the register at
 * close, so it shows where every figure came from rather than one total.
 */
export function DailyCashCard({
  cash,
  currency,
  labels,
}: {
  cash: DailyCash;
  currency: string;
  labels: CashLabels;
}) {
  const money = (value: number) => `${value.toLocaleString()} ${currency}`;
  const nothingYet = cash.collectedTotal === 0 && cash.outstanding.amount === 0;

  return (
    <Card>
      <CardHeader icon="wallet" title={labels.dailyCash} subtitle={cash.date} />

      <div className="space-y-3 p-5">
        {nothingYet ? (
          <p className="py-2 text-sm text-muted">{labels.noRevenue}</p>
        ) : (
          <dl className="space-y-2 text-sm">
            <Row
              label={labels.fromAppointments}
              note={`${cash.appointments.count}`}
              value={money(cash.appointments.collected)}
            />
            {cash.appointments.vaccineComponent > 0 && (
              <Row
                label={labels.ofWhichVaccines}
                value={money(cash.appointments.vaccineComponent)}
                muted
              />
            )}
            <Row
              label={labels.fromPackages}
              note={`${cash.packages.count}`}
              value={money(cash.packages.collected)}
            />

            <Row label={labels.collectedTotal} value={money(cash.collectedTotal)} />
            <Row label={labels.byCard} value={money(cash.byCard)} muted />

            {/* Only cash should be in the drawer; card takings settle to the
                bank, so counting them here would show a phantom shortfall. */}
            <div className="flex items-baseline justify-between border-t border-line pt-3">
              <dt className="font-bold">{labels.expectedInRegister}</dt>
              <dd className="text-2xl font-bold tracking-tight text-[color:var(--color-brand-dark)]">
                {money(cash.expectedInRegister)}
              </dd>
            </div>
          </dl>
        )}

        <p className="text-xs text-muted">{labels.reconcileHint}</p>

        {/* Figures that explain gaps between the register and the day's work,
            rather than adding to the total. */}
        <div className="grid gap-2 border-t border-line pt-3 sm:grid-cols-3">
          <Aside
            label={labels.outstanding}
            value={money(cash.outstanding.amount)}
            note={`${cash.outstanding.count}`}
            tone={cash.outstanding.count > 0 ? 'warn' : 'plain'}
          />
          <Aside label={labels.sessionsRedeemed} value={String(cash.sessionsRedeemed)} />
          <Aside label={labels.discountsGiven} value={money(cash.discountsGiven)} />
        </div>
      </div>
    </Card>
  );
}

function Row({
  label,
  note,
  value,
  muted,
}: {
  label: string;
  note?: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${muted ? 'ps-3 text-muted' : ''}`}>
      <dt>
        <span className={muted ? 'text-xs' : 'font-medium'}>{label}</span>
        {note && <span className="ms-1.5 text-xs text-muted">×{note}</span>}
      </dt>
      <dd className={`shrink-0 tabular-nums ${muted ? 'text-xs' : 'font-semibold'}`}>{value}</dd>
    </div>
  );
}

function Aside({
  label,
  value,
  note,
  tone = 'plain',
}: {
  label: string;
  value: string;
  note?: string;
  tone?: 'plain' | 'warn';
}) {
  return (
    <div
      className={`rounded-lg border p-2.5 ${
        tone === 'warn'
          ? 'border-amber-200 bg-[color:var(--color-warn-soft)]'
          : 'border-line bg-subtle'
      }`}
    >
      <p className="text-[11px] font-bold tracking-wide text-faint uppercase">{label}</p>
      <p className="mt-0.5 text-sm font-bold tabular-nums">
        {value}
        {note && <span className="ms-1 text-xs font-medium text-muted">×{note}</span>}
      </p>
    </div>
  );
}
