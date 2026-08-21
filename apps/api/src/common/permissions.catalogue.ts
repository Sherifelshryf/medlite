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
  /// Writing findings and prescriptions against a visit.
  'appointment:clinical': 'Record notes and medication on an appointment',

  'patient:view': 'View and search patients',
  'patient:create': 'Register new patients',
  'patient:update': 'Edit patient records',
  'patient:delete': 'Remove patient records',

  'doctor:view': 'View doctors and schedules',
  'doctor:manage': 'Create and edit doctors and their working hours',

  'package:view': 'View packages and patient package usage',
  'package:manage': 'Create, edit, assign, and record package usage',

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
    permissions: ALL_PERMISSIONS,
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
      'patient:view',
      'patient:create',
      'patient:update',
      'doctor:view',
      'package:view',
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
