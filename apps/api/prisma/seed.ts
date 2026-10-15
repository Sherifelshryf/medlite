/**
 * Seeds two independent demo providers. The two tenants deliberately share
 * nothing — different branches, doctors, patients, packages, and inventory —
 * so the isolation tests have something real to prove.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import { PrismaClient } from '../src/generated/prisma/client';
import type { Prisma } from '../src/generated/prisma/client';
import { ALL_PERMISSIONS, PERMISSIONS, SYSTEM_ROLES } from '../src/common/permissions.catalogue';
import { providerDayRange, toProviderDateKey, toProviderLocal } from '../src/appointments/provider-time';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const MODULE_KEYS = [
  'dashboard',
  'reservations',
  'patients',
  'doctors',
  'packages',
  'inventory',
  'reports',
  'audit',
];

/**
 * The README publishes this password, which is fine locally. A deployment that
 * is not a public demo seeds with its own (SEED_PASSWORD) instead.
 */
const DEMO_PASSWORD = process.env.SEED_PASSWORD || 'MedLite2026!';

/** Sign-in address for a doctor, derived from their name. */
const doctorEmail = (fullName: string, slug: string): string =>
  `${fullName
    .replace(/^Dr\.?\s*/i, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, '.')
    .replace(/^\.|\.$/g, '')}@${slug}.test`;

/** Provider-local start times used for demo bookings, spread across the day. */
const BOOKABLE_MINUTES = [
  8 * 60,
  10 * 60 + 30,
  13 * 60,
  15 * 60 + 30,
  18 * 60,
  20 * 60 + 30,
  23 * 60,
];

interface ProviderSpec {
  slug: string;
  name: string;
  nameAr: string;
  currency: string;
  timezone: string;
  /** 0 = Sunday .. 6 = Saturday. Open every day. */
  workingDays: number[];
  branches: { name: string; clinics: string[] }[];
  doctors: {
    name: string;
    specialty: string;
    /// Which branch this doctor works at. Clinic names repeat across branches,
    /// so the clinic alone does not identify where they sit.
    branch: string;
    clinic: string;
    employment: 'FULL_TIME' | 'PART_TIME';
    fee: number;
  }[];
  visitTypes: { name: string; fee: number; duration: number; vaccine?: boolean }[];
  services: { name: string; fee: number }[];
  patients: {
    name: string;
    nameAr?: string;
    mobile: string;
    age: number;
    gender?: string;
    chronic?: string;
    insurance?: string;
    discount?: number;
  }[];
  inventory: {
    category: string;
    isVaccine?: boolean;
    items: { name: string; unit: string; qty: number; location: string; sku: string; price?: number }[];
  }[];
  packages: {
    name: string;
    price: number;
    validityDays: number;
    sessions: number;
    clinic?: string;
    items: { service: string; qty: number }[];
  }[];
}

