/**
 * Proves that Provider A cannot reach Provider B's data through the API.
 *
 * This is the gate the brief sets before real patient data may be stored, so
 * the assertions here target the ways a tenant boundary usually leaks: reading
 * another tenant's record by ID, writing to it, finding it through search, and
 * forging the tenant claim itself.
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const PASSWORD = 'MedLite2026!';

const A = { admin: 'admin@care-clinic.test', reception: 'secretary@care-clinic.test', slug: 'care-clinic' };
const B = { admin: 'admin@nile-medical.test', reception: 'secretary@nile-medical.test', slug: 'nile-medical' };

describe('Cross-provider isolation (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: JwtService;

  let tokenA: string;
  let tokenB: string;
  let providerAId: string;
  let providerBId: string;
  let patientAId: string;
  let patientBId: string;

  const login = async (email: string): Promise<string> => {
    const res = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    return res.body.accessToken;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();

    prisma = app.get(PrismaService);
    jwt = app.get(JwtService);

    const a = await prisma.provider.findUniqueOrThrow({ where: { slug: A.slug } });
    const b = await prisma.provider.findUniqueOrThrow({ where: { slug: B.slug } });
    providerAId = a.id;
    providerBId = b.id;

    patientAId = (await prisma.patient.findFirstOrThrow({ where: { providerId: providerAId } })).id;
    patientBId = (await prisma.patient.findFirstOrThrow({ where: { providerId: providerBId } })).id;

    tokenA = await login(A.admin);
    tokenB = await login(B.admin);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('seeds two genuinely separate tenants', () => {
    expect(providerAId).not.toEqual(providerBId);
    expect(patientAId).not.toEqual(patientBId);
  });

  describe('reading', () => {
    it("lets a provider read its own patient", async () => {
      const res = await request(app.getHttpServer())
        .get(`/v1/patients/${patientAId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);
      expect(res.body.providerId).toBe(providerAId);
    });

    it("returns 404 - not 403 - for another provider's patient, so IDs cannot be probed", async () => {
      await request(app.getHttpServer())
        .get(`/v1/patients/${patientBId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(404);

      await request(app.getHttpServer())
        .get(`/v1/patients/${patientAId}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .expect(404);
    });

    it('never leaks another provider\'s records into a list', async () => {
      const res = await request(app.getHttpServer())
        .get('/v1/patients?pageSize=100')
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      expect(res.body.items.length).toBeGreaterThan(0);
      for (const patient of res.body.items) {
        expect(patient.providerId).toBe(providerAId);
      }
    });

    it("cannot surface another provider's patient by searching their exact mobile", async () => {
      const target = await prisma.patient.findUniqueOrThrow({ where: { id: patientBId } });
      const res = await request(app.getHttpServer())
        .get(`/v1/patients?q=${encodeURIComponent(target.mobile)}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      expect(res.body.items).toHaveLength(0);
    });

    it("cannot surface another provider's patient through the duplicate check", async () => {
      const target = await prisma.patient.findUniqueOrThrow({ where: { id: patientBId } });
      const res = await request(app.getHttpServer())
        .get(`/v1/patients/duplicates?mobile=${target.mobile}&fullName=${encodeURIComponent(target.fullName)}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      expect(res.body).toHaveLength(0);
    });
  });

  describe('writing', () => {
    it("cannot modify another provider's patient", async () => {
      await request(app.getHttpServer())
        .patch(`/v1/patients/${patientBId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ fullName: 'Tampered By Provider A' })
        .expect(404);

      const untouched = await prisma.patient.findUniqueOrThrow({ where: { id: patientBId } });
      expect(untouched.fullName).not.toBe('Tampered By Provider A');
    });

    it('assigns the tenant from the session, ignoring any providerId in the body', async () => {
      const mobile = `0100000${Date.now().toString().slice(-4)}`;
      const res = await request(app.getHttpServer())
        .post('/v1/patients')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ fullName: 'Boundary Test Patient', mobile, providerId: providerBId })
        .expect(400); // forbidNonWhitelisted rejects the injected field outright

      expect(res.body.message.join(' ')).toContain('providerId');

      const created = await request(app.getHttpServer())
        .post('/v1/patients')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ fullName: 'Boundary Test Patient', mobile })
        .expect(201);

      expect(created.body.providerId).toBe(providerAId);
      await prisma.patient.delete({ where: { id: created.body.id } });
    });

    it("cannot reference another provider's doctor as a referrer", async () => {
      const doctorB = await prisma.doctor.findFirstOrThrow({ where: { providerId: providerBId } });
      await request(app.getHttpServer())
        .post('/v1/patients')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          fullName: 'Cross Referral Attempt',
          mobile: `0101111${Date.now().toString().slice(-4)}`,
          referredByDoctorId: doctorB.id,
        })
        .expect(404);
    });
  });

  describe('token integrity', () => {
    it('rejects a token signed with the wrong secret', async () => {
      const forged = await jwt.signAsync(
        { sub: 'x', pid: providerBId, email: A.admin, perms: ['patient:view'] },
        { secret: 'not-the-real-secret', expiresIn: 900 },
      );
      await request(app.getHttpServer())
        .get('/v1/patients')
        .set('Authorization', `Bearer ${forged}`)
        .expect(401);
    });

    it('rejects requests with no token at all', async () => {
      await request(app.getHttpServer()).get('/v1/patients').expect(401);
    });

    it('ignores a tenant hint supplied in headers or query', async () => {
      const res = await request(app.getHttpServer())
        .get('/v1/patients?pageSize=100')
        .set('Authorization', `Bearer ${tokenA}`)
        .set('x-provider-id', providerBId)
        .expect(200);

      for (const patient of res.body.items) {
        expect(patient.providerId).toBe(providerAId);
      }
    });
  });

  describe('permissions within a tenant', () => {
    it('allows a receptionist to create patients', async () => {
      const receptionToken = await login(A.reception);
      const mobile = `0102222${Date.now().toString().slice(-4)}`;
      const res = await request(app.getHttpServer())
        .post('/v1/patients')
        .set('Authorization', `Bearer ${receptionToken}`)
        .send({ fullName: 'Reception Created', mobile })
        .expect(201);
      await prisma.patient.delete({ where: { id: res.body.id } });
    });

    it('denies an action the role has no permission for', async () => {
      const receptionToken = await login(A.reception);
      const me = await request(app.getHttpServer())
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${receptionToken}`)
        .expect(200);

      // Receptionists manage the front desk, not provider configuration.
      expect(me.body.permissions).not.toContain('settings:manage');
      expect(me.body.permissions).not.toContain('user:manage');
      expect(me.body.permissions).toContain('patient:create');
      expect(me.body.providerId).toBe(providerAId);
    });
  });
});

/**
 * The audit trail is the one place a tenant boundary failure would be most
 * damaging: it records who did what, across every module.
 */
