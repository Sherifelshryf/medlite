/** Authentication behaviour: credentials, token rotation, and reset flow. */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const EMAIL = 'admin@care-clinic.test';
const PASSWORD = 'NabtaDemo!2026';

describe('Authentication (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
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

  it('does not reveal whether an address exists when resetting', async () => {
    const known = await request(app.getHttpServer())
      .post('/v1/auth/password-reset/request')
      .send({ email: EMAIL })
      .expect(202);

    const unknown = await request(app.getHttpServer())
      .post('/v1/auth/password-reset/request')
      .send({ email: 'ghost@care-clinic.test' })
      .expect(202);

    expect(known.body.message).toBe(unknown.body.message);
  });

  it('completes a password reset and revokes existing sessions', async () => {
    const session = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200);

    const requested = await request(app.getHttpServer())
      .post('/v1/auth/password-reset/request')
      .send({ email: EMAIL })
      .expect(202);

    const token = requested.body.resetToken as string;
    expect(token).toEqual(expect.any(String));

    const newPassword = 'TemporaryReset!2026';
    await request(app.getHttpServer())
      .post('/v1/auth/password-reset/confirm')
      .send({ token, password: newPassword })
      .expect(204);

    // Old sessions are gone.
    await request(app.getHttpServer())
      .post('/v1/auth/refresh')
      .send({ refreshToken: session.body.refreshToken })
      .expect(401);

    // The reset token is single-use.
    await request(app.getHttpServer())
      .post('/v1/auth/password-reset/confirm')
      .send({ token, password: 'AnotherAttempt!2026' })
      .expect(401);

    await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: EMAIL, password: newPassword })
      .expect(200);

    // Restore the seeded password so the suite is re-runnable.
    const restore = await request(app.getHttpServer())
      .post('/v1/auth/password-reset/request')
      .send({ email: EMAIL })
      .expect(202);
    await request(app.getHttpServer())
      .post('/v1/auth/password-reset/confirm')
      .send({ token: restore.body.resetToken, password: PASSWORD })
      .expect(204);
  });

  it('rejects a weak password on reset', async () => {
    const requested = await request(app.getHttpServer())
      .post('/v1/auth/password-reset/request')
      .send({ email: EMAIL })
      .expect(202);

    await request(app.getHttpServer())
      .post('/v1/auth/password-reset/confirm')
      .send({ token: requested.body.resetToken, password: 'short' })
      .expect(400);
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
});
