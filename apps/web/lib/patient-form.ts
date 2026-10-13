import 'server-only';
import { ApiError, api, apiUpload } from './api';
import type { PatientSummary } from './types';

export interface IntakeResult {
  error?: string;
  patient?: PatientSummary;
}

const text = (form: FormData, key: string): string | undefined => {
  const raw = form.get(key);
  const value = typeof raw === 'string' ? raw.trim() : '';
  return value.length ? value : undefined;
};

/**
 * Turns the shared intake form into a patient, wherever it was filled in.
 * Registration and the add-patient step inside booking use exactly this, so a
 * patient created mid-booking is never a thinner record.
 */
export async function createPatientFromForm(form: FormData): Promise<IntakeResult> {
  const fullName = text(form, 'fullName');
  const mobile = text(form, 'mobile');
  const dob = text(form, 'dateOfBirth');

  if (!fullName || fullName.length < 2) return { error: 'Enter the patient name.' };
  if (!mobile || mobile.length < 6) return { error: 'Enter a valid mobile number.' };
  if (!dob) return { error: 'Enter the date of birth.' };

  const insurer = text(form, 'insuranceProvider');
  const insuranceExpiry = text(form, 'insuranceExpiry');
  const card = form.get('insuranceCard');
  const hasCard = card instanceof File && card.size > 0;

  // Checked here as well as in the form, because a form control is not a
  // security boundary and the API is not the only caller.
  if (insurer && !insuranceExpiry) return { error: 'Add the insurance expiry date.' };
  if (insurer && new Date(insuranceExpiry!).getTime() < Date.now()) {
    return { error: 'That insurance has already expired. Enter current cover.' };
  }
  if (insurer && !hasCard) return { error: 'Attach a photo or PDF of the insurance card.' };

  const body: Record<string, unknown> = { fullName, mobile, dateOfBirth: dob };
  for (const key of ['fullNameAr', 'gender', 'chronicConditions', 'allergies', 'bloodType'] as const) {
    const value = text(form, key);
    if (value) body[key] = value;
  }
  if (insurer) {
    body.insuranceProvider = insurer;
    body.insuranceExpiry = new Date(insuranceExpiry!).toISOString();
    const discount = text(form, 'insuranceDiscount');
    if (discount) body.insuranceDiscount = Number(discount);
  }

  // Age is derived rather than typed, so it cannot go stale.
  const born = new Date(dob);
  const now = new Date();
  let age = now.getFullYear() - born.getFullYear();
  const monthDelta = now.getMonth() - born.getMonth();
  if (monthDelta < 0 || (monthDelta === 0 && now.getDate() < born.getDate())) age -= 1;
  if (age >= 0 && age <= 130) body.ageYears = age;

  let created: PatientSummary;
  try {
    created = await api<PatientSummary>('/patients', { method: 'POST', body: JSON.stringify(body) });
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : 'Could not register the patient.' };
  }

  if (hasCard) {
    const upload = new FormData();
    upload.append('file', card as File);
    try {
      await apiUpload(`/patients/${created.id}/documents?kind=INSURANCE_CARD`, upload);
    } catch (error) {
      const detail = error instanceof ApiError ? error.message : 'the upload failed';
      return { error: `${fullName} was registered, but the card was not saved: ${detail}` };
    }
  }

  // Read back, so the caller has the record as stored rather than as sent.
  const patient = await api<PatientSummary>(`/patients/${created.id}`).catch(() => created);
  return { patient };
}
