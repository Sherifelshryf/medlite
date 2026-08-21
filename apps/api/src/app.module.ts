import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppointmentsModule } from './appointments/appointments.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { ScopedThrottlerGuard } from './common/guards/scoped-throttler.guard';
import { throttleLimits } from './common/throttle.config';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { DoctorsModule } from './doctors/doctors.module';
import { DocumentsModule } from './documents/documents.module';
import { HealthModule } from './health/health.module';
import { InventoryModule } from './inventory/inventory.module';
import { PatientsModule } from './patients/patients.module';
import { PrismaModule } from './prisma/prisma.module';
import { ReferenceModule } from './reference/reference.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Limits are env-tunable so the e2e suite can log in repeatedly without
    // tripping the production-strength auth limiter.
    ThrottlerModule.forRoot([
      { name: 'default', ttl: 60_000, limit: throttleLimits.default() },
      { name: 'auth', ttl: 60_000, limit: throttleLimits.login() },
    ]),
    JwtModule.register({ global: true }),
    PrismaModule,
    AuditModule,
    HealthModule,
    AuthModule,
    PatientsModule,
    AppointmentsModule,
    ReferenceModule,
    DoctorsModule,
    DocumentsModule,
    InventoryModule,
  ],
  providers: [
    // Order matters: rate limit, then authenticate, then authorize.
    { provide: APP_GUARD, useClass: ScopedThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
