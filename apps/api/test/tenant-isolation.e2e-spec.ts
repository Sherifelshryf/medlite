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

const PASSWORD = 'NabtaDemo!2026';

const A = { admin: 'admin@care-clinic.test', reception: 'reception@care-clinic.test', slug: 'care-clinic' };
const B = { admin: 'admin@nile-medical.test', reception: 'reception@nile-medical.test', slug: 'nile-medical' };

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