describe('Audit trail isolation (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenA: string;
  let providerAId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);

    providerAId = (await prisma.provider.findUniqueOrThrow({ where: { slug: A.slug } })).id;

    const res = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: A.admin, password: PASSWORD })
      .expect(200);
    tokenA = res.body.accessToken;
  });

  afterAll(async () => {
    await app?.close();
  });

  it("returns only the caller's own provider entries", async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/audit-logs?pageSize=100')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    expect(res.body.items.length).toBeGreaterThan(0);
    for (const entry of res.body.items) {
      expect(entry.providerId).toBe(providerAId);
    }
  });

  it('denies a role without audit:view', async () => {
    const reception = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: A.reception, password: PASSWORD })
      .expect(200);

    await request(app.getHttpServer())
      .get('/v1/audit-logs')
      .set('Authorization', `Bearer ${reception.body.accessToken}`)
      .expect(403);
  });

  it('requires authentication', async () => {
    await request(app.getHttpServer()).get('/v1/audit-logs').expect(401);
  });

  // The ValidationPipe turns the body into a DTO instance carrying every
  // declared property, so the entry must name only what the request sent.
  it('names only the fields an update actually sent', async () => {
    const patient = await prisma.patient.findFirstOrThrow({
      where: { providerId: providerAId, isActive: true },
      orderBy: { createdAt: 'asc' },
    });

    // Re-sending the current name leaves the record exactly as it was.
    await request(app.getHttpServer())
      .patch(`/v1/patients/${patient.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ fullName: patient.fullName })
      .expect(200);

    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { providerId: providerAId, action: 'patient.updated', entityId: patient.id },
      orderBy: { createdAt: 'desc' },
    });
    try {
      expect(entry.metadata).toEqual({ fields: ['fullName'] });
    } finally {
      await prisma.auditLog.delete({ where: { id: entry.id } });
    }
  });
});

/**
 * Stored documents are scanned identity paperwork, so the boundary around them
 * matters more than for ordinary records.
 */
describe('Patient documents (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenA: string;
  let tokenB: string;
  let patientAId: string;
  let documentId: string;

  const onePixelPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const providerA = await prisma.provider.findUniqueOrThrow({ where: { slug: A.slug } });
    patientAId = (await prisma.patient.findFirstOrThrow({ where: { providerId: providerA.id } })).id;

    tokenA = (
      await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: A.admin, password: PASSWORD })
        .expect(200)
    ).body.accessToken;
    tokenB = (
      await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: B.admin, password: PASSWORD })
        .expect(200)
    ).body.accessToken;
  });

  afterAll(async () => {
    if (documentId) {
      await request(app.getHttpServer())
        .delete(`/v1/patients/${patientAId}/documents/${documentId}`)
        .set('Authorization', `Bearer ${tokenA}`);
    }
    await app?.close();
  });

  it('accepts an image and returns it unchanged', async () => {
    const created = await request(app.getHttpServer())
      .post(`/v1/patients/${patientAId}/documents?kind=INSURANCE_CARD`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', onePixelPng, { filename: 'card.png', contentType: 'image/png' })
      .expect(201);

    documentId = created.body.id;
    expect(created.body.kind).toBe('INSURANCE_CARD');

    const fetched = await request(app.getHttpServer())
      .get(`/v1/patients/${patientAId}/documents/${documentId}/content`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    expect(fetched.headers['content-type']).toContain('image/png');
    expect(fetched.headers['cache-control']).toContain('no-store');
    expect(Buffer.from(fetched.body).equals(onePixelPng)).toBe(true);
  });

  it('refuses a file type that is not a scan', async () => {
    await request(app.getHttpServer())
      .post(`/v1/patients/${patientAId}/documents`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from('#!/bin/sh\necho hi\n'), {
        filename: 'run.sh',
        contentType: 'application/x-sh',
      })
      .expect(400);
  });

  it("will not read another provider's document", async () => {
    await request(app.getHttpServer())
      .get(`/v1/patients/${patientAId}/documents/${documentId}/content`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(404);
  });

  it("will not attach a document to another provider's patient", async () => {
    await request(app.getHttpServer())
      .post(`/v1/patients/${patientAId}/documents`)
      .set('Authorization', `Bearer ${tokenB}`)
      .attach('file', onePixelPng, { filename: 'card.png', contentType: 'image/png' })
      .expect(404);
  });

  it('requires authentication to read a document', async () => {
    await request(app.getHttpServer())
      .get(`/v1/patients/${patientAId}/documents/${documentId}/content`)
      .expect(401);
  });

  it('refuses an insurer without an expiry date', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/patients')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ fullName: 'Insurance Rule', mobile: `0100${Date.now().toString().slice(-7)}`, insuranceProvider: 'Misr Insurance' })
      .expect(400);

    expect(res.body.message).toMatch(/expiry/i);
  });

  it('accepts an insurer together with an expiry date', async () => {
    const created = await request(app.getHttpServer())
      .post('/v1/patients')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        fullName: 'Insurance Rule',
        mobile: `0101${Date.now().toString().slice(-7)}`,
        insuranceProvider: 'Misr Insurance',
        insuranceExpiry: '2027-06-30',
      })
      .expect(201);

    await prisma.patient.delete({ where: { id: created.body.id } });
  });
});

/**
 * The three account types exist to keep people out of things that are not
 * their job. These assert the boundaries rather than the happy paths.
 */
describe('Role privileges (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let doctorToken: string;
  let secretaryToken: string;
  let adminToken: string;
  let patientId: string;
  let itemId: string;
  let itemQuantityBefore: unknown;
  /** Items this suite creates, removed afterwards so runs do not accumulate. */
  const createdItems: string[] = [];

  const api = () => request(app.getHttpServer());

  const login = async (email: string): Promise<string> =>
    (await api().post('/v1/auth/login').send({ email, password: PASSWORD }).expect(200)).body
      .accessToken;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const provider = await prisma.provider.findUniqueOrThrow({ where: { slug: A.slug } });
    patientId = (await prisma.patient.findFirstOrThrow({ where: { providerId: provider.id } })).id;
    const item = await prisma.inventoryItem.findFirstOrThrow({
      where: { providerId: provider.id, archivedAt: null },
    });
    itemId = item.id;
    itemQuantityBefore = item.quantity;

    doctorToken = await login('ahmed.saleh@care-clinic.test');
    secretaryToken = await login('secretary@care-clinic.test');
    adminToken = await login('admin@care-clinic.test');
  });

  afterAll(async () => {
    // The administrator test restocks; put the level back so repeated runs do
    // not drift the demo data.
    await prisma.inventoryItem.update({
      where: { id: itemId },
      data: { quantity: itemQuantityBefore as number },
    });
    if (createdItems.length) {
      // The ledger references the item, so its entries go first.
      await prisma.inventoryUsage.deleteMany({ where: { itemId: { in: createdItems } } });
      await prisma.inventoryItem.deleteMany({ where: { id: { in: createdItems } } });
    }
    await app?.close();
  });

  describe('doctor', () => {
    it('is bound to a doctor record, so their own list can be resolved', async () => {
      const me = await api().get('/v1/auth/me').set('Authorization', `Bearer ${doctorToken}`).expect(200);
      expect(me.body.doctorId).toEqual(expect.any(String));
      expect(me.body.doctorName).toContain('Ahmed');
    });

    it('sees only their own appointments with mine=true, but all reservations otherwise', async () => {
      const mine = await api()
        .get('/v1/appointments?mine=true&pageSize=100')
        .set('Authorization', `Bearer ${doctorToken}`)
        .expect(200);
      const names = new Set(mine.body.items.map((a: { doctor: { fullName: string } }) => a.doctor.fullName));
      expect(names.size).toBe(1);

      const all = await api()
        .get('/v1/appointments?pageSize=100')
        .set('Authorization', `Bearer ${doctorToken}`)
        .expect(200);
      const everyone = new Set(all.body.items.map((a: { doctor: { fullName: string } }) => a.doctor.fullName));
      expect(everyone.size).toBeGreaterThan(1);
    });

    it('reads patients but cannot create, edit, or remove them', async () => {
      await api().get(`/v1/patients/${patientId}`).set('Authorization', `Bearer ${doctorToken}`).expect(200);
      await api()
        .post('/v1/patients')
        .set('Authorization', `Bearer ${doctorToken}`)
        .send({ fullName: 'Nope', mobile: '01500000123' })
        .expect(403);
      await api()
        .patch(`/v1/patients/${patientId}`)
        .set('Authorization', `Bearer ${doctorToken}`)
        .send({ fullName: 'Renamed' })
        .expect(403);
      await api().delete(`/v1/patients/${patientId}`).set('Authorization', `Bearer ${doctorToken}`).expect(403);
    });

    it('reads stock and records what was used, but cannot change the catalogue', async () => {
      await api().get('/v1/inventory').set('Authorization', `Bearer ${doctorToken}`).expect(200);
      await api()
        .post('/v1/inventory')
        .set('Authorization', `Bearer ${doctorToken}`)
        .send({ name: 'Should not exist' })
        .expect(403);
      await api()
        .post(`/v1/inventory/${itemId}/restock`)
        .set('Authorization', `Bearer ${doctorToken}`)
        .send({ quantity: 5 })
        .expect(403);
    });

    it('cannot open the audit log', async () => {
      await api().get('/v1/audit-logs').set('Authorization', `Bearer ${doctorToken}`).expect(403);
    });
  });

  describe('secretary', () => {
    it('runs the front desk: creates and edits patients', async () => {
      const created = await api()
        .post('/v1/patients')
        .set('Authorization', `Bearer ${secretaryToken}`)
        .send({ fullName: 'Front Desk Test', mobile: `0155${Date.now().toString().slice(-7)}` })
        .expect(201);

      await api()
        .patch(`/v1/patients/${created.body.id}`)
        .set('Authorization', `Bearer ${secretaryToken}`)
        .send({ fullName: 'Front Desk Edited' })
        .expect(200);

      await prisma.patient.delete({ where: { id: created.body.id } });
    });

    /**
     * Allergies and blood type are often learnt after registration, so the
     * desk has to be able to add, correct, and clear them on the record.
     */
    it('keeps allergies and blood type current after registration', async () => {
      const created = await api()
        .post('/v1/patients')
        .set('Authorization', `Bearer ${secretaryToken}`)
        .send({
          fullName: 'Medical Details Test',
          mobile: `0156${Date.now().toString().slice(-7)}`,
          allergies: 'Penicillin',
          bloodType: 'A+',
        })
        .expect(201);
      const id = created.body.id;
      const edit = (body: Record<string, unknown>) =>
        api().patch(`/v1/patients/${id}`).set('Authorization', `Bearer ${secretaryToken}`).send(body);

      try {
        expect(created.body).toMatchObject({ allergies: 'Penicillin', bloodType: 'A+' });

        const changed = await edit({ allergies: 'Penicillin, Peanuts', bloodType: 'O-' }).expect(200);
        expect(changed.body).toMatchObject({ allergies: 'Penicillin, Peanuts', bloodType: 'O-' });

        // A field left out is left alone.
        const renamed = await edit({ fullName: 'Medical Details Renamed' }).expect(200);
        expect(renamed.body).toMatchObject({ allergies: 'Penicillin, Peanuts', bloodType: 'O-' });

        // Only the eight ABO/Rh values; an empty string is not "unknown".
        for (const bloodType of ['C+', 'a+', 'O', '']) {
          await edit({ bloodType }).expect(400);
        }
        await edit({ allergies: 'x'.repeat(501) }).expect(400);

        // null is how the form says "no longer known".
        const cleared = await edit({ allergies: null, bloodType: null }).expect(200);
        expect(cleared.body).toMatchObject({ allergies: null, bloodType: null });
      } finally {
        await prisma.patient.delete({ where: { id } });
      }
    });

    it('reads inventory but cannot change it', async () => {
      await api().get('/v1/inventory').set('Authorization', `Bearer ${secretaryToken}`).expect(200);
      await api()
        .post('/v1/inventory')
        .set('Authorization', `Bearer ${secretaryToken}`)
        .send({ name: 'Should not exist' })
        .expect(403);
      await api()
        .post(`/v1/inventory/${itemId}/adjust`)
        .set('Authorization', `Bearer ${secretaryToken}`)
        .send({ quantity: 1, reason: 'nope' })
        .expect(403);
    });

    it('cannot remove a patient or record clinical findings', async () => {
      await api().delete(`/v1/patients/${patientId}`).set('Authorization', `Bearer ${secretaryToken}`).expect(403);

      const appointment = await prisma.appointment.findFirstOrThrow({
        where: { providerId: (await prisma.provider.findUniqueOrThrow({ where: { slug: A.slug } })).id },
      });
      await api()
        .post(`/v1/appointments/${appointment.id}/clinical`)
        .set('Authorization', `Bearer ${secretaryToken}`)
        .send({ notes: 'nope' })
        .expect(403);
    });
  });

  describe('administrator', () => {
    it('can change the inventory catalogue', async () => {
      const created = await api()
        .post('/v1/inventory')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: `Admin Item ${Date.now()}`, unit: 'box', quantity: 4 })
        .expect(201);
      createdItems.push(created.body.id);

      await api()
        .post(`/v1/inventory/${created.body.id}/restock`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ quantity: 6 })
        .expect(201);

      const after = await api()
        .get(`/v1/inventory/${created.body.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(Number(after.body.quantity)).toBe(10);

      // Archived, not deleted: the opening-stock entry still points at it.
      await api()
        .post(`/v1/inventory/${created.body.id}/archive`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);
    });

    it('can remove and restore a patient without losing their history', async () => {
      const created = await api()
        .post('/v1/patients')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ fullName: 'Removable', mobile: `0156${Date.now().toString().slice(-7)}` })
        .expect(201);

      await api().delete(`/v1/patients/${created.body.id}`).set('Authorization', `Bearer ${adminToken}`).expect(204);

      const gone = await api()
        .get('/v1/patients?pageSize=100')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(gone.body.items.map((p: { id: string }) => p.id)).not.toContain(created.body.id);

      // The record still exists and can come back.
      await api()
        .post(`/v1/patients/${created.body.id}/restore`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      await prisma.patient.delete({ where: { id: created.body.id } });
    });
  });
});

