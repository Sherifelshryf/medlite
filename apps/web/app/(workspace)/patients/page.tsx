import Link from 'next/link';
import { api } from '@/lib/api';
import { formatAge, formatDateTime, getMe, getReference, getTimezone } from '@/lib/format';
import { readLocale } from '@/lib/locale';
import { dict } from '@/lib/i18n';
import { documentUrl } from '@/lib/paths';
import type { AuthUser, Paged, PatientSummary } from '@/lib/types';
import { Icon } from '@/components/icons';
import { Avatar, Card, CardHeader, Code, EmptyState, PageHeaderCard, StatusPill } from '@/components/ui';
import { PatientSearch } from './patient-search';
import { InsuranceControls, RemoveDocumentButton } from './insurance-controls';
import { MedicalDetailsControls } from './medical-details';
import { RemovePatient } from './remove-patient';
import { UploadDocument } from './upload-document';

export const dynamic = 'force-dynamic';

interface PatientDocument {
  id: string;
  kind: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

interface PatientDetail extends PatientSummary {
  notes: string | null;
  chronicConditions: string | null;
  allergies: string | null;
  bloodType: string | null;
  documents: PatientDocument[];
  appointments: {
    id: string;
    scheduledAt: string;
    status: string;
    doctor: { id: string; fullName: string; specialty: string | null };
    clinic: { id: string; name: string };
    visitType: { id: string; name: string } | null;
  }[];
  packages: {
    id: string;
    startsAt: string;
    expiresAt: string | null;
    isActive: boolean;
    package: { id: string; name: string; price: string };
    usages: { id: string; quantity: number }[];
  }[];
}

export default async function PatientsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const locale = await readLocale();
  const t = dict(locale);
  const timeZone = await getTimezone();

  const query = new URLSearchParams({ pageSize: '50' });
  if (params.q) query.set('q', params.q);

  const [me, reference, list] = await Promise.all([
    getMe(),
    getReference(),
    api<Paged<PatientSummary>>(`/patients?${query}`),
  ]);

  const canCreate = me.permissions.includes('patient:create');
  const canEdit = me.permissions.includes('patient:update');
  const canRemove = me.permissions.includes('patient:delete');

  const selectedId = params.selected ?? list.items[0]?.id;
  const selected = selectedId
    ? await api<PatientDetail>(`/patients/${selectedId}`).catch(() => null)
    : null;

