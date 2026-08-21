import { AppointmentStatus } from '../generated/prisma/enums';
import { toProviderLocal } from '../appointments/provider-time';

/**
 * Live availability, derived rather than stored. A stored status would drift
 * the moment someone forgot to update it; the schedule and the appointment
 * book already know the answer.
 */
export type DoctorStatus = 'IN_SESSION' | 'AVAILABLE' | 'ON_BREAK' | 'OFF_DUTY';

export interface ScheduleWindow {
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  breakStartMin: number | null;
  breakEndMin: number | null;
}

export function deriveStatus(
  now: Date,
  timeZone: string,
  schedules: ScheduleWindow[],
  hasPatientInRoom: boolean,
): DoctorStatus {
  if (hasPatientInRoom) return 'IN_SESSION';

  const { dayOfWeek, minutes } = toProviderLocal(now, timeZone);
  const today = schedules.filter((s) => s.dayOfWeek === dayOfWeek);
  if (today.length === 0) return 'OFF_DUTY';

  const working = today.find((s) => minutes >= s.startMinute && minutes < s.endMinute);
  if (!working) return 'OFF_DUTY';

  const onBreak =
    working.breakStartMin !== null &&
    working.breakEndMin !== null &&
    minutes >= working.breakStartMin &&
    minutes < working.breakEndMin;

  return onBreak ? 'ON_BREAK' : 'AVAILABLE';
}

/** Statuses that mean the doctor is physically with a patient right now. */
export const IN_ROOM_STATUSES: AppointmentStatus[] = [AppointmentStatus.IN_CLINIC];