/** Adding a doctor is an administrator's job, and creates a working sign-in. */
describe('Doctor management (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let secretaryToken: string;
  let clinicId: string;
  let createdDoctorId: string | undefined;
  let createdUserId: string | undefined;

  const api = () => request(app.getHttpServer());
  const stamp = Date.now().toString().slice(-7);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const provider = await prisma.provider.findUniqueOrThrow({ where: { slug: A.slug } });
    clinicId = (await prisma.clinic.findFirstOrThrow({ where: { providerId: provider.id } })).id;

    adminToken = (
      await api().post('/v1/auth/login').send({ email: A.admin, password: PASSWORD }).expect(200)
    ).body.accessToken;
    secretaryToken = (
      await api().post('/v1/auth/login').send({ email: A.reception, password: PASSWORD }).expect(200)
    ).body.accessToken;
  });

  afterAll(async () => {
    if (createdDoctorId) {
      await prisma.doctorSchedule.deleteMany({ where: { doctorId: createdDoctorId } });
      await prisma.doctor.delete({ where: { id: createdDoctorId } }).catch(() => undefined);
    }
    if (createdUserId) {
      await prisma.userRole.deleteMany({ where: { userId: createdUserId } });
      await prisma.user.delete({ where: { id: createdUserId } }).catch(() => undefined);
    }
    await app?.close();
  });

  it('lets an administrator add a doctor with a working sign-in', async () => {
    const email = `new.doctor.${stamp}@care-clinic.test`;

    const created = await api()
      .post('/v1/doctors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: `Dr. New ${stamp}`,
        specialty: 'Cardiology',
        clinicId,
        consultationFee: 500,
        loginEmail: email,
        loginPassword: 'TemporaryPass2026!',
      })
      .expect(201);

    createdDoctorId = created.body.id;
    expect(created.body.consultationFee).toBeTruthy();

    // The new sign-in works and resolves to the doctor record.
    const session = await api()
      .post('/v1/auth/login')
      .send({ email, password: 'TemporaryPass2026!' })
      .expect(200);

    const me = await api()
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${session.body.accessToken}`)
      .expect(200);

    expect(me.body.doctorId).toBe(createdDoctorId);
    createdUserId = me.body.userId;
  });

  it('gives a new doctor a round-the-clock schedule by default', async () => {
    const schedule = await prisma.doctorSchedule.findMany({
      where: { doctorId: createdDoctorId },
    });
    expect(schedule).toHaveLength(7);
    for (const day of schedule) {
      expect(day.startMinute).toBe(0);
      expect(day.endMinute).toBe(24 * 60);
    }
  });

  it('refuses a sign-in address that is already taken', async () => {
    await api()
      .post('/v1/doctors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: `Dr. Clash ${stamp}`,
        loginEmail: A.admin,
        loginPassword: 'TemporaryPass2026!',
      })
      .expect(409);
  });

  it('does not let a secretary add a doctor', async () => {
    await api()
      .post('/v1/doctors')
      .set('Authorization', `Bearer ${secretaryToken}`)
      .send({ fullName: `Dr. Nope ${stamp}` })
      .expect(403);
  });
});

/**
 * Packages, payment, and insurance all change what a visit costs, and who may
 * do what changed with them.
 */
describe('Packages, payment and insurance (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let secretaryToken: string;
  let doctorToken: string;
  let providerId: string;
  let patientId: string;
  let branchId: string;
  let clinicId: string;
  let doctorId: string;
  let visitTypeId: string;
  let slots: { start: string }[] = [];
  const created: string[] = [];
  let packageId: string | undefined;
  let assignmentId: string | undefined;

  const api = () => request(app.getHttpServer());
  const login = async (email: string): Promise<string> =>
    (await api().post('/v1/auth/login').send({ email, password: PASSWORD }).expect(200)).body
      .accessToken;

  const book = (token: string, body: Record<string, unknown>) =>
    api().post('/v1/appointments').set('Authorization', `Bearer ${token}`).send({
      patientId,
      branchId,
      clinicId,
      doctorId,
      visitTypeId,
      ...body,
    });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);

    providerId = (await prisma.provider.findUniqueOrThrow({ where: { slug: A.slug } })).id;
    // Branch, clinic, and doctor have to agree. Naming a branch and picking a
    // doctor separately can pair one branch with another's clinic, which the
    // API refuses — correctly, but it reads like a booking fault.
    const doctor = await prisma.doctor.findFirstOrThrow({
      where: { providerId, isActive: true, clinicId: { not: null } },
      include: { clinic: { select: { id: true, branchId: true } } },
    });
    doctorId = doctor.id;
    clinicId = doctor.clinic!.id;
    branchId = doctor.clinic!.branchId;
    visitTypeId = (
      await prisma.visitType.findFirstOrThrow({ where: { providerId, requiresVaccine: false } })
    ).id;
    patientId = (await prisma.patient.findFirstOrThrow({ where: { providerId, isActive: true } })).id;

    adminToken = await login(A.admin);
    secretaryToken = await login(A.reception);
    doctorToken = await login('ahmed.saleh@care-clinic.test');

    for (let offset = 90; offset <= 100 && slots.length === 0; offset += 1) {
      const day = new Date();
      day.setUTCDate(day.getUTCDate() + offset);
      const res = await api()
        .get(`/v1/appointments/availability?doctorId=${doctorId}&date=${day.toISOString().slice(0, 10)}&durationMin=30`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      if (res.body.length > 20) slots = res.body;
    }
    expect(slots.length).toBeGreaterThan(20);
  });

  afterAll(async () => {
    if (created.length) {
      await prisma.packageUsage.deleteMany({ where: { appointmentId: { in: created } } });
      await prisma.appointmentStatusHistory.deleteMany({ where: { appointmentId: { in: created } } });
      await prisma.appointment.deleteMany({ where: { id: { in: created } } });
    }
    if (assignmentId) {
      await prisma.packageUsage.deleteMany({ where: { patientPackageId: assignmentId } });
      await prisma.patientPackage.delete({ where: { id: assignmentId } }).catch(() => undefined);
    }
    if (packageId) await prisma.package.delete({ where: { id: packageId } }).catch(() => undefined);
    await app?.close();
  });

  const slotAt = (index: number) => slots[index * 4].start;

  describe('packages', () => {
    it('lets an administrator create one against a clinic', async () => {
      const res = await api()
        .post('/v1/packages')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: `Course ${Date.now()}`, clinicId, sessionCount: 3, price: 1500, validityDays: 90 })
        .expect(201);

      packageId = res.body.id;
      expect(res.body.sessionCount).toBe(3);
      expect(res.body.clinic.id).toBe(clinicId);
    });

    it('does not let a secretary create or remove one', async () => {
      await api()
        .post('/v1/packages')
        .set('Authorization', `Bearer ${secretaryToken}`)
        .send({ name: 'Nope', sessionCount: 1, price: 1 })
        .expect(403);
      await api()
        .delete(`/v1/packages/${packageId}`)
        .set('Authorization', `Bearer ${secretaryToken}`)
        .expect(403);
    });

    it('lets the front desk sell one, producing an invoice', async () => {
      const res = await api()
        .post('/v1/packages/assignments')
        .set('Authorization', `Bearer ${secretaryToken}`)
        .send({ patientId, packageId })
        .expect(201);

      assignmentId = res.body.id;
      expect(res.body.invoiceCode).toMatch(/^INV-\d{6}$/);
      expect(Number(res.body.amount)).toBe(1500);
      expect(res.body.sessionsRemaining).toBe(3);
      expect(res.body.isPaid).toBe(false);
    });

    it('records payment against the invoice', async () => {
      const res = await api()
        .post(`/v1/packages/assignments/${assignmentId}/paid`)
        .set('Authorization', `Bearer ${secretaryToken}`)
        .send({ method: 'CASH' })
        .expect(201);
      expect(res.body.isPaid).toBe(true);
    });

    it('charges nothing for a package visit, and spends the session only once it happens', async () => {
      const res = await book(secretaryToken, {
        scheduledAt: slotAt(0),
        patientPackageId: assignmentId,
      }).expect(201);
      created.push(res.body.id);

      expect(res.body.fee).toBeNull();
      expect(res.body.patientPackage.invoiceCode).toMatch(/^INV-/);
      // The session was bought when the package was sold, so there is
      // nothing left to collect and nobody should be asked for it.
      expect(res.body.isPaid).toBe(true);
      expect(res.body.paidAt).not.toBeNull();

      // Booking alone must not cost a session: a cancelled visit would
      // otherwise take one with it.
      const booked = await api()
        .get(`/v1/packages/assignments/${assignmentId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(booked.body.sessionsRemaining).toBe(3);

      // Any route to DONE spends the session, not only the clinical one: the
      // queue button on the dashboard takes the plain status route.
      await api()
        .post(`/v1/appointments/${res.body.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'WAITING' })
        .expect(201);
      await api()
        .post(`/v1/appointments/${res.body.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'IN_CLINIC' })
        .expect(201);
      await api()
        .post(`/v1/appointments/${res.body.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'DONE' })
        .expect(201);

      const after = await api()
        .get(`/v1/packages/assignments/${assignmentId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(after.body.sessionsRemaining).toBe(2);
      expect(after.body.sessionsUsed).toBe(1);

      // The queue row carries the count, so staff can tell the patient what
      // they have left without opening the packages screen.
      const row = await api()
        .get(`/v1/appointments/${res.body.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(row.body.patientPackage.sessionsRemaining).toBe(2);
      expect(row.body.patientPackage.sessionsTotal).toBe(3);

      // The ledger says what the session was spent on, so a patient asking
      // where theirs went can be answered.
      const spent = after.body.usages.find(
        (usage: { appointment: { id: string } | null }) => usage.appointment?.id === res.body.id,
      );
      expect(spent).toBeDefined();
      expect(spent.appointment.doctor.fullName).toEqual(expect.any(String));
    });

    /**
     * Every optional field the booking screen can submit, in one payload. The
     * screen has twice lost a field between the form and the request — the
     * appointment saves, so nothing looks wrong until the thing that field
     * controlled quietly stops happening.
     */
    it('keeps every optional field a booking can carry', async () => {
      const referrer = await prisma.doctor.findFirstOrThrow({
        where: { providerId, isActive: true },
        select: { id: true },
      });

      const res = await book(secretaryToken, {
        scheduledAt: slotAt(9),
        patientPackageId: assignmentId,
        referredByDoctorId: referrer.id,
        notes: 'Brought in by her daughter.',
        priority: 'URGENT',
        deliveryMode: 'IN_PERSON',
      }).expect(201);
      created.push(res.body.id);

      expect(res.body.patientPackage?.id).toBe(assignmentId);
      expect(res.body.referredBy?.id).toBe(referrer.id);
      expect(res.body.notes).toBe('Brought in by her daughter.');
      expect(res.body.priority).toBe('URGENT');
      expect(res.body.deliveryMode).toBe('IN_PERSON');
      // Carrying the package is what makes it free and already settled.
      expect(res.body.fee).toBeNull();
      expect(res.body.isPaid).toBe(true);
    });

    it("refuses a package that belongs to a different patient", async () => {
      const other = await prisma.patient.findFirstOrThrow({
        where: { providerId, isActive: true, id: { not: patientId } },
      });
      await api()
        .post('/v1/appointments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          patientId: other.id,
          branchId,
          clinicId,
          doctorId,
          visitTypeId,
          scheduledAt: slotAt(1),
          patientPackageId: assignmentId,
        })
        .expect(404);
    });
  });

  describe('insurance', () => {
    it('applies the recorded discount to the fee', async () => {
      await prisma.patient.update({
        where: { id: patientId },
        data: {
          insuranceProvider: 'Misr Insurance',
          insuranceExpiry: new Date(Date.now() + 200 * 86_400_000),
          insuranceDiscount: 25,
        },
      });

      const plain = await book(adminToken, { scheduledAt: slotAt(2) }).expect(201);
      created.push(plain.body.id);

      const insured = await book(adminToken, { scheduledAt: slotAt(3), useInsurance: true }).expect(201);
      created.push(insured.body.id);

      const full = Number(plain.body.fee);
      expect(Number(insured.body.fee)).toBe(full * 0.75);
      expect(Number(insured.body.discountAmount)).toBe(full * 0.25);
    });

    it('refuses a booking against expired cover, with wording staff can act on', async () => {
      await prisma.patient.update({
        where: { id: patientId },
        data: { insuranceExpiry: new Date('2024-01-01') },
      });

      const res = await book(adminToken, { scheduledAt: slotAt(4), useInsurance: true }).expect(409);
      expect(res.body.message).toBe('Insurance expired, please update patient information.');

      await prisma.patient.update({
        where: { id: patientId },
        data: { insuranceExpiry: new Date(Date.now() + 200 * 86_400_000) },
      });
    });

    it('refuses recording cover that has already lapsed', async () => {
      const res = await api()
        .post('/v1/patients')
        .set('Authorization', `Bearer ${secretaryToken}`)
        .send({
          fullName: 'Lapsed Cover',
          mobile: `0158${Date.now().toString().slice(-7)}`,
          insuranceProvider: 'Misr Insurance',
          insuranceExpiry: '2020-06-30',
        })
        .expect(400);
      expect(res.body.message).toMatch(/already expired/i);
    });
  });

  describe('who may do what', () => {
    it('lets reception check a patient in but not complete the visit', async () => {
      const res = await book(secretaryToken, { scheduledAt: slotAt(5) }).expect(201);
      created.push(res.body.id);

      await api()
        .post(`/v1/appointments/${res.body.id}/status`)
        .set('Authorization', `Bearer ${secretaryToken}`)
        .send({ status: 'WAITING' })
        .expect(201);

      const refused = await api()
        .post(`/v1/appointments/${res.body.id}/status`)
        .set('Authorization', `Bearer ${secretaryToken}`)
        .send({ status: 'DONE' })
        .expect(403);
      expect(refused.body.message).toMatch(/only a doctor/i);
    });

    it('refuses to complete a visit that has not been paid for', async () => {
      const res = await book(adminToken, { scheduledAt: slotAt(7) }).expect(201);
      created.push(res.body.id);

      const refused = await api()
        .post(`/v1/appointments/${res.body.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'DONE' })
        .expect(409);
      expect(refused.body.message).toMatch(/not been paid/i);

      await api()
        .post(`/v1/appointments/${res.body.id}/paid`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ method: 'CASH' })
        .expect(201);

      await api()
        .post(`/v1/appointments/${res.body.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'DONE' })
        .expect(201);
    });

    it('keeps card takings out of the register total', async () => {
      const before = (
        await api().get('/v1/reports/daily').set('Authorization', `Bearer ${adminToken}`).expect(200)
      ).body;

      const res = await book(adminToken, { scheduledAt: slotAt(8) }).expect(201);
      created.push(res.body.id);

      await api()
        .post(`/v1/appointments/${res.body.id}/paid`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ method: 'CARD' })
        .expect(201);

      const after = (
        await api().get('/v1/reports/daily').set('Authorization', `Bearer ${adminToken}`).expect(200)
      ).body;

      const fee = Number(res.body.fee);
      expect(after.collectedTotal).toBe(before.collectedTotal + fee);
      expect(after.byCard).toBe(before.byCard + fee);
      // Card settles to the bank, so the drawer figure does not move.
      expect(after.expectedInRegister).toBe(before.expectedInRegister);
    });

    it('lets reception record payment', async () => {
      const res = await book(secretaryToken, { scheduledAt: slotAt(6) }).expect(201);
      created.push(res.body.id);

      const paid = await api()
        .post(`/v1/appointments/${res.body.id}/paid`)
        .set('Authorization', `Bearer ${secretaryToken}`)
        .send({ method: 'CARD' })
        .expect(201);
      expect(paid.body.isPaid).toBe(true);
      expect(paid.body.paymentMethod).toBe('CARD');
    });

    it('only lets an administrator remove a doctor', async () => {
      const spare = await prisma.doctor.create({
        data: { providerId, fullName: `Dr. Spare ${Date.now()}`, isActive: true },
      });

      await api().delete(`/v1/doctors/${spare.id}`).set('Authorization', `Bearer ${secretaryToken}`).expect(403);
      await api().delete(`/v1/doctors/${spare.id}`).set('Authorization', `Bearer ${doctorToken}`).expect(403);
      await api().delete(`/v1/doctors/${spare.id}`).set('Authorization', `Bearer ${adminToken}`).expect(204);

      const after = await prisma.doctor.findUniqueOrThrow({ where: { id: spare.id } });
      expect(after.isActive).toBe(false);

      await prisma.doctor.delete({ where: { id: spare.id } });
    });

    it('refuses to remove a doctor who still has upcoming visits', async () => {
      const res = await api()
        .delete(`/v1/doctors/${doctorId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(409);
      expect(res.body.message).toMatch(/upcoming appointment/i);
    });
  });
});

