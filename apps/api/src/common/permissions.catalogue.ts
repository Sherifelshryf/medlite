/**
 * The complete permission vocabulary. Kept in one place so the seed, the
 * guards, and the UI all agree on the exact strings.
 */
export const PERMISSIONS: Record<string, string> = {
  'dashboard:view': 'View the dashboard and daily insights',

  'appointment:view': 'View reservations',
  'appointment:create': 'Create appointments',
  'appointment:update': 'Edit and reschedule appointments',
  'appointment:cancel': 'Cancel appointments',
  /// Moving a patient through the day: arrived, waiting, in the room.
  'appointment:checkin': 'Check patients in and move them through the queue',
  /// Closing a visit. Separate from check-in because only a clinician can say
  /// a consultation happened.
  'appointment:complete': 'Complete a visit',
  /// Writing findings and prescriptions against a visit.
  'appointment:clinical': 'Record notes and medication on an appointment',
  'appointment:payment': 'Mark an appointment as paid',

  'patient:view': 'View and search patients',
  'patient:create': 'Register new patients',
  'patient:update': 'Edit patient records',
  'patient:delete': 'Remove patient records',

  'doctor:view': 'View doctors and schedules',
  'doctor:manage': 'Create and edit doctors and their working hours',
  'doctor:delete': 'Remove doctors',

  'package:view': 'View packages and patient package usage',
  'package:manage': 'Create, edit, and remove packages',
  /// Selling a package to a patient. The front desk does this; only an
  /// administrator changes what is on offer.
  'package:assign': 'Assign a package to a patient and take payment',

  'inventory:view': 'View inventory items and usage history',
  /// Changing what the provider stocks: add, edit, archive, restock.
  'inventory:manage': 'Add, edit, archive items and restock',
  /// Taking stock off the shelf during care, without being able to change the
  /// catalogue itself. This is what a clinician needs and no more.
  'inventory:record': 'Record items used during an appointment',

  'report:view': 'View money, appointment, branch, and monthly reports',

  'settings:manage': 'Manage provider configuration, branches, clinics, and modules',
  'user:manage': 'Manage users, roles, and permissions',
  'audit:view': 'View audit logs',
};

export const ALL_PERMISSIONS = Object.keys(PERMISSIONS);

/**
 * Default per-provider roles.
 *
 * Each is scoped to what the job actually requires: a doctor works a clinic
 * list and records what they used, a secretary runs the front desk and reads
 * everything else, and an administrator configures the provider.
 */
export const SYSTEM_ROLES: Record<string, { name: string; nameAr: string; permissions: string[] }> = {
  provider_admin: {
    name: 'Administrator',
    nameAr: 'مدير المنشأة',
    // Everything except the clinical record. An administrator may close a
    // visit that is blocking the queue, but findings and prescriptions belong
    // to whoever actually saw the patient.
    permissions: ALL_PERMISSIONS.filter((permission) => permission !== 'appointment:clinical'),
  },

  secretary: {
    name: 'Secretary',
    nameAr: 'سكرتير',
    permissions: [
      'dashboard:view',
      'appointment:view',
      'appointment:create',
      'appointment:update',
      'appointment:cancel',
      // Reception moves patients through the queue and takes payment, but
      // does not close a visit: only a clinician can say it happened.
      'appointment:checkin',
      'appointment:payment',
      'patient:view',
      'patient:create',
      'patient:update',
      'doctor:view',
      'package:view',
      'package:assign',
      // Front desk reads stock levels but never changes them.
      'inventory:view',
      'report:view',
    ],
  },

  doctor: {
    name: 'Doctor',
    nameAr: 'طبيب',
    permissions: [
      'dashboard:view',
      'appointment:view',
      'appointment:update',
      'appointment:checkin',
      'appointment:complete',
      'appointment:clinical',
      // Read-only on patients: a doctor records against the visit, not the
      // demographic record.
      'patient:view',
      'doctor:view',
      'package:view',
      'inventory:view',
      'inventory:record',
    ],
  },
};
