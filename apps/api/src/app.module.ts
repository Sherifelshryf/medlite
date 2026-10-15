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
import { NotificationsModule } from './notifications/notifications.module';
import { PackagesModule } from './packages/packages.module';
import { PatientsModule } from './patients/patients.module';
import { PrismaModule } from './prisma/prisma.module';
import { ReferenceModule } from './reference/reference.module';
import { ReportsModule } from './reports/reports.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // A single global limiter. Named throttlers in this library all apply to
    // every route, so defining a second strict one here would silently cap the
    // whole API at the login rate; the auth endpoints override this one
    // instead, per route.
    ThrottlerModule.forRoot([
      { name: 'default', ttl: 60_000, limit: throttleLimits.default() },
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
    PackagesModule,
    ReportsModule,
    NotificationsModule,
    UsersModule,
  ],
  providers: [
    // Order matters: rate limit, then authenticate, then authorize.
    { provide: APP_GUARD, useClass: ScopedThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