  return (
    <main className="space-y-4 p-4 lg:p-6">
      <PageHeaderCard
        title={t.patients}
        subtitle={`${list.total} ${t.patients.toLowerCase()}`}
        action={
          canCreate ? (
            <Link prefetch={false}
              href="/patients/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[color:var(--color-brand-dark)]"
            >
              <Icon name="plus" className="h-4 w-4" />
              {t.registerPatient}
            </Link>
          ) : (
            /* A doctor reads the record but does not maintain it. */
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-bold text-muted">
              <Icon name="shield" className="h-3.5 w-3.5" />
              {t.readOnly}
            </span>
          )
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_1.35fr]">
        <Card className="self-start p-3">
          <PatientSearch initial={params.q ?? ''} placeholder={t.searchPatients} />

          {list.items.length === 0 ? (
            <EmptyState message={t.noResults} />
          ) : (
            <ul className="mt-3 space-y-1.5">
              {list.items.map((patient) => {
                const active = patient.id === selectedId;
                return (
                  <li key={patient.id}>
                    <Link prefetch={false}
                      href={`/patients?${params.q ? `q=${encodeURIComponent(params.q)}&` : ''}selected=${patient.id}`}
                      scroll={false}
                      className={`flex items-center gap-3 rounded-lg border p-3 transition ${
                        active
                          ? 'border-[color:var(--color-brand-ring)] bg-[color:var(--color-brand-soft)]'
                          : 'border-line hover:bg-subtle'
                      }`}
                    >
                      <Avatar name={patient.fullName} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold">{patient.fullName}</p>
                          <Code>{patient.code}</Code>
                        </div>
                        <p className="truncate text-xs text-muted">
                          {patient.ageYears ? `${patient.ageYears} ${t.age.toLowerCase()}` : '—'} ·{' '}
                          {patient.mobile}
                        </p>
                        {patient.insuranceExpiry &&
                          new Date(patient.insuranceExpiry).getTime() < Date.now() + 30 * 86_400_000 && (
                            <p className="mt-0.5 truncate text-[11px] font-bold text-[color:var(--color-warn)]">
                              ⚠ {t.expiresOn} {patient.insuranceExpiry.slice(0, 10)}
                            </p>
                          )}
                      </div>
                      {patient.insuranceProvider && (
                        <span className="hidden shrink-0 rounded-md bg-[color:var(--color-info-soft)] px-2 py-1 text-[11px] font-bold text-[color:var(--color-info)] sm:block">
                          {patient.insuranceProvider}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {selected ? (
          <div className="space-y-4">
            <Card>
              <CardHeader
                icon="users"
                title={selected.fullName}
                subtitle={`${selected.mobile}${selected.ageYears ? ` · ${selected.ageYears}` : ''}`}
                action={<Code>{selected.code}</Code>}
              />
              <div className="space-y-3 p-5">
                {selected.fullNameAr && (
                  <p dir="rtl" className="text-sm font-semibold text-body">
                    {selected.fullNameAr}
                  </p>
                )}

                <div className="grid gap-3 sm:grid-cols-3">
                  <Fact label={t.gender} value={selected.gender ?? '—'} />
                  <Fact
                    label={t.age}
                    value={formatAge(selected.dateOfBirth, selected.ageYears, {
                      years: t.ageYears,
                      months: t.ageMonths,
                      days: t.ageDays,
                      old: t.ageOld,
                    })}
                  />
                  <Fact
                    label={t.appointments}
                    value={String(selected.appointments.length)}
                    tone="brand"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Fact
                    label={t.chronicConditions}
                    value={selected.chronicConditions ?? t.noneRecorded}
                    tone={selected.chronicConditions ? 'warn' : 'plain'}
                  />
                  <Fact
                    label={t.allergies}
                    value={selected.allergies ?? t.noneRecorded}
                    tone={selected.allergies ? 'danger' : 'plain'}
                  />
                  <Fact label={t.bloodType} value={selected.bloodType ?? '—'} />
                  <Fact
                    label={t.referredBy}
                    value={selected.referredByDoctor?.fullName ?? selected.referredByText ?? '—'}
                  />
                </div>

                {canEdit && (
                  <MedicalDetailsControls
                    key={selected.id}
                    patientId={selected.id}
                    allergies={selected.allergies}
                    bloodType={selected.bloodType}
                    chronicConditions={selected.chronicConditions}
                    labels={{
                      edit: t.editMedicalDetails,
                      allergies: t.allergies,
                      bloodType: t.bloodType,
                      bloodTypeUnknown: t.bloodTypeUnknown,
                      chronicConditions: t.chronicConditions,
                      save: t.save,
                      cancel: t.cancel2,
                    }}
                  />
                )}
              </div>
            </Card>

            {canRemove && (
              <RemovePatient
                id={selected.id}
                label={t.removePatient}
                confirm={t.removePatientConfirm}
              />
            )}

            <InsurancePanel
              patient={selected}
              labels={{
                insurance: t.insurance,
                expiresOn: t.expiresOn,
                expired: t.expired,
                viewCard: t.viewCard,
                noDocuments: t.noDocuments,
                documents: t.documents,
                noInsurance: t.noInsurance,
                uploadCard: t.uploadCard,
                canUpload: canEdit,
                canEdit,
                discount: t.insuranceDiscount,
                removeFile: t.removeInsurance,
                insuranceControls: {
                  update: t.updateInsurance,
                  remove: t.removeInsurance,
                  insurance: t.insurance,
                  expiry: t.insuranceExpiry,
                  discount: t.insuranceDiscount,
                  save: t.save,
                  cancel: t.cancel2,
                  selectOne: t.selectOne,
                  replaceCard: t.replaceCard,
                  replaceCardHint: t.replaceCardHint,
                },
              }}
            />

            <Card>
              <CardHeader icon="package" title={t.activePackages} />
              {selected.packages.filter((p) => p.isActive).length === 0 ? (
                <EmptyState message={t.noPackages} />
              ) : (
                <ul className="divide-y divide-line">
                  {selected.packages
                    .filter((p) => p.isActive)
                    .map((assigned) => (
                      <li key={assigned.id} className="flex items-center justify-between gap-3 px-5 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{assigned.package.name}</p>
                          {assigned.expiresAt && (
                            <p className="text-xs text-muted">
                              {t.validUntil} {assigned.expiresAt.slice(0, 10)}
                            </p>
                          )}
                        </div>
                        <span className="mono shrink-0 rounded bg-[color:var(--color-violet-soft)] px-2 py-1 font-bold text-[color:var(--color-violet)]">
                          {assigned.usages.length} used
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader icon="clock" title={t.pastConsultations} />
              {selected.appointments.length === 0 ? (
                <EmptyState message={t.noResults} />
              ) : (
                <ul className="divide-y divide-line">
                  {selected.appointments.slice(0, 8).map((appointment) => (
                    <li key={appointment.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                      <span className="w-36 shrink-0 text-xs font-semibold tabular-nums text-body">
                        {formatDateTime(appointment.scheduledAt, timeZone, locale)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {appointment.visitType?.name ?? t.appointments}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {appointment.doctor.fullName} · {appointment.clinic.name}
                        </p>
                      </div>
                      <StatusPill status={appointment.status} locale={locale} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        ) : (
          <Card>
            <CardHeader icon="users" title={t.details} />
            <EmptyState message={t.selectPatient} />
          </Card>
        )}
      </div>
      <p className="sr-only">{reference.provider.name}</p>
    </main>
  );
}

function InsurancePanel({
  patient,
  labels,
}: {
  patient: PatientDetail;
  labels: {
    insurance: string;
    expiresOn: string;
    expired: string;
    viewCard: string;
    noDocuments: string;
    documents: string;
    noInsurance: string;
    uploadCard: string;
    canUpload: boolean;
    canEdit: boolean;
    discount: string;
    removeFile: string;
    insuranceControls: {
      update: string;
      remove: string;
      insurance: string;
      expiry: string;
      discount: string;
      save: string;
      cancel: string;
      selectOne: string;
      replaceCard: string;
      replaceCardHint: string;
    };
  };
}) {
  const cards = patient.documents.filter((doc) => doc.kind === 'INSURANCE_CARD');
  const others = patient.documents.filter((doc) => doc.kind !== 'INSURANCE_CARD');
  const expiry = patient.insuranceExpiry ? new Date(patient.insuranceExpiry) : null;
  const hasExpired = expiry !== null && expiry.getTime() < Date.now();

  return (
    <Card>
      <CardHeader
        icon="shield"
        title={labels.insurance}
        subtitle={patient.insuranceProvider ?? labels.noInsurance}
        action={
          expiry && (
            <span
              className={`rounded-md px-2 py-1 text-xs font-bold ${
                hasExpired
                  ? 'bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger)]'
                  : 'bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand)]'
              }`}
            >
              {hasExpired ? labels.expired : labels.expiresOn} {patient.insuranceExpiry?.slice(0, 10)}
            </span>
          )
        }
      />

      <div className="space-y-4 p-5">
        {patient.insuranceProvider && patient.insuranceDiscount && (
          <p className="text-sm">
            <span className="text-muted">{labels.discount}: </span>
            <span className="font-bold">{Number(patient.insuranceDiscount)}%</span>
          </p>
        )}

        {labels.canEdit && (
          <InsuranceControls
            patientId={patient.id}
            provider={patient.insuranceProvider}
            expiry={patient.insuranceExpiry}
            discount={patient.insuranceDiscount}
            labels={labels.insuranceControls}
          />
        )}

        {patient.documents.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">{labels.noDocuments}</p>
            {labels.canUpload && (
              <UploadDocument patientId={patient.id} label={labels.uploadCard} />
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {cards.map((doc) => (
              <div key={doc.id} className="space-y-1.5">
                <DocumentCard patientId={patient.id} doc={doc} label={labels.viewCard} />
                {labels.canEdit && (
                  <RemoveDocumentButton
                    patientId={patient.id}
                    documentId={doc.id}
                    label={labels.removeFile}
                  />
                )}
              </div>
            ))}
            {others.length > 0 && (
              <ul className="space-y-1.5 border-t border-line pt-3">
                {others.map((doc) => (
                  <li key={doc.id}>
                    <a
                      href={documentUrl(patient.id, doc.id)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-medium text-[color:var(--color-brand)] hover:underline"
                    >
                      {doc.originalName}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

/**
 * Images render inline so the card can be read at a glance; PDFs get a link,
 * because embedding an untrusted PDF viewer buys nothing here.
 */
function DocumentCard({
  patientId,
  doc,
  label,
}: {
  patientId: string;
  doc: PatientDocument;
  label: string;
}) {
  const href = documentUrl(patientId, doc.id);
  const isImage = doc.mimeType.startsWith('image/');

  return (
    <figure className="overflow-hidden rounded-lg border border-line">
      {isImage ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="grid min-h-40 place-items-center bg-canvas p-3"
        >
          {/* Deliberately a plain <img>: next/image would proxy through the
              optimiser and cache an identity document. The container keeps a
              minimum height so an unusually small scan still reads as a card. */}
          <img
            src={href}
            alt={doc.originalName}
            className="max-h-64 w-auto max-w-full rounded object-contain shadow-sm"
          />
        </a>
      ) : (
        <div className="grid place-items-center bg-canvas py-10 text-sm text-muted">PDF</div>
      )}
      <figcaption className="flex items-center justify-between gap-3 border-t border-line px-3 py-2">
        <span className="truncate text-xs text-muted">
          {doc.originalName} · {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB
        </span>
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 text-xs font-bold text-[color:var(--color-brand)] hover:underline"
        >
          {label} →
        </a>
      </figcaption>
    </figure>
  );
}

function Fact({
  label,
  value,
  tone = 'plain',
}: {
  label: string;
  value: string;
  tone?: 'plain' | 'info' | 'brand' | 'danger' | 'warn';
}) {
  const styles = {
    plain: 'border-line bg-subtle',
    info: 'border-blue-100 bg-[color:var(--color-info-soft)]',
    brand: 'border-[color:var(--color-brand-ring)] bg-[color:var(--color-brand-soft)]',
    danger: 'border-red-200 bg-[color:var(--color-danger-soft)]',
    warn: 'border-amber-200 bg-[color:var(--color-warn-soft)]',
  }[tone];

  return (
    <div className={`rounded-lg border p-3 ${styles}`}>
      <p className="text-[11px] font-bold tracking-wide text-faint uppercase">{label}</p>
      <p className="mt-1 truncate text-sm font-bold">{value}</p>
    </div>
  );
}