const SPECS: ProviderSpec[] = [
  {
    slug: 'care-clinic',
    name: 'Care Clinic',
    nameAr: 'عيادة كير',
    currency: 'EGP',
    timezone: 'Africa/Cairo',
    workingDays: [0, 1, 2, 3, 4, 5, 6],
    branches: [
      { name: 'Nasr City branch', clinics: ['Dermatology', 'General practice', 'Pediatrics'] },
      { name: 'Maadi branch', clinics: ['Dermatology', 'General practice'] },
    ],
    doctors: [
      { name: 'Dr. Ahmed Saleh', specialty: 'Dermatology', branch: 'Nasr City branch', clinic: 'Dermatology', employment: 'FULL_TIME', fee: 450 },
      { name: 'Dr. Sara Nabil', specialty: 'General practice', branch: 'Nasr City branch', clinic: 'General practice', employment: 'FULL_TIME', fee: 350 },
      { name: 'Dr. Mona Mostafa', specialty: 'Pediatrics', branch: 'Nasr City branch', clinic: 'Pediatrics', employment: 'PART_TIME', fee: 400 },
      // Every clinic needs somebody, or the branch cannot be booked at all.
      { name: 'Dr. Hesham Ramzy', specialty: 'Dermatology', branch: 'Maadi branch', clinic: 'Dermatology', employment: 'FULL_TIME', fee: 420 },
      { name: 'Dr. Nadia Fahmy', specialty: 'General practice', branch: 'Maadi branch', clinic: 'General practice', employment: 'PART_TIME', fee: 330 },
    ],
    visitTypes: [
      { name: 'Consultation', fee: 450, duration: 30 },
      { name: 'Follow-up', fee: 250, duration: 20 },
      { name: 'New visit', fee: 600, duration: 45 },
      { name: 'Vaccination', fee: 300, duration: 15, vaccine: true },
    ],
    services: [
      { name: 'Skin assessment', fee: 400 },
      { name: 'Laser session', fee: 1200 },
      { name: 'General checkup', fee: 350 },
    ],
    patients: [
      { name: 'Mariam Hassan', nameAr: 'مريم حسن', mobile: '01012458821', age: 34, gender: 'Female', insurance: 'Med-Right Egypt', discount: 30 },
      { name: 'Omar Khaled', nameAr: 'عمر خالد', mobile: '01075549012', age: 42, gender: 'Male', chronic: 'Hypertension' },
      { name: 'Nour Adel', nameAr: 'نور عادل', mobile: '01234567789', age: 27, gender: 'Female', insurance: 'Bupa Egypt', discount: 20 },
      { name: 'Youssef Samir', nameAr: 'يوسف سمير', mobile: '01108112223', age: 8, gender: 'Male', insurance: 'Med-Right Egypt', discount: 30 },
      { name: 'Salma Magdy', nameAr: 'سلمى مجدي', mobile: '01099887766', age: 31, gender: 'Female', chronic: 'Asthma' },
    ],
    inventory: [
      {
        category: 'Consumables',
        items: [
          { name: 'Disposable gloves', unit: 'box', qty: 45, location: 'Store room B1', sku: 'CON-GLV-001' },
          { name: 'Alcohol swabs', unit: 'pack', qty: 120, location: 'Store room B1', sku: 'CON-SWB-002' },
        ],
      },
      {
        category: 'Vaccines',
        isVaccine: true,
        items: [
          { name: 'MMR (measles, mumps, rubella)', unit: 'dose', qty: 24, location: 'Vaccine fridge #1', sku: 'VAC-MMR-001', price: 380 },
          { name: 'Influenza (seasonal)', unit: 'dose', qty: 60, location: 'Vaccine fridge #1', sku: 'VAC-FLU-002', price: 220 },
          { name: 'Hepatitis B', unit: 'dose', qty: 18, location: 'Vaccine fridge #2', sku: 'VAC-HEP-003', price: 450 },
          { name: 'Tetanus booster', unit: 'dose', qty: 32, location: 'Vaccine fridge #2', sku: 'VAC-TET-004', price: 180 },
          { name: 'Pneumococcal (PCV13)', unit: 'dose', qty: 6, location: 'Vaccine fridge #1', sku: 'VAC-PCV-005', price: 1250 },
        ],
      },
    ],
    packages: [
      {
        name: 'Glow recovery plan',
        price: 4500,
        validityDays: 180,
        sessions: 6,
        clinic: 'Dermatology',
        items: [{ service: 'Laser session', qty: 6 }, { service: 'Skin assessment', qty: 2 }],
      },
      {
        name: 'Family wellness check',
        price: 1800,
        validityDays: 365,
        sessions: 4,
        clinic: 'General practice',
        items: [{ service: 'General checkup', qty: 4 }],
      },
    ],
  },
  {
    slug: 'nile-medical',
    name: 'Nile Medical Center',
    nameAr: 'مركز النيل الطبي',
    currency: 'EGP',
    timezone: 'Africa/Cairo',
    workingDays: [0, 1, 2, 3, 4, 5, 6],
    branches: [
      { name: 'Smouha branch', clinics: ['Dentistry', 'Orthopedics'] },
      { name: 'Sidi Gaber branch', clinics: ['Dentistry'] },
    ],
    doctors: [
      { name: 'Dr. Laila Abdel Rahman', specialty: 'Dentistry', branch: 'Smouha branch', clinic: 'Dentistry', employment: 'FULL_TIME', fee: 300 },
      { name: 'Dr. Karim Fouad', specialty: 'Orthopedics', branch: 'Smouha branch', clinic: 'Orthopedics', employment: 'PART_TIME', fee: 400 },
      { name: 'Dr. Tarek Nassar', specialty: 'Dentistry', branch: 'Sidi Gaber branch', clinic: 'Dentistry', employment: 'FULL_TIME', fee: 280 },
    ],
    visitTypes: [
      { name: 'Consultation', fee: 400, duration: 30 },
      { name: 'Follow-up', fee: 200, duration: 20 },
      { name: 'New visit', fee: 550, duration: 45 },
      { name: 'Vaccination', fee: 250, duration: 15, vaccine: true },
    ],
    services: [
      { name: 'Dental cleaning', fee: 600 },
      { name: 'Physiotherapy session', fee: 350 },
    ],
    patients: [
      { name: 'Heba Mostafa', nameAr: 'هبة مصطفى', mobile: '01001234567', age: 45, gender: 'Female', chronic: 'Type 2 diabetes', insurance: 'Misr Insurance', discount: 25 },
      { name: 'Tarek Abdel Aziz', nameAr: 'طارق عبد العزيز', mobile: '01229876543', age: 52, gender: 'Male' },
      { name: 'Aya Kamal', nameAr: 'آية كمال', mobile: '01126677889', age: 29, gender: 'Female', insurance: 'AXA Egypt', discount: 15 },
      { name: 'Mostafa Ibrahim', nameAr: 'مصطفى إبراهيم', mobile: '01098765432', age: 37, gender: 'Male', insurance: 'MetLife Egypt', discount: 40 },
    ],
    inventory: [
      {
        category: 'Vaccines',
        isVaccine: true,
        items: [
          { name: 'Influenza (seasonal)', unit: 'dose', qty: 40, location: 'Vaccine fridge', sku: 'VAC-FLU-001', price: 200 },
          { name: 'Tetanus booster', unit: 'dose', qty: 25, location: 'Vaccine fridge', sku: 'VAC-TET-002', price: 175 },
        ],
      },
      {
        category: 'Dental supplies',
        items: [
          { name: 'Fluoride gel', unit: 'tube', qty: 30, location: 'Dental store A', sku: 'DEN-FLU-001' },
          { name: 'Composite filling kit', unit: 'kit', qty: 12, location: 'Dental store A', sku: 'DEN-CMP-002' },
        ],
      },
    ],
    packages: [
      {
        name: 'Dental care plan',
        price: 3200,
        validityDays: 365,
        sessions: 4,
        clinic: 'Dentistry',
        items: [{ service: 'Dental cleaning', qty: 4 }],
      },
      {
        name: 'Physiotherapy course',
        price: 2800,
        validityDays: 120,
        sessions: 8,
        clinic: 'Orthopedics',
        items: [{ service: 'Physiotherapy session', qty: 8 }],
      },
    ],
  },
];