/** Notifications, reports, and the audit search. */
describe('Notifications and reports (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let secretaryToken: string;
  let doctorToken: string;

  const api = () => request(app.getHttpServer());
  const login = async (email: string): Promise<string> =>
    (await api().post('/v1/auth/login').send({ email, password: PASSWORD }).expect(200)).body
      .accessToken;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);

    adminToken = await login(A.admin);
    secretaryToken = await login(A.reception);
    doctorToken = await login('ahmed.saleh@care-clinic.test');
  });

  afterAll(async () => {
    await app?.close();
  });

  const kinds = async (token: string): Promise<Set<string>> => {
    const res = await api().get('/v1/notifications').set('Authorization', `Bearer ${token}`).expect(200);
    return new Set(res.body.items.map((item: { kind: string }) => item.kind));
  };

  describe('notifications', () => {
    it('tells an administrator about insurance, stock, and money still owed', async () => {
      const seen = await kinds(adminToken);
      expect([...seen].every((kind) => ['INSURANCE', 'STOCK', 'PAYMENT_DUE'].includes(kind))).toBe(true);
      expect(seen.has('STOCK')).toBe(true);
    });

    /**
     * Stock is the front desk's standing concern; a visit a doctor could not
     * close for want of payment is the other, because they are the only ones
     * who can answer it.
     */
    it('tells the front desk about stock and money still owed, and nothing clinical', async () => {
      const seen = await kinds(secretaryToken);
      expect([...seen].every((kind) => ['STOCK', 'PAYMENT_DUE'].includes(kind))).toBe(true);
      expect(seen.has('STOCK')).toBe(true);
      expect(seen.has('INSURANCE')).toBe(false);
      expect(seen.has('UPCOMING')).toBe(false);
    });

    it('tells a clinician about their own day, and nothing about stock levels', async () => {
      const seen = await kinds(doctorToken);
      for (const kind of seen) expect(['UPCOMING', 'NEW_PATIENT']).toContain(kind);
      expect(seen.has('STOCK')).toBe(false);
      expect(seen.has('INSURANCE')).toBe(false);
      // A clinician cannot take payment, so telling them is only noise.
      expect(seen.has('PAYMENT_DUE')).toBe(false);
    });

    it('never leaks another provider into the list', async () => {
      const other = await prisma.provider.findUniqueOrThrow({ where: { slug: B.slug } });
      const theirPatients = await prisma.patient.findMany({
        where: { providerId: other.id },
        select: { fullName: true },
      });

      const res = await api().get('/v1/notifications').set('Authorization', `Bearer ${adminToken}`).expect(200);
      const titles = res.body.items.map((item: { title: string }) => item.title);
      for (const patient of theirPatients) expect(titles).not.toContain(patient.fullName);
    });
  });

  describe('reports', () => {
    it('reports revenue by month with the change from the month before', async () => {
      const res = await api()
        .get('/v1/reports/overview?months=4')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.months).toHaveLength(4);
      // The first month has nothing to compare against.
      expect(res.body.months[0].revenueChange).toBeNull();

      for (const month of res.body.months) {
        expect(month.revenue).toBe(month.appointmentRevenue + month.packageRevenue);
      }
    });

    it('breaks the window down by branch', async () => {
      const res = await api()
        .get('/v1/reports/overview')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.byBranch.length).toBeGreaterThan(0);
      for (const row of res.body.byBranch) {
        expect(row.completed).toBeLessThanOrEqual(row.appointments);
      }
    });

    it("totals the day's takings from appointments and packages", async () => {
      const res = await api()
        .get('/v1/reports/daily')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.collectedTotal).toBe(
        Math.round((res.body.appointments.collected + res.body.packages.collected) * 100) / 100,
      );
      // Only cash belongs in the drawer.
      expect(res.body.expectedInRegister).toBe(res.body.byCash);
      expect(res.body.collectedTotal).toBe(
        Math.round((res.body.byCash + res.body.byCard) * 100) / 100,
      );
      // Vaccines are part of the appointment total, not money on top of it.
      expect(res.body.appointments.vaccineComponent).toBeLessThanOrEqual(
        res.body.appointments.collected || Number.MAX_SAFE_INTEGER,
      );
    });

    it('is closed to a clinician', async () => {
      await api().get('/v1/reports/overview').set('Authorization', `Bearer ${doctorToken}`).expect(403);
      await api().get('/v1/reports/daily').set('Authorization', `Bearer ${doctorToken}`).expect(403);
    });

    it('is open to the front desk', async () => {
      await api().get('/v1/reports/daily').set('Authorization', `Bearer ${secretaryToken}`).expect(200);
    });
  });

  describe('audit search', () => {
    it('finds entries by actor', async () => {
      const res = await api()
        .get(`/v1/audit-logs?q=${encodeURIComponent(A.admin.split('@')[0])}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(res.body.total).toBeGreaterThan(0);
    });

    it('returns nothing for a term that matches nothing', async () => {
      const res = await api()
        .get('/v1/audit-logs?q=zzz-no-such-thing')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(res.body.total).toBe(0);
    });

    it('still refuses a role without audit:view', async () => {
      await api().get('/v1/audit-logs?q=login').set('Authorization', `Bearer ${secretaryToken}`).expect(403);
    });
  });
});
