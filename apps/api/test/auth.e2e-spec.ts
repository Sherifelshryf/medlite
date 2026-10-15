/** Authentication behaviour: credentials, token rotation, and administrator-set passwords. */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getOptionsToken } from '@nestjs/throttler';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { applyGlobalPrefix } from '../src/common/global-prefix';
import { PrismaService } from '../src/prisma/prisma.service';

const EMAIL = 'admin@care-clinic.test';
const PASSWORD = 'MedLite2026!';

describe('Authentication (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    applyGlobalPrefix(app);
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('reports health without authentication', async () => {
    const res = await request(app.getHttpServer()).get('/v1/health').expect(200);
    expect(res.body.database).toBe('up');
  });

  it('answers the bare domain with a pointer, not a 404', async () => {
    const res = await request(app.getHttpServer()).get('/').expect(200);
    expect(res.body).toEqual({ service: 'medlite-api', api: '/v1', health: '/v1/health' });
    // Only GET / is outside the prefix; everything else still needs /v1.
    await request(app.getHttpServer()).get('/health').expect(404);
  });

  it('issues tokens for valid credentials', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200);

    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.refreshToken).toEqual(expect.any(String));
    expect(res.body.expiresIn).toBeGreaterThan(0);
  });

  it('rejects a wrong password', async () => {
    await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: EMAIL, password: 'wrong-password-entirely' })
      .expect(401);
  });

  it('gives the same answer for an unknown address as for a wrong password', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: 'nobody@care-clinic.test', password: PASSWORD })
      .expect(401);
    expect(res.body.message).toBe('Invalid email or password');
  });

  it('never stores the password in plaintext', async () => {
    const user = await prisma.user.findFirstOrThrow({ where: { email: EMAIL } });
    expect(user.passwordHash).not.toContain(PASSWORD);
    expect(user.passwordHash.startsWith('$argon2id$')).toBe(true);
  });

  it('rotates the refresh token and refuses to reuse the old one', async () => {
    const login = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200);

    const first = login.body.refreshToken;

    const refreshed = await request(app.getHttpServer())
      .post('/v1/auth/refresh')
      .send({ refreshToken: first })
      .expect(200);

    expect(refreshed.body.refreshToken).not.toBe(first);

    // The consumed token must be dead.
    await request(app.getHttpServer())
      .post('/v1/auth/refresh')
      .send({ refreshToken: first })
      .expect(401);
  });

  it('stores refresh tokens hashed, not in the clear', async () => {
    const login = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200);

    const stored = await prisma.refreshToken.findFirst({
      where: { tokenHash: login.body.refreshToken },
    });
    expect(stored).toBeNull();
  });

  it('invalidates a refresh token on logout', async () => {
    const login = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200);

    await request(app.getHttpServer())
      .post('/v1/auth/logout')
      .send({ refreshToken: login.body.refreshToken })
      .expect(204);

    await request(app.getHttpServer())
      .post('/v1/auth/refresh')
      .send({ refreshToken: login.body.refreshToken })
      .expect(401);
  });

  /**
   * Passwords change only through an administrator, so there is no
   * self-service reset to request or confirm.
   */
  it('offers no self-service password reset', async () => {
    await request(app.getHttpServer())
      .post('/v1/auth/password-reset/request')
      .send({ email: EMAIL })
      .expect(404);
    await request(app.getHttpServer())
      .post('/v1/auth/password-reset/confirm')
      .send({ token: 'x'.repeat(64), password: 'Whatever-Passw0rd' })
      .expect(404);
  });

  it('writes an audit log entry for a login', async () => {
    const before = await prisma.auditLog.count({ where: { action: 'auth.login' } });
    await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200);
    const after = await prisma.auditLog.count({ where: { action: 'auth.login' } });
    expect(after).toBeGreaterThan(before);
  });

  /**
   * Regression: this module once registered a second named throttler for the
   * auth routes. Every named throttler in this library applies to every route,
   * so the whole API was silently capped at the login rate. Auth endpoints
   * must override the single global limiter, not add another one.
   */
  it('registers exactly one global rate limiter', async () => {
    const throttlers = app.get<{ name?: string }[]>(getOptionsToken());
    expect(throttlers).toHaveLength(1);
    expect(throttlers[0].name).toBe('default');
  });

  it('does not throttle a signed-in session doing ordinary work', async () => {
    const session = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200);

    for (let i = 0; i < 25; i += 1) {
      await request(app.getHttpServer())
        .get('/v1/patients?pageSize=1')
        .set('Authorization', `Bearer ${session.body.accessToken}`)
        .expect(200);
    }
  });
});

