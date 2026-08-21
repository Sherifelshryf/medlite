'use server';

import { redirect } from 'next/navigation';
import { ApiError, api } from '@/lib/api';
import type { Appointment, Paged, PatientSummary, Slot } from '@/lib/types';

export async function searchPatientsAction(q: string): Promise<PatientSummary[]> {
  if (q.trim().length < 2) return [];
  const result = await api<Paged<PatientSummary>>(
    `/patients?pageSize=8&q=${encodeURIComponent(q.trim())}`,
  );
  return result.items;
}

export async function loadSlotsAction(
  doctorId: string,
  date: string,
  durationMin: number,
): Promise<Slot[]> {
  if (!doctorId || !date) return [];
  return api<Slot[]>(
    `/appointments/availability?doctorId=${doctorId}&date=${date}&durationMin=${durationMin}`,
  ).catch(() => []);
}

export interface BookingResult {
  error?: string;
  id?: string;
}

export async function createAppointmentAction(
  _prev: BookingResult | null,
  formData: FormData,
): Promise<BookingResult> {
  const value = (key: string): string | undefined => {
    const raw = formData.get(key);
    const text = typeof raw === 'string' ? raw.trim() : '';
    return text.length ? text : undefined;
  };

  const patientId = value('patientId');
  const scheduledAt = value('scheduledAt');
  if (!patientId) return { error: 'Choose a patient first.' };
  if (!scheduledAt) return { error: 'Choose an available time.' };

  const body: Record<string, unknown> = {
    patientId,
    scheduledAt,
    branchId: value('branchId'),
    clinicId: value('clinicId'),
    doctorId: value('doctorId'),
  };

  const visitTypeId = value('visitTypeId');
  if (visitTypeId) body.visitTypeId = visitTypeId;

  const fee = value('fee');
  if (fee) body.fee = Number(fee);

  for (const field of [
    'medication',
    'vaccination',
    'insuranceProvider',
    'notes',
    'priority',
    'deliveryMode',
  ] as const) {
    const found = value(field);
    if (found) body[field] = found;
  }
  const insuranceExpiry = value('insuranceExpiry');
  if (insuranceExpiry) body.insuranceExpiry = new Date(insuranceExpiry).toISOString();

  let created: Appointment;
  try {
    created = await api<Appointment>('/appointments', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  } catch (error) {
    // Conflicts are the useful case here: the API explains exactly why the
    // slot will not work, so show that rather than a generic failure.
    if (error instanceof ApiError) return { error: error.message };
    return { error: 'Could not create the appointment.' };
  }

  redirect(`/reservations?date=${created.scheduledAt.slice(0, 10)}`);
}

export async function createPatientAction(
  _prev: { error?: string; patient?: PatientSummary } | null,
  formData: FormData,
): Promise<{ error?: string; patient?: PatientSummary }> {
  const fullName = String(formData.get('fullName') ?? '').trim();
  const mobile = String(formData.get('mobile') ?? '').trim();
  const ageRaw = String(formData.get('ageYears') ?? '').trim();

  if (fullName.length < 2) return { error: 'Enter the patient name.' };
  if (mobile.length < 6) return { error: 'Enter a valid mobile number.' };

  try {
    const patient = await api<PatientSummary>('/patients', {
      method: 'POST',
      body: JSON.stringify({
        fullName,
        mobile,
        ...(ageRaw ? { ageYears: Number(ageRaw) } : {}),
      }),
    });
    return { patient };
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message };
    return { error: 'Could not add the patient.' };
  }
}
