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

  'patient:view': 'View and search patients',
  'patient:create': 'Register new patients',
  'patient:update': 'Edit patient records',

  'doctor:view': 'View doctors and schedules',
  'doctor:manage': 'Create and edit doctors and their working hours',

  'package:view': 'View packages and patient package usage',
  'package:manage': 'Create, edit, assign, and record package usage',

  'inventory:view': 'View inventory items and usage history',
  'inventory:manage': 'Add, edit, archive items and record usage',

  'report:view': 'View money, appointment, branch, and monthly reports',

  'settings:manage': 'Manage provider configuration, branches, clinics, and modules',
  'user:manage': 'Manage users, roles, and permissions',
  'audit:view': 'View audit logs',
};

export const ALL_PERMISSIONS = Object.keys(PERMISSIONS);

/** Default per-provider roles created for every new tenant. */
export const SYSTEM_ROLES: Record<string, { name: string; nameAr: string; permissions: string[] }> = {
  provider_admin: {
    name: 'Provider administrator',
    nameAr: 'مدير المنشأة',
    permissions: ALL_PERMISSIONS,
  },
  receptionist: {
    name: 'Receptionist',
    nameAr: 'موظف استقبال',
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
      'inventory:view',
    ],
  },
  doctor: {
    name: 'Doctor',
    nameAr: 'طبيب',
    permissions: [
      'dashboard:view',
      'appointment:view',
      'appointment:update',
      'patient:view',
      'patient:update',
      'doctor:view',
      'package:view',
      'package:manage',
      'inventory:view',
      'inventory:manage',
    ],
  },
};