/**
 * Only an administrator sets passwords, for anyone on their provider's staff
 * including themselves. Nobody else can, not even for their own account.
 */
describe('Administrator-set passwords (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const NEW_PASSWORD = 'Fresh-Passw0rd-2026';

  /** Hashes before the suite, written back afterwards so reruns sign in. */
  const saved = new Map<string, string>();

  const api = () => request(app.getHttpServer());
  const login = (email: string, password = PASSWORD) =>
    api().post('/v1/auth/login').send({ email, password });
  const tokensFor = async (email: string) => (await login(email).expect(200)).body;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    applyGlobalPrefix(app);
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);

    for (const email of ['secretary@care-clinic.test', EMAIL]) {
      const user = await prisma.user.findFirstOrThrow({ where: { email } });
      saved.set(user.id, user.passwordHash);
    }
  });

  afterAll(async () => {
    for (const [id, passwordHash] of saved) {
      await prisma.user.update({ where: { id }, data: { passwordHash } });
    }
    await app?.close();
  });

  const userId = async (email: string) => (await prisma.user.findFirstOrThrow({ where: { email } })).id;

  it('lists only the administrator’s own staff, without password hashes', async () => {
    const { accessToken } = await tokensFor(EMAIL);
    const res = await api().get('/v1/users').set('Authorization', `Bearer ${accessToken}`).expect(200);

    const emails = res.body.map((u: { email: string }) => u.email);
    expect(emails).toContain('secretary@care-clinic.test');
    expect(emails.every((email: string) => email.endsWith('@care-clinic.test'))).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    expect(res.body.find((u: { email: string }) => u.email === EMAIL).roles[0].key).toBe('provider_admin');
  });

  it('refuses everyone but an administrator, even for their own account', async () => {
    for (const email of ['secretary@care-clinic.test', 'ahmed.saleh@care-clinic.test']) {
      const { accessToken } = await tokensFor(email);
      await api().get('/v1/users').set('Authorization', `Bearer ${accessToken}`).expect(403);
      await api()
        .post(`/v1/users/${await userId(email)}/password`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ password: NEW_PASSWORD })
        .expect(403);
    }
  });

  it('sets a staff password, retires the old one, and ends their sessions', async () => {
    const secretary = 'secretary@care-clinic.test';
    const before = await tokensFor(secretary);
    const { accessToken } = await tokensFor(EMAIL);

    await api()
      .post(`/v1/users/${await userId(secretary)}/password`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ password: NEW_PASSWORD })
      .expect(204);

    await login(secretary).expect(401);
    await login(secretary, NEW_PASSWORD).expect(200);
    // The session opened with the old password cannot be renewed.
    await api().post('/v1/auth/refresh').send({ refreshToken: before.refreshToken }).expect(401);

    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'user.password_set', entityId: await userId(secretary) },
      orderBy: { createdAt: 'desc' },
    });
    expect(JSON.stringify(entry)).not.toContain(NEW_PASSWORD);
  });

  it('lets an administrator set their own', async () => {
    const { accessToken } = await tokensFor(EMAIL);
    await api()
      .post(`/v1/users/${await userId(EMAIL)}/password`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ password: NEW_PASSWORD })
      .expect(204);
    await login(EMAIL, NEW_PASSWORD).expect(200);

    // Put it back for the tests below, which sign in with the seeded password.
    await prisma.user.update({ where: { id: await userId(EMAIL) }, data: { passwordHash: saved.get(await userId(EMAIL))! } });
  });

  it('refuses a short password', async () => {
    const { accessToken } = await tokensFor(EMAIL);
    const res = await api()
      .post(`/v1/users/${await userId('secretary@care-clinic.test')}/password`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ password: 'short' })
      .expect(400);
    expect(JSON.stringify(res.body.message)).toMatch(/at least 12/);
  });

  it('cannot reach another provider’s staff', async () => {
    const { accessToken } = await tokensFor('admin@nile-medical.test');
    await api()
      .post(`/v1/users/${await userId('secretary@care-clinic.test')}/password`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ password: NEW_PASSWORD })
      .expect(404);
  });
});