async function seedPermissions(): Promise<void> {
  for (const key of ALL_PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key },
      update: { description: PERMISSIONS[key] },
      create: { key, description: PERMISSIONS[key] },
    });
  }
}

async function seedProvider(spec: ProviderSpec): Promise<void> {
  const provider = await prisma.provider.upsert({
    where: { slug: spec.slug },
    update: {
      name: spec.name,
      nameAr: spec.nameAr,
      currency: spec.currency,
      timezone: spec.timezone,
    },
    create: {
      slug: spec.slug,
      name: spec.name,
      nameAr: spec.nameAr,
      currency: spec.currency,
      timezone: spec.timezone,
    },
  });

  for (const [index, key] of MODULE_KEYS.entries()) {
    await prisma.providerModule.upsert({
      where: { providerId_key: { providerId: provider.id, key } },
      update: { sortOrder: index },
      create: { providerId: provider.id, key, sortOrder: index },
    });
  }

  const permissions = await prisma.permission.findMany();
  const permissionByKey = new Map(permissions.map((p) => [p.key, p.id]));

  const roleIds: Record<string, string> = {};
  for (const [key, definition] of Object.entries(SYSTEM_ROLES)) {
    const role = await prisma.role.upsert({
      where: { providerId_key: { providerId: provider.id, key } },
      update: { name: definition.name, nameAr: definition.nameAr },
      create: {
        providerId: provider.id,
        key,
        name: definition.name,
        nameAr: definition.nameAr,
        isSystem: true,
      },
    });
    roleIds[key] = role.id;

    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: definition.permissions
        .map((p) => permissionByKey.get(p))
        .filter((id): id is string => Boolean(id))
        .map((permissionId) => ({ roleId: role.id, permissionId })),
    });
  }

  const passwordHash = await argon2.hash(DEMO_PASSWORD, { type: argon2.argon2id });
  const users = [
    { email: `admin@${spec.slug}.test`, fullName: `${spec.name} Administrator`, role: 'provider_admin' },
    { email: `secretary@${spec.slug}.test`, fullName: 'Reception Desk', role: 'secretary' },
  ];

  for (const u of users) {
    const user = await prisma.user.upsert({
      where: { providerId_email: { providerId: provider.id, email: u.email } },
      update: { fullName: u.fullName, passwordHash },
      create: { providerId: provider.id, email: u.email, fullName: u.fullName, passwordHash },
    });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: roleIds[u.role] } },
      update: {},
      create: { userId: user.id, roleId: roleIds[u.role] },
    });
  }

  // Roles removed from the catalogue must lose their assignments too,
  // otherwise a user keeps privileges from a role that no longer exists.
  await prisma.role.deleteMany({
    where: { providerId: provider.id, key: { notIn: Object.keys(SYSTEM_ROLES) } },
  });

  const clinicIds = new Map<string, string>();
  const branchIds = new Map<string, string>();
  for (const b of spec.branches) {
    const branch = await prisma.branch.upsert({
      where: { providerId_name: { providerId: provider.id, name: b.name } },
      update: {},
      create: { providerId: provider.id, name: b.name },
    });
    branchIds.set(b.name, branch.id);
    for (const clinicName of b.clinics) {
      const clinic = await prisma.clinic.upsert({
        where: {
          providerId_branchId_name: {
            providerId: provider.id,
            branchId: branch.id,
            name: clinicName,
          },
        },
        update: {},
        create: { providerId: provider.id, branchId: branch.id, name: clinicName },
      });
      clinicIds.set(`${b.name}/${clinicName}`, clinic.id);
      if (!clinicIds.has(clinicName)) clinicIds.set(clinicName, clinic.id);
    }
  }

  const firstBranch = await prisma.branch.findFirstOrThrow({
    where: { providerId: provider.id, name: spec.branches[0].name },
  });

  const doctorIds: string[] = [];
  const placements: { doctorId: string; clinicId: string; branchId: string }[] = [];
  for (const d of spec.doctors) {
    const existing = await prisma.doctor.findFirst({
      where: { providerId: provider.id, fullName: d.name },
    });
    const doctor = existing
      ? await prisma.doctor.update({
          where: { id: existing.id },
          data: {
            specialty: d.specialty,
            employmentType: d.employment,
            consultationFee: d.fee,
            // Reassign on every run: without this a doctor keeps pointing at
            // a clinic that may have been renamed or moved between branches.
            clinicId: clinicIds.get(`${d.branch}/${d.clinic}`) ?? null,
          },
        })
      : await prisma.doctor.create({
          data: {
            providerId: provider.id,
            fullName: d.name,
            specialty: d.specialty,
            employmentType: d.employment,
            consultationFee: d.fee,
            clinicId: clinicIds.get(`${d.branch}/${d.clinic}`) ?? null,
          },
        });
    doctorIds.push(doctor.id);
    // Where this doctor actually sits. Appointments are built from these so a
    // visit cannot end up at one branch with a clinic from another.
    placements.push({
      doctorId: doctor.id,
      clinicId: clinicIds.get(`${d.branch}/${d.clinic}`)!,
      branchId: branchIds.get(d.branch) ?? firstBranch.id,
    });

    // Every doctor gets a sign-in bound to their own record, so their list is
    // resolved from the session rather than chosen.
    const email = doctorEmail(d.name, spec.slug);

    const doctorUser = await prisma.user.upsert({
      where: { providerId_email: { providerId: provider.id, email } },
      update: { fullName: d.name, passwordHash },
      create: { providerId: provider.id, email, fullName: d.name, passwordHash },
    });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: doctorUser.id, roleId: roleIds.doctor } },
      update: {},
      create: { userId: doctorUser.id, roleId: roleIds.doctor },
    });
    await prisma.doctor.update({ where: { id: doctor.id }, data: { userId: doctorUser.id } });

    // Sunday–Thursday, 09:00–17:00 with a 13:00–14:00 break.
    await prisma.doctorSchedule.deleteMany({ where: { doctorId: doctor.id } });
    for (const dayOfWeek of spec.workingDays) {
      // Round the clock, no break: the clinic is open 24/7.
      await prisma.doctorSchedule.create({
        data: {
          providerId: provider.id,
          doctorId: doctor.id,
          branchId: branchIds.get(d.branch) ?? firstBranch.id,
          clinicId: clinicIds.get(`${d.branch}/${d.clinic}`) ?? null,
          dayOfWeek,
          startMinute: 0,
          endMinute: 24 * 60,
          breakStartMin: null,
          breakEndMin: null,
        },
      });
    }
  }

  const visitTypeIds: string[] = [];
  for (const v of spec.visitTypes) {
    const vt = await prisma.visitType.upsert({
      where: { providerId_name: { providerId: provider.id, name: v.name } },
      update: { defaultFee: v.fee, durationMin: v.duration, requiresVaccine: v.vaccine ?? false },
      create: {
        providerId: provider.id,
        name: v.name,
        defaultFee: v.fee,
        durationMin: v.duration,
        requiresVaccine: v.vaccine ?? false,
      },
    });
    visitTypeIds.push(vt.id);
  }

  const serviceIds = new Map<string, string>();
  for (const s of spec.services) {
    const service = await prisma.service.upsert({
      where: { providerId_name: { providerId: provider.id, name: s.name } },
      update: { fee: s.fee },
      create: { providerId: provider.id, name: s.name, fee: s.fee },
    });
    serviceIds.set(s.name, service.id);
  }

  for (const p of spec.packages) {
    const pkg = await prisma.package.upsert({
      where: { providerId_name: { providerId: provider.id, name: p.name } },
      update: {
        price: p.price,
        validityDays: p.validityDays,
        sessionCount: p.sessions,
        clinicId: p.clinic ? (clinicIds.get(p.clinic) ?? null) : null,
      },
      create: {
        providerId: provider.id,
        name: p.name,
        price: p.price,
        validityDays: p.validityDays,
        sessionCount: p.sessions,
        clinicId: p.clinic ? (clinicIds.get(p.clinic) ?? null) : null,
      },
    });
    for (const item of p.items) {
      const serviceId = serviceIds.get(item.service);
      if (!serviceId) continue;
      await prisma.packageItem.upsert({
        where: { packageId_serviceId: { packageId: pkg.id, serviceId } },
        update: { quantity: item.qty },
        create: {
          providerId: provider.id,
          packageId: pkg.id,
          serviceId,
          quantity: item.qty,
        },
      });
    }
  }

  const patientIds: string[] = [];
  for (const [index, p] of spec.patients.entries()) {
    const patient = await prisma.patient.upsert({
      where: { providerId_mobile: { providerId: provider.id, mobile: p.mobile } },
      update: {
        fullName: p.name,
        fullNameAr: p.nameAr ?? null,
        ageYears: p.age,
        gender: p.gender ?? null,
        chronicConditions: p.chronic ?? null,
        insuranceProvider: p.insurance ?? null,
        insuranceDiscount: p.discount ?? null,
      },
      create: {
        providerId: provider.id,
        code: `P-${String(index + 1).padStart(6, '0')}`,
        fullName: p.name,
        fullNameAr: p.nameAr ?? null,
        mobile: p.mobile,
        ageYears: p.age,
        gender: p.gender ?? null,
        chronicConditions: p.chronic ?? null,
        insuranceProvider: p.insurance ?? null,
        insuranceDiscount: p.discount ?? null,
        insuranceExpiry: p.insurance
          ? new Date(Date.now() + (index % 3 === 0 ? 25 : 200) * 86_400_000)
          : null,
        referredByDoctorId: index % 2 === 0 ? (doctorIds[0] ?? null) : null,
      },
    });
    patientIds.push(patient.id);
  }

  for (const c of spec.inventory) {
    const category = await prisma.inventoryCategory.upsert({
      where: { providerId_name: { providerId: provider.id, name: c.category } },
      update: { isVaccine: c.isVaccine ?? false },
      create: { providerId: provider.id, name: c.category, isVaccine: c.isVaccine ?? false },
    });
    for (const item of c.items) {
      await prisma.inventoryItem.upsert({
        where: { providerId_name: { providerId: provider.id, name: item.name } },
        update: {
          quantity: item.qty,
          location: item.location,
          sku: item.sku,
          unitPrice: item.price ?? null,
        },
        create: {
          providerId: provider.id,
          categoryId: category.id,
          branchId: firstBranch.id,
          name: item.name,
          unit: item.unit,
          quantity: item.qty,
          location: item.location,
          sku: item.sku,
          unitPrice: item.price ?? null,
          reorderLevel: 15,
        },
      });
    }
  }

  // A spread of appointments around today so the dashboard and reports have
  // something real to aggregate.
  // Only clinics in the branch the appointment is booked under: pairing a
  // clinic with a different branch breaks the rule the API enforces on real
  // bookings, and makes per-clinic views nonsense.
  const branchClinics = await prisma.clinic.findMany({
    where: { providerId: provider.id, branchId: firstBranch.id },
    select: { id: true },
  });
  const clinicList = branchClinics.map((c) => c.id);
  await prisma.appointment.deleteMany({ where: { providerId: provider.id } });

  const statuses = ['DONE', 'DONE', 'IN_CLINIC', 'WAITING', 'SCHEDULED', 'CANCELLED'] as const;
  const timeZone = provider.timezone;

  // Read once. Half a year of history is several hundred appointments, and a
  // lookup per row turns the seed into a minute of waiting for nothing.
  const visitTypesById = new Map(
    (
      await prisma.visitType.findMany({
        where: { id: { in: visitTypeIds } },
        select: { id: true, name: true, durationMin: true, defaultFee: true },
      })
    ).map((vt) => [vt.id, vt]),
  );

  // Six months back, which is the window the reports compare over: a shorter
  // history leaves the earliest months empty and nothing to measure against.
  const rows: Prisma.AppointmentCreateManyInput[] = [];
  let seq = 0;
  for (let dayOffset = -183; dayOffset <= 7; dayOffset += 1) {
    const perDay = dayOffset === 0 ? spec.patients.length : (Math.abs(dayOffset) % 3) + 1;

    // Build the instant from the provider's own calendar day, so a seeded
    // 09:00 really is 09:00 for that clinic and lands inside working hours.
    const dayCursor = new Date();
    dayCursor.setUTCDate(dayCursor.getUTCDate() + dayOffset);
    const { start: localMidnight } = providerDayRange(
      toProviderDateKey(dayCursor, timeZone),
      timeZone,
    );

    const weekday = toProviderLocal(localMidnight, timeZone).dayOfWeek;
    if (!spec.workingDays.includes(weekday)) continue;

    for (let n = 0; n < perDay; n += 1) {
      const minutes = BOOKABLE_MINUTES[n % BOOKABLE_MINUTES.length];
      const scheduledAt = new Date(localMidnight.getTime() + minutes * 60_000);

      // dayOffset runs negative for past days, so keep the index positive.
      const place = placements[(((n + dayOffset) % placements.length) + placements.length) % placements.length];
      const visitTypeId = visitTypeIds[n % visitTypeIds.length];
      const visitType = visitTypesById.get(visitTypeId)!;
      // Offset by the day as well as the slot, otherwise the same modulo that
      // picks the doctor also picks the status and one doctor ends up with
      // nothing but completed visits.
      // Past days are settled; today and the days ahead keep a live mix so
      // every doctor has appointments still to work through.
      // Counted per row rather than off the day and slot numbers: those two
      // sum to the same value from several different days, so a modulo over
      // them lands unevenly and the proportions come out nothing like the
      // ones written here.
      seq += 1;

      const status =
        dayOffset < 0
          ? // Roughly one visit in sixteen falls through, which is about what a
            // clinic actually sees. Cancelling one in six made the history read
            // like a practice losing a quarter of its bookings. Which way it
            // fell through matters: a patient who cancelled gave the slot back,
            // one who never arrived did not, and a clinic that cannot tell them
            // apart cannot see its own no-show rate.
            seq % 16 === 0
            ? // Two no-shows for every cancellation, the way round a clinic
              // usually sees it.
              seq % 48 === 0
              ? 'CANCELLED'
              : 'NO_SHOW'
            : 'DONE'
          : (['WAITING', 'SCHEDULED', 'IN_CLINIC', 'SCHEDULED', 'DONE', 'WAITING'] as const)[
              (n + dayOffset) % 6
            ];
      const priority = (['ROUTINE', 'ROUTINE', 'FOLLOW_UP', 'ROUTINE', 'URGENT'] as const)[n % 5];
      const deliveryMode = (['IN_PERSON', 'IN_PERSON', 'IN_PERSON', 'TELEHEALTH'] as const)[n % 4];

      // A visit cannot be completed without being paid for, so seeded history
      // has to honour that or the day's takings read as nothing and the
      // outstanding column swallows the whole month. A few are left genuinely
      // owing, which is what the daily sheet exists to surface.
      const settled = status === 'DONE' && seq % 11 !== 0;
      const byCard = settled && seq % 3 === 0;

      rows.push({
        providerId: provider.id,
        patientId: patientIds[n % patientIds.length],
        branchId: place.branchId,
        clinicId: place.clinicId,
        doctorId: place.doctorId,
        visitTypeId,
        scheduledAt,
        durationMin: visitType.durationMin,
        status,
        priority,
        deliveryMode,
        fee: visitType.defaultFee,
        isPaid: settled,
        paymentMethod: settled ? (byCard ? 'CARD' : 'CASH') : null,
        paidAt: settled ? scheduledAt : null,
        vaccination: visitType.name === 'Vaccination' ? 'MMR' : null,
      });
    }
  }

  // One insert rather than several hundred round trips.
  await prisma.appointment.createMany({ data: rows });

  const counts = {
    branches: spec.branches.length,
    doctors: doctorIds.length,
    patients: patientIds.length,
    appointments: await prisma.appointment.count({ where: { providerId: provider.id } }),
  };
  console.log(`  ${spec.name} (${spec.slug}):`, counts);
}

async function main(): Promise<void> {
  console.log('Seeding permissions...');
  await seedPermissions();
  console.log('Seeding providers...');
  for (const spec of SPECS) await seedProvider(spec);
  if (!process.env.SEED_PASSWORD) {
    console.log(`\nDemo password for every seeded user: ${DEMO_PASSWORD}\n`);
  }
  for (const spec of SPECS) {
    console.log(`  ${spec.name}`);
    console.log(`    admin@${spec.slug}.test`.padEnd(48) + 'administrator');
    console.log(`    secretary@${spec.slug}.test`.padEnd(48) + 'secretary');
    for (const d of spec.doctors) {
      console.log(`    ${doctorEmail(d.name, spec.slug)}`.padEnd(48) + 'doctor');
    }
    console.log('');
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
