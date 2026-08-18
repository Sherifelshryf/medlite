import { AppointmentStatus } from '../generated/prisma/enums';

/**
 * Allowed status moves. Reception drives an appointment forward through the
 * day; a finished or cancelled appointment is not silently editable, but a
 * cancellation or no-show can be reinstated because both are routinely
 * recorded by mistake.
 */
export const STATUS_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  [AppointmentStatus.SCHEDULED]: [
    AppointmentStatus.WAITING,
    AppointmentStatus.IN_CLINIC,
    AppointmentStatus.DONE,
    AppointmentStatus.CANCELLED,
    AppointmentStatus.NO_SHOW,
  ],
  [AppointmentStatus.WAITING]: [
    AppointmentStatus.IN_CLINIC,
    AppointmentStatus.DONE,
    AppointmentStatus.CANCELLED,
    AppointmentStatus.NO_SHOW,
  ],
  [AppointmentStatus.IN_CLINIC]: [AppointmentStatus.DONE, AppointmentStatus.CANCELLED],
  [AppointmentStatus.DONE]: [],
  [AppointmentStatus.CANCELLED]: [AppointmentStatus.SCHEDULED],
  [AppointmentStatus.NO_SHOW]: [AppointmentStatus.SCHEDULED],
};

/** Reinstating an appointment must re-check availability; the slot may be gone. */
export const REINSTATING_STATUSES: AppointmentStatus[] = [AppointmentStatus.SCHEDULED];

export const canTransition = (from: AppointmentStatus, to: AppointmentStatus): boolean =>
  STATUS_TRANSITIONS[from].includes(to);
