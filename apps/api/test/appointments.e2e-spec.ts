/**
 * Appointments: the source-defined booking fields, doctor availability,
 * double-booking prevention, the status lifecycle, and tenant boundaries.
 *
 * Dates are discovered through the availability endpoint rather than computed
 * in the test, so the suite does not have to reimplement the provider's
 * timezone and working-hours rules to know when a doctor is free.
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const PASSWORD = 'MedLite2026!';

interface Slot {
  start: string;
  label: string;
}

describe('Appointments (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let tokenA: string;
  let tokenB: string;
  let receptionToken: string;

  let providerAId: string;
  let patientAId: string;
  let branchAId: string;
  let clinicAId: string;
  let doctorAId: string;
  let visitTypeId: string;
  let consultationDuration: number;

  /** A date on which the doctor has a full free day, past the seeded window. */
  let workDate: string;
  let slots: Slot[];

  const created: string[] = [];

  const api = () => request(app.getHttpServer());

  const login = async (email: string): Promise<string> => {
    const res = await api().post('/v1/auth/login').send({ email, password: PASSWORD }).expect(200);
    return res.body.accessToken;
  };

  const book = (token: string, body: Record<string, unknown>) =>
    api().post('/v1/appointments').set('Authorization', `Bearer ${token}`).send(body);

  const baseBooking = (start: string) => ({
    patientId: patientAId,
    branchId: branchAId,
    clinicId: clinicAId,
    doctorId: doctorAId,
    visitTypeId,
    scheduledAt: start,
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const providerA = await prisma.provider.findUniqueOrThrow({ where: { slug: 'care-clinic' } });
    providerAId = providerA.id;

    patientAId = (await prisma.patient.findFirstOrThrow({ where: { providerId: providerAId } })).id;
    branchAId = (
      await prisma.branch.findFirstOrThrow({ where: { providerId: providerAId, name: 'Nasr City branch' } })
    ).id;
    clinicAId = (
      await prisma.clinic.findFirstOrThrow({ where: { providerId: providerAId, branchId: branchAId } })
    ).id;
    doctorAId = (
      await prisma.doctor.findFirstOrThrow({
        where: { providerId: providerAId, employmentType: 'FULL_TIME' },
      })
    ).id;

    const visitType = await prisma.visitType.findFirstOrThrow({
      where: { providerId: providerAId, name: 'Consultation' },
    });
    visitTypeId = visitType.id;
    consultationDuration = visitType.durationMin;

    tokenA = await login('admin@care-clinic.test');
    tokenB = await login('admin@nile-medical.test');
    receptionToken = await login('secretary@care-clinic.test');

    // Scan past the seeded window (which ends at +7 days) for a working day
    // with a completely free schedule.
    for (let offset = 30; offset <= 45; offset += 1) {
      const candidate = new Date();
      candidate.setUTCDate(candidate.getUTCDate() + offset);
      const key = candidate.toISOString().slice(0, 10);

      const res = await api()
        .get(`/v1/appointments/availability?doctorId=${doctorAId}&date=${key}&durationMin=${consultationDuration}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      if (res.body.length > 0) {
        workDate = key;
        slots = res.body;
        break;
      }
    }

    expect(workDate).toBeDefined();
  });

  afterAll(async () => {
    if (created.length) {
      await prisma.appointmentStatusHistory.deleteMany({
        where: { appointmentId: { in: created } },
      });
      await prisma.paymentAlert.deleteMany({ where: { appointmentId: { in: created } } });
      await prisma.appointment.deleteMany({ where: { id: { in: created } } });
    }
    await app?.close();
  });

  const track = (id: string): string => {
    created.push(id);
    return id;
  };

  describe('availability', () => {
    // The demo clinic runs 24/7, so these assert the round-the-clock shape.
    // The hours, break, and day-off rules are still enforced by the code and
    // are covered below against a doctor given a restricted schedule.
    it('offers slots across the whole day', () => {
      expect(slots.length).toBeGreaterThan(0);
      expect(slots[0].label).toBe('00:00');
      const last = slots[slots.length - 1];
      expect(Number(last.label.slice(0, 2))).toBeGreaterThan(20);
    });

    it('offers every day of the week', async () => {
      for (let offset = 30; offset <= 36; offset += 1) {
        const candidate = new Date();
        candidate.setUTCDate(candidate.getUTCDate() + offset);
        const key = candidate.toISOString().slice(0, 10);
        const res = await api()
          .get(`/v1/appointments/availability?doctorId=${doctorAId}&date=${key}`)
          .set('Authorization', `Bearer ${tokenA}`)
          .expect(200);
        expect(res.body.length).toBeGreaterThan(0);
      }
    });

    it('rejects a malformed date', async () => {
      await api()
        .get(`/v1/appointments/availability?doctorId=${doctorAId}&date=18-08-2026`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(400);
    });

    it("will not disclose another provider's doctor", async () => {
      await api()
        .get(`/v1/appointments/availability?doctorId=${doctorAId}&date=${workDate}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .expect(404);
    });
  });

  describe('creating', () => {
    it('books a free slot and totals the clinic and doctor charges', async () => {
      const res = await book(tokenA, baseBooking(slots[0].start)).expect(201);
      track(res.body.id);

      const doctor = await prisma.doctor.findUniqueOrThrow({ where: { id: doctorAId } });
      const visitType = await prisma.visitType.findUniqueOrThrow({ where: { id: visitTypeId } });

      expect(res.body.status).toBe('SCHEDULED');
      expect(res.body.durationMin).toBe(consultationDuration);
      expect(Number(res.body.fee)).toBe(
        Number(visitType.defaultFee ?? 0) + Number(doctor.consultationFee ?? 0),
      );
      expect(res.body.providerId).toBe(providerAId);
    });

    it('records the opening status in history', async () => {
      const history = await prisma.appointmentStatusHistory.findMany({
        where: { appointmentId: created[0] },
      });
      expect(history).toHaveLength(1);
      expect(history[0].fromStatus).toBeNull();
      expect(history[0].toStatus).toBe('SCHEDULED');
    });

    it('refuses to double-book the same doctor and time', async () => {
      const res = await book(tokenA, baseBooking(slots[0].start)).expect(409);
      expect(res.body.message).toMatch(/already has an appointment/i);
    });

    it('refuses a slot that merely overlaps an existing appointment', async () => {
      // 09:15 starts inside the 09:00–09:30 booking above.
      const overlapping = new Date(new Date(slots[0].start).getTime() + 15 * 60_000);
      await book(tokenA, baseBooking(overlapping.toISOString())).expect(409);
    });

    it('accepts the adjacent slot that starts exactly when the previous ends', async () => {
      const res = await book(tokenA, baseBooking(slots[2].start)).expect(201);
      track(res.body.id);
      expect(res.body.status).toBe('SCHEDULED');
    });

    it('refuses an appointment that would run past midnight', async () => {
      const lastSlot = slots[slots.length - 1];
      const res = await book(tokenA, {
        ...baseBooking(lastSlot.start),
        durationMin: 240,
      }).expect(409);
      expect(res.body.message).toMatch(/working hours/i);
    });

    it('carries the source-defined optional fields', async () => {
      const res = await book(tokenA, {
        ...baseBooking(slots[4].start),
        medication: 'Amoxicillin 500mg',
        vaccination: 'Tetanus booster',
        insuranceProvider: 'MedRight',
        insuranceExpiry: '2027-01-31',
        notes: 'Patient prefers an early appointment.',
      }).expect(201);
      track(res.body.id);

      expect(res.body.medication).toBe('Amoxicillin 500mg');
      expect(res.body.vaccination).toBe('Tetanus booster');
      expect(res.body.insuranceProvider).toBe('MedRight');
      expect(res.body.notes).toContain('early appointment');
    });

    it('rejects a clinic that belongs to a different branch', async () => {
      const otherBranch = await prisma.branch.findFirstOrThrow({
        where: { providerId: providerAId, name: 'Maadi branch' },
      });
      const otherClinic = await prisma.clinic.findFirstOrThrow({
        where: { providerId: providerAId, branchId: otherBranch.id },
      });

      const res = await book(tokenA, {
        ...baseBooking(slots[6].start),
        clinicId: otherClinic.id,
      }).expect(404);
      expect(res.body.message).toMatch(/clinic/i);
    });

    it('rejects an unknown visit type', async () => {
      await book(tokenA, {
        ...baseBooking(slots[6].start),
        visitTypeId: '00000000-0000-4000-8000-000000000000',
      }).expect(404);
    });
  });

  describe('tenant boundaries', () => {
    it("rejects another provider's patient", async () => {
      const providerB = await prisma.provider.findUniqueOrThrow({ where: { slug: 'nile-medical' } });
      const patientB = await prisma.patient.findFirstOrThrow({
        where: { providerId: providerB.id },
      });

      const res = await book(tokenA, {
        ...baseBooking(slots[6].start),
        patientId: patientB.id,
      }).expect(404);
      expect(res.body.message).toMatch(/patient/i);
    });

    it("rejects another provider's doctor", async () => {
      const providerB = await prisma.provider.findUniqueOrThrow({ where: { slug: 'nile-medical' } });
      const doctorB = await prisma.doctor.findFirstOrThrow({ where: { providerId: providerB.id } });

      await book(tokenA, { ...baseBooking(slots[6].start), doctorId: doctorB.id }).expect(404);
    });

    it("cannot read another provider's appointment", async () => {
      await api()
        .get(`/v1/appointments/${created[0]}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .expect(404);
    });

    it("cannot cancel another provider's appointment", async () => {
      await api()
        .post(`/v1/appointments/${created[0]}/cancel`)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ reason: 'not mine' })
        .expect(404);

      const untouched = await prisma.appointment.findUniqueOrThrow({ where: { id: created[0] } });
      expect(untouched.status).not.toBe('CANCELLED');
    });

    it("never lists another provider's appointments", async () => {
      const res = await api()
        .get('/v1/appointments?pageSize=100')
        .set('Authorization', `Bearer ${tokenB}`)
        .expect(200);

      for (const appointment of res.body.items) {
        expect(appointment.providerId).not.toBe(providerAId);
      }
    });
  });

  describe('status lifecycle', () => {
    let id: string;

    beforeAll(async () => {
      const res = await book(tokenA, baseBooking(slots[8].start)).expect(201);
      id = track(res.body.id);
    });

    const move = (status: string, token = tokenA) =>
      api()
        .post(`/v1/appointments/${id}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status });

    it('moves through the working day, once the visit has been paid for', async () => {
      expect((await move('WAITING').expect(201)).body.status).toBe('WAITING');
      expect((await move('IN_CLINIC').expect(201)).body.status).toBe('IN_CLINIC');

      // A visit that still owes money cannot be closed.
      await move('DONE').expect(409);

      await api()
        .post(`/v1/appointments/${id}/paid`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ method: 'CASH' })
        .expect(201);

      expect((await move('DONE').expect(201)).body.status).toBe('DONE');
    });

    it('records every transition', async () => {
      const res = await api()
        .get(`/v1/appointments/${id}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      const transitions = res.body.statusHistory.map((h: { toStatus: string }) => h.toStatus);
      expect(transitions).toEqual(expect.arrayContaining(['SCHEDULED', 'WAITING', 'IN_CLINIC', 'DONE']));
    });

    it('refuses to reopen a completed appointment', async () => {
      const res = await move('WAITING').expect(409);
      expect(res.body.message).toMatch(/cannot move/i);
    });

    it('refuses to reschedule a completed appointment', async () => {
      await api()
        .post(`/v1/appointments/${id}/reschedule`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ scheduledAt: slots[10].start })
        .expect(409);
    });

    it('cancels and reinstates, re-checking the slot on the way back', async () => {
      const res = await book(tokenA, baseBooking(slots[12].start)).expect(201);
      const cancellable = track(res.body.id);

      const cancelled = await api()
        .post(`/v1/appointments/${cancellable}/cancel`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ reason: 'Patient called to cancel' })
        .expect(201);
      expect(cancelled.body.status).toBe('CANCELLED');

      // The freed slot is bookable again.
      const replacement = await book(tokenA, baseBooking(slots[12].start)).expect(201);
      track(replacement.body.id);

      // And now the cancelled one cannot be reinstated into an occupied slot.
      const reinstate = await api()
        .post(`/v1/appointments/${cancellable}/status`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ status: 'SCHEDULED' })
        .expect(409);
      expect(reinstate.body.message).toMatch(/already has an appointment/i);
    });
  });

  describe('rescheduling', () => {
    it('moves an appointment to another free slot', async () => {
      const res = await book(tokenA, baseBooking(slots[14].start)).expect(201);
      const id = track(res.body.id);

      const moved = await api()
        .post(`/v1/appointments/${id}/reschedule`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ scheduledAt: slots[16].start, reason: 'Patient requested a later time' })
        .expect(201);

      expect(new Date(moved.body.scheduledAt).toISOString()).toBe(
        new Date(slots[16].start).toISOString(),
      );
    });

    it('will not move an appointment onto an occupied slot', async () => {
      const res = await book(tokenA, baseBooking(slots[18].start)).expect(201);
      const id = track(res.body.id);

      await api()
        .post(`/v1/appointments/${id}/reschedule`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ scheduledAt: slots[0].start })
        .expect(409);
    });

    it('lets an appointment keep its own slot when only the duration changes', async () => {
      const res = await book(tokenA, baseBooking(slots[20].start)).expect(201);
      const id = track(res.body.id);

      const moved = await api()
        .post(`/v1/appointments/${id}/reschedule`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ scheduledAt: slots[20].start, durationMin: 20 })
        .expect(201);

      expect(moved.body.durationMin).toBe(20);
    });
  });

  describe('listing and filters', () => {
    it('filters to a single provider-local day', async () => {
      const res = await api()
        .get(`/v1/appointments?date=${workDate}&pageSize=100`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      expect(res.body.items.length).toBeGreaterThan(0);

      // Compared in the provider's timezone, not UTC: now the clinic runs
      // around the clock, a Cairo appointment just after midnight falls on the
      // previous UTC date, and the filter is deliberately provider-local.
      const provider = await prisma.provider.findUniqueOrThrow({ where: { id: providerAId } });
      const localDate = (iso: string) =>
        new Intl.DateTimeFormat('en-CA', {
          timeZone: provider.timezone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date(iso));

      for (const appointment of res.body.items) {
        expect(localDate(appointment.scheduledAt)).toBe(workDate);
      }
    });

    it('filters by doctor and by status', async () => {
      const byDoctor = await api()
        .get(`/v1/appointments?date=${workDate}&doctorId=${doctorAId}&pageSize=100`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);
      for (const a of byDoctor.body.items) expect(a.doctor.id).toBe(doctorAId);

      const cancelledOnly = await api()
        .get(`/v1/appointments?date=${workDate}&status=CANCELLED&pageSize=100`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);
      for (const a of cancelledOnly.body.items) expect(a.status).toBe('CANCELLED');
    });

    it('searches by patient mobile without needing an ID', async () => {
      const patient = await prisma.patient.findUniqueOrThrow({ where: { id: patientAId } });
      const res = await api()
        .get(`/v1/appointments?date=${workDate}&q=${patient.mobile}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      expect(res.body.items.length).toBeGreaterThan(0);
      for (const a of res.body.items) expect(a.patient.id).toBe(patientAId);
    });

    it('rejects an unknown filter rather than ignoring it', async () => {
      await api()
        .get('/v1/appointments?somethingElse=1')
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(400);
    });
  });

  describe('dashboard summary', () => {
    it('reports the day at a glance', async () => {
      const res = await api()
        .get(`/v1/appointments/summary?date=${workDate}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      const body = res.body;
      expect(body.date).toBe(workDate);
      expect(body.total).toBeGreaterThan(0);
      expect(body.done).toBeGreaterThanOrEqual(1);
      expect(body.cancelled).toBeGreaterThanOrEqual(1);
      // Rooms were removed: the source structure never defined them.
      expect(body.totalRooms).toBeUndefined();
      expect(body.freeRooms).toBeUndefined();
      expect(body.total).toBe(
        body.scheduled + body.waiting + body.inClinic + body.done + body.cancelled + body.noShow,
      );
      expect(body.doctorActivity[0].doctor.id).toBeDefined();
    });

    it('defaults to today when no date is given', async () => {
      const res = await api()
        .get('/v1/appointments/summary')
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);
      expect(res.body.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });

  /**
   * What the doctor concluded and measured at a visit. Kept per visit so the
   * patient's history shows how the readings moved, which only works if a
   * partial save never wipes what was already written.
   */
  describe('diagnosis and vitals', () => {
    let doctorToken: string;
    let id: string;

    const clinical = (body: Record<string, unknown>, token = doctorToken, target = id) =>
      api()
        .post(`/v1/appointments/${target}/clinical`)
        .set('Authorization', `Bearer ${token}`)
        .send(body);

    beforeAll(async () => {
      doctorToken = await login('ahmed.saleh@care-clinic.test');
      // The day's last slot, so this stays among the recent visits the
      // patient record returns however many the rest of the suite books.
      const res = await book(tokenA, baseBooking(slots[slots.length - 1].start)).expect(201);
      id = track(res.body.id);
    });

    it('records a diagnosis with the vitals taken', async () => {
      const res = await clinical({
        diagnosis: 'Contact dermatitis',
        heightCm: 172.5,
        weightKg: 70,
        bpSystolic: 120,
        bpDiastolic: 80,
      }).expect(201);

      expect(res.body.diagnosis).toBe('Contact dermatitis');
      // Decimals cross the API as strings so no precision is lost on the way.
      expect(res.body.heightCm).toBe('172.5');
      expect(res.body.weightKg).toBe('70');
      expect(res.body.bpSystolic).toBe(120);
      expect(res.body.bpDiastolic).toBe(80);
    });

    it('leaves anything not sent as it was', async () => {
      const res = await clinical({ notes: 'Rash on both forearms' }).expect(201);

      expect(res.body.notes).toBe('Rash on both forearms');
      expect(res.body.diagnosis).toBe('Contact dermatitis');
      expect(res.body.heightCm).toBe('172.5');
      expect(res.body.bpSystolic).toBe(120);
    });

    it('clears a vital sent as null, and only that one', async () => {
      const res = await clinical({ heightCm: null }).expect(201);

      expect(res.body.heightCm).toBeNull();
      expect(res.body.weightKg).toBe('70');
      expect(res.body.bpSystolic).toBe(120);
      expect(res.body.bpDiastolic).toBe(80);
    });

    it('clears a blood pressure as one reading', async () => {
      const res = await clinical({ bpSystolic: null, bpDiastolic: null }).expect(201);
      expect(res.body.bpSystolic).toBeNull();
      expect(res.body.bpDiastolic).toBeNull();

      await clinical({ bpSystolic: 130, bpDiastolic: 85 }).expect(201);
    });

    it('refuses half a blood pressure, including half a clear', async () => {
      for (const body of [
        { bpSystolic: 120 },
        { bpDiastolic: 80 },
        { bpSystolic: 120, bpDiastolic: null },
        { bpSystolic: null },
        { bpDiastolic: null },
      ]) {
        const res = await clinical(body).expect(400);
        expect(res.body.message).toMatch(/both numbers/i);
      }

      // Whatever was refused left the stored reading whole.
      const stored = await prisma.appointment.findUniqueOrThrow({ where: { id } });
      expect(stored.bpSystolic).toBe(130);
      expect(stored.bpDiastolic).toBe(85);
    });

    it('refuses a blood pressure written the wrong way round', async () => {
      for (const body of [
        { bpSystolic: 80, bpDiastolic: 120 },
        { bpSystolic: 90, bpDiastolic: 90 },
      ]) {
        const res = await clinical(body).expect(400);
        expect(res.body.message).toMatch(/higher one/i);
      }
    });

    it('refuses readings no person could have', async () => {
      for (const body of [
        { heightCm: 20 },
        { heightCm: 300 },
        { heightCm: 172.55 },
        { weightKg: 0 },
        { weightKg: 500 },
        { bpSystolic: 120.5, bpDiastolic: 80 },
        { bpSystolic: 400, bpDiastolic: 80 },
        { bpSystolic: 120, bpDiastolic: 10 },
        { heightCm: '172' },
        { diagnosis: 'x'.repeat(1001) },
      ]) {
        await clinical(body).expect(400);
      }
    });

    it('keeps the clinical record to clinicians', async () => {
      // An administrator can close a visit but not write it up.
      await clinical({ diagnosis: 'Overwritten' }, tokenA).expect(403);
      await clinical({ weightKg: 71 }, receptionToken).expect(403);
      await api()
        .post(`/v1/appointments/${id}/clinical`)
        .send({ diagnosis: 'Overwritten' })
        .expect(401);

      const stored = await prisma.appointment.findUniqueOrThrow({ where: { id } });
      expect(stored.diagnosis).toBe('Contact dermatitis');
    });

    it('hides another provider’s visit', async () => {
      const doctorB = await login('laila.abdel.rahman@nile-medical.test');
      await clinical({ diagnosis: 'Overwritten' }, doctorB).expect(404);

      const stored = await prisma.appointment.findUniqueOrThrow({ where: { id } });
      expect(stored.diagnosis).toBe('Contact dermatitis');
    });

    it('refuses to write up a cancelled visit', async () => {
      const res = await book(tokenA, baseBooking(slots[slots.length - 5].start)).expect(201);
      const cancelled = track(res.body.id);
      await api()
        .post(`/v1/appointments/${cancelled}/cancel`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ reason: 'Patient called to cancel' })
        .expect(201);

      await clinical({ diagnosis: 'Never seen' }, doctorToken, cancelled).expect(409);
    });

    it('saves the diagnosis with the visit when it is completed', async () => {
      const res = await book(tokenA, baseBooking(slots[slots.length - 9].start)).expect(201);
      const visit = track(res.body.id);
      await api()
        .post(`/v1/appointments/${visit}/paid`)
        .set('Authorization', `Bearer ${receptionToken}`)
        .send({ method: 'CASH' })
        .expect(201);

      const done = await api()
        .post(`/v1/appointments/${visit}/complete`)
        .set('Authorization', `Bearer ${doctorToken}`)
        .send({ notes: 'Reviewed', diagnosis: 'Eczema' })
        .expect(201);
      expect(done.body.status).toBe('DONE');
      expect(done.body.diagnosis).toBe('Eczema');

      // Writing up continues after the visit is closed.
      const amended = await clinical({ diagnosis: 'Atopic eczema', weightKg: 68.4 }, doctorToken, visit)
        .expect(201);
      expect(amended.body.diagnosis).toBe('Atopic eczema');
      expect(amended.body.weightKg).toBe('68.4');
    });

    /** The doctor's medical history card reads visits through the patient. */
    it('shows up in the patient’s visit history', async () => {
      const res = await api()
        .get(`/v1/patients/${patientAId}`)
        .set('Authorization', `Bearer ${doctorToken}`)
        .expect(200);

      const visit = res.body.appointments.find((a: { id: string }) => a.id === id);
      expect(visit).toMatchObject({
        diagnosis: 'Contact dermatitis',
        heightCm: null,
        weightKg: '70',
        bpSystolic: 130,
        bpDiastolic: 85,
      });
    });
  });

  describe('permissions', () => {
    it('lets a receptionist book and cancel', async () => {
      const res = await book(receptionToken, baseBooking(slots[22].start)).expect(201);
      const id = track(res.body.id);

      await api()
        .post(`/v1/appointments/${id}/cancel`)
        .set('Authorization', `Bearer ${receptionToken}`)
        .send({ reason: 'Duplicate booking' })
        .expect(201);
    });

    it('denies booking to a role without appointment:create', async () => {
      const doctorRole = await prisma.role.findFirstOrThrow({
        where: { providerId: providerAId, key: 'doctor' },
        include: { permissions: { include: { permission: true } } },
      });
      const granted = doctorRole.permissions.map((p) => p.permission.key);

      expect(granted).toContain('appointment:view');
      expect(granted).not.toContain('appointment:create');
      expect(granted).not.toContain('appointment:cancel');
    });

    /**
     * A patient who never turned up did not cancel. Recording it as such is
     * what lets a clinic see its own no-show rate, and it is routinely marked
     * by mistake, so it has to be reversible.
     */
    it('records a no-show, and lets it be taken back', async () => {
      const res = await book(receptionToken, baseBooking(slots[30].start)).expect(201);
      const id = track(res.body.id);

      const marked = await api()
        .post(`/v1/appointments/${id}/status`)
        .set('Authorization', `Bearer ${receptionToken}`)
        .send({ status: 'NO_SHOW' })
        .expect(201);
      expect(marked.body.status).toBe('NO_SHOW');
      // Nobody was seen, so nothing is owed.
      expect(marked.body.isPaid).toBe(false);

      await api()
        .post(`/v1/appointments/${id}/status`)
        .set('Authorization', `Bearer ${receptionToken}`)
        .send({ status: 'SCHEDULED' })
        .expect(201);

      // Once the patient is in the room they plainly turned up.
      await api()
        .post(`/v1/appointments/${id}/status`)
        .set('Authorization', `Bearer ${receptionToken}`)
        .send({ status: 'IN_CLINIC' })
        .expect(201);
      await api()
        .post(`/v1/appointments/${id}/status`)
        .set('Authorization', `Bearer ${receptionToken}`)
        .send({ status: 'NO_SHOW' })
        .expect(409);
    });

    it('requires authentication', async () => {
      await api().get('/v1/appointments').expect(401);
      await api().get('/v1/appointments/summary').expect(401);
    });

    /**
     * Who may do what to a visit. Reception moves the queue and takes money,
     * a clinician closes the visit and writes it up, and an administrator may
     * close one without writing anything against it.
     */
    it('splits closing a visit from writing it up', async () => {
      const roles = await prisma.role.findMany({
        where: { providerId: providerAId },
        include: { permissions: { include: { permission: true } } },
      });
      const granted = (key: string) =>
        roles.find((role) => role.key === key)!.permissions.map((p) => p.permission.key);

      const secretary = granted('secretary');
      expect(secretary).toContain('appointment:checkin');
      expect(secretary).toContain('appointment:payment');
      expect(secretary).not.toContain('appointment:complete');
      expect(secretary).not.toContain('appointment:clinical');

      const doctor = granted('doctor');
      expect(doctor).toContain('appointment:complete');
      expect(doctor).toContain('appointment:clinical');

      // An administrator can unblock the queue but the clinical record is
      // not theirs to write.
      const admin = granted('provider_admin');
      expect(admin).toContain('appointment:complete');
      expect(admin).not.toContain('appointment:clinical');
    });

    it('refuses to let reception close a visit', async () => {
      const res = await book(receptionToken, baseBooking(slots[26].start)).expect(201);
      const id = track(res.body.id);

      for (const status of ['WAITING', 'IN_CLINIC']) {
        await api()
          .post(`/v1/appointments/${id}/status`)
          .set('Authorization', `Bearer ${receptionToken}`)
          .send({ status })
          .expect(201);
      }

      await api()
        .post(`/v1/appointments/${id}/status`)
        .set('Authorization', `Bearer ${receptionToken}`)
        .send({ status: 'DONE' })
        .expect(403);
    });

    /**
     * A doctor stopped by an unpaid visit cannot fix it themselves, so the
     * block has to reach the front desk instead of dying as an error on the
     * doctor's screen.
     */
    it('tells the front desk when an unpaid visit blocks a doctor', async () => {
      const res = await book(tokenA, baseBooking(slots[28].start)).expect(201);
      const id = track(res.body.id);

      await prisma.appointment.update({ where: { id }, data: { fee: 300, isPaid: false } });
      for (const status of ['WAITING', 'IN_CLINIC']) {
        await api()
          .post(`/v1/appointments/${id}/status`)
          .set('Authorization', `Bearer ${tokenA}`)
          .send({ status })
          .expect(201);
      }

      await api()
        .post(`/v1/appointments/${id}/status`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ status: 'DONE' })
        .expect(409);

      const notices = await api()
        .get('/v1/notifications')
        .set('Authorization', `Bearer ${receptionToken}`)
        .expect(200);
      const alert = notices.body.items.find(
        (notice: { kind: string; actionId?: string }) =>
          notice.kind === 'PAYMENT_DUE' && notice.actionId === id,
      );
      expect(alert).toBeDefined();
      // Urgent notices interrupt rather than waiting in the bell.
      expect(alert.urgent).toBe(true);

      // Retrying the block must not stack alerts up on the same visit.
      await api()
        .post(`/v1/appointments/${id}/status`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ status: 'DONE' })
        .expect(409);
      expect(await prisma.paymentAlert.count({ where: { appointmentId: id, clearedAt: null } })).toBe(1);

      // Taking the money is what answers it.
      await api()
        .post(`/v1/appointments/${id}/paid`)
        .set('Authorization', `Bearer ${receptionToken}`)
        .send({ method: 'CASH' })
        .expect(201);

      expect(await prisma.paymentAlert.count({ where: { appointmentId: id, clearedAt: null } })).toBe(0);

      await api()
        .post(`/v1/appointments/${id}/status`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ status: 'DONE' })
        .expect(201);
    });
  });
});

/**
 * Vaccination visits price from stock and consume it. The charge and the
 * ledger have to move together, or the clinic bills for doses it still thinks
 * it has.
 */
describe('Vaccination pricing and stock (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token: string;
  let providerId: string;
  let patientId: string;
  let branchId: string;
  let clinicId: string;
  let doctorId: string;
  let vaccineVisitTypeId: string;
  let plainVisitTypeId: string;
  let vaccine: { id: string; name: string; unitPrice: unknown; quantity: unknown };
  let clinicFee: number;
  let doctorFee: number;
  let vaccinePrice: number;
  let workDate: string;
  let slots: { start: string; label: string }[] = [];
  const created: string[] = [];
  /** Items a test makes for itself, removed even if its assertions fail. */
  const throwaway: string[] = [];
  /** Stock levels before the suite ran, restored afterwards. */
  let stockBefore: { id: string; quantity: unknown }[] = [];

  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);

    providerId = (await prisma.provider.findUniqueOrThrow({ where: { slug: 'care-clinic' } })).id;
    patientId = (await prisma.patient.findFirstOrThrow({ where: { providerId } })).id;

    // Take the branch from the doctor's own clinic. Clinic names repeat across
    // branches, so naming one here and picking a doctor separately can pair a
    // branch with a clinic that belongs to another — which the API refuses,
    // correctly, and which would look like a fault in the booking code.
    const doctor = await prisma.doctor.findFirstOrThrow({
      where: { providerId, employmentType: 'FULL_TIME', clinicId: { not: null } },
      include: { clinic: { select: { id: true, branchId: true } } },
    });
    doctorId = doctor.id;
    clinicId = doctor.clinic!.id;
    branchId = doctor.clinic!.branchId;
    doctorFee = Number(doctor.consultationFee ?? 0);

    const vaccineType = await prisma.visitType.findFirstOrThrow({
      where: { providerId, requiresVaccine: true },
    });
    vaccineVisitTypeId = vaccineType.id;
    clinicFee = Number(vaccineType.defaultFee ?? 0);

    plainVisitTypeId = (
      await prisma.visitType.findFirstOrThrow({ where: { providerId, requiresVaccine: false } })
    ).id;

    // Most stock first: picking "whichever row comes back" lets a leftover
    // one-dose item from a failed run stand in and fail the arithmetic here.
    vaccine = await prisma.inventoryItem.findFirstOrThrow({
      where: { providerId, category: { isVaccine: true }, unitPrice: { not: null } },
      orderBy: { quantity: 'desc' },
    });
    vaccinePrice = Number(vaccine.unitPrice);

    token = (
      await api().post('/v1/auth/login').send({ email: 'admin@care-clinic.test', password: PASSWORD }).expect(200)
    ).body.accessToken;

    for (let offset = 55; offset <= 70; offset += 1) {
      const day = new Date();
      day.setUTCDate(day.getUTCDate() + offset);
      const key = day.toISOString().slice(0, 10);
      const res = await api()
        .get(`/v1/appointments/availability?doctorId=${doctorId}&date=${key}&durationMin=${vaccineType.durationMin}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      if (res.body.length > 0) {
        workDate = key;
        slots = res.body;
        break;
      }
    }
    expect(slots.length).toBeGreaterThan(20);

    stockBefore = await prisma.inventoryItem.findMany({
      where: { providerId },
      select: { id: true, quantity: true },
    });
  });

  afterAll(async () => {
    if (throwaway.length) {
      await prisma.inventoryUsage.deleteMany({ where: { itemId: { in: throwaway } } });
      await prisma.inventoryItem.deleteMany({ where: { id: { in: throwaway } } });
    }
    if (created.length) {
      await prisma.inventoryUsage.deleteMany({ where: { appointmentId: { in: created } } });
      await prisma.appointmentStatusHistory.deleteMany({ where: { appointmentId: { in: created } } });
      await prisma.paymentAlert.deleteMany({ where: { appointmentId: { in: created } } });
      await prisma.appointment.deleteMany({ where: { id: { in: created } } });
    }
    for (const item of stockBefore) {
      await prisma.inventoryItem.update({
        where: { id: item.id },
        data: { quantity: item.quantity as number },
      });
    }
    await app?.close();
  });

  const book = (body: Record<string, unknown>) =>
    api().post('/v1/appointments').set('Authorization', `Bearer ${token}`).send({
      patientId,
      branchId,
      clinicId,
      doctorId,
      ...body,
    });

  /**
   * Slots are spaced 15 minutes apart but a visit type may run to 45, so each
   * booking in this suite takes a slot four along from the last — clear of the
   * longest visit, and inside the 28 slots a working day provides.
   */
  const slotAt = (index: number) => slots[index * 4].start;

  it('charges the clinic and doctor when nothing is administered', async () => {
    const res = await book({
      visitTypeId: plainVisitTypeId,
      scheduledAt: slotAt(0),
    }).expect(201);
    created.push(res.body.id);

    const plain = await prisma.visitType.findUniqueOrThrow({ where: { id: plainVisitTypeId } });
    expect(Number(res.body.fee)).toBe(Number(plain.defaultFee ?? 0) + doctorFee);
  });

  it('adds the vaccine price and deducts the dose from stock', async () => {
    const before = Number(
      (await prisma.inventoryItem.findUniqueOrThrow({ where: { id: vaccine.id } })).quantity,
    );

    const res = await book({
      visitTypeId: vaccineVisitTypeId,
      scheduledAt: slotAt(1),
      vaccines: [{ itemId: vaccine.id, quantity: 2 }],
    }).expect(201);
    created.push(res.body.id);

    expect(Number(res.body.fee)).toBe(clinicFee + doctorFee + vaccinePrice * 2);
    expect(res.body.vaccination).toContain(vaccine.name);

    const after = Number(
      (await prisma.inventoryItem.findUniqueOrThrow({ where: { id: vaccine.id } })).quantity,
    );
    expect(after).toBe(before - 2);

    const ledger = await prisma.inventoryUsage.findMany({ where: { appointmentId: res.body.id } });
    expect(ledger).toHaveLength(1);
    expect(ledger[0].movement).toBe('CONSUME');
    expect(Number(ledger[0].balanceAfter)).toBe(after);
  });

  it('lets staff override the calculated total', async () => {
    const res = await book({
      visitTypeId: vaccineVisitTypeId,
      scheduledAt: slotAt(2),
      fee: 100,
      vaccines: [{ itemId: vaccine.id, quantity: 1 }],
    }).expect(201);
    created.push(res.body.id);

    expect(Number(res.body.fee)).toBe(100);
  });

  it('refuses vaccines on a visit type that does not administer them', async () => {
    const res = await book({
      visitTypeId: plainVisitTypeId,
      scheduledAt: slotAt(3),
      vaccines: [{ itemId: vaccine.id, quantity: 1 }],
    }).expect(400);

    expect(res.body.message).toMatch(/does not administer/i);
  });

  it('rejects an implausible quantity as invalid input', async () => {
    await book({
      visitTypeId: vaccineVisitTypeId,
      scheduledAt: slotAt(4),
      vaccines: [{ itemId: vaccine.id, quantity: 9999 }],
    }).expect(400);
  });

  it('refuses more doses than are on the shelf, and takes none', async () => {
    // The suite creates its own nearly-empty item: demo stock is changed
    // through the interface, so a test that depends on its level is a test
    // that fails for reasons unrelated to the rule it covers.
    const category = await prisma.inventoryCategory.findFirstOrThrow({
      where: { providerId, isVaccine: true },
    });
    const scarce = await prisma.inventoryItem.create({
      data: {
        providerId,
        categoryId: category.id,
        name: `Scarce vaccine ${Date.now()}`,
        unit: 'dose',
        quantity: 1,
        unitPrice: 100,
      },
    });
    // Tracked before the assertions, so a failure here does not leave a
    // one-dose vaccine behind for the next run to trip over.
    throwaway.push(scarce.id);

    const res = await book({
      visitTypeId: vaccineVisitTypeId,
      scheduledAt: slotAt(4),
      vaccines: [{ itemId: scarce.id, quantity: 2 }],
    }).expect(409);

    expect(res.body.message).toMatch(/stock/i);

    const after = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: scarce.id } });
    expect(Number(after.quantity)).toBe(1);

  });

  it("refuses another provider's stock item", async () => {
    const other = await prisma.provider.findUniqueOrThrow({ where: { slug: 'nile-medical' } });
    const theirs = await prisma.inventoryItem.findFirstOrThrow({
      where: { providerId: other.id, category: { isVaccine: true } },
    });

    await book({
      visitTypeId: vaccineVisitTypeId,
      scheduledAt: slotAt(5),
      vaccines: [{ itemId: theirs.id, quantity: 1 }],
    }).expect(404);
  });
});

/**
 * The clinic is open around the clock, so the seeded doctors cannot exercise
 * the working-hours rules. This gives one doctor a restricted week and checks
 * the rules still hold — they are configuration, not something removed.
 */
describe('Restricted schedules (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token: string;
  let providerId: string;
  let doctorId: string;
  let clinicId: string;
  let branchId: string;
  let patientId: string;
  let visitTypeId: string;

  const api = () => request(app.getHttpServer());

  /** A Monday well clear of the seeded window. */
  const nextMonday = (): string => {
    const day = new Date();
    day.setUTCDate(day.getUTCDate() + 80);
    while (day.getUTCDay() !== 1) day.setUTCDate(day.getUTCDate() + 1);
    return day.toISOString().slice(0, 10);
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const provider = await prisma.provider.findUniqueOrThrow({ where: { slug: 'care-clinic' } });
    providerId = provider.id;
    patientId = (await prisma.patient.findFirstOrThrow({ where: { providerId } })).id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { providerId, name: 'Nasr City branch' },
    });
    branchId = branch.id;
    clinicId = (await prisma.clinic.findFirstOrThrow({ where: { branchId } })).id;
    visitTypeId = (
      await prisma.visitType.findFirstOrThrow({ where: { providerId, requiresVaccine: false } })
    ).id;

    token = (
      await api().post('/v1/auth/login').send({ email: 'admin@care-clinic.test', password: PASSWORD }).expect(200)
    ).body.accessToken;

    const doctor = await prisma.doctor.create({
      data: {
        providerId,
        clinicId,
        fullName: `Dr. Restricted ${Date.now().toString().slice(-6)}`,
        specialty: 'Testing',
        consultationFee: 0,
      },
    });
    doctorId = doctor.id;

    // Mondays only, 09:00–17:00, with a 13:00–14:00 break.
    await prisma.doctorSchedule.create({
      data: {
        providerId,
        doctorId,
        branchId,
        clinicId,
        dayOfWeek: 1,
        startMinute: 9 * 60,
        endMinute: 17 * 60,
        breakStartMin: 13 * 60,
        breakEndMin: 14 * 60,
      },
    });
  });

  afterAll(async () => {
    await prisma.appointment.deleteMany({ where: { doctorId } });
    await prisma.doctorSchedule.deleteMany({ where: { doctorId } });
    await prisma.doctor.delete({ where: { id: doctorId } }).catch(() => undefined);
    await app?.close();
  });

  const slotsOn = async (date: string) =>
    (
      await api()
        .get(`/v1/appointments/availability?doctorId=${doctorId}&date=${date}&durationMin=30`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200)
    ).body as { start: string; label: string }[];

  it('offers slots only inside the configured hours', async () => {
    const slots = await slotsOn(nextMonday());
    expect(slots.length).toBeGreaterThan(0);
    expect(slots[0].label).toBe('09:00');
    expect(Number(slots[slots.length - 1].label.slice(0, 2))).toBeLessThan(17);
  });

  it('excludes the configured break', async () => {
    const labels = (await slotsOn(nextMonday())).map((s) => s.label);
    expect(labels).toContain('12:00');
    expect(labels).not.toContain('13:00');
    expect(labels).not.toContain('13:30');
    expect(labels).toContain('14:00');
  });

  it('offers nothing on a day the doctor does not work', async () => {
    const tuesday = new Date(`${nextMonday()}T12:00:00Z`);
    tuesday.setUTCDate(tuesday.getUTCDate() + 1);
    expect(await slotsOn(tuesday.toISOString().slice(0, 10))).toHaveLength(0);
  });

  it('refuses a booking before the doctor starts', async () => {
    const slots = await slotsOn(nextMonday());
    const tooEarly = new Date(new Date(slots[0].start).getTime() - 2 * 60 * 60_000);

    const res = await api()
      .post('/v1/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patientId,
        branchId,
        clinicId,
        doctorId,
        visitTypeId,
        scheduledAt: tooEarly.toISOString(),
      })
      .expect(409);

    expect(res.body.message).toMatch(/working hours|does not work/i);
  });

  it('refuses a booking that would run into the break', async () => {
    const slots = await slotsOn(nextMonday());
    const beforeBreak = slots.find((s) => s.label === '12:30');
    expect(beforeBreak).toBeDefined();

    const res = await api()
      .post('/v1/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patientId,
        branchId,
        clinicId,
        doctorId,
        visitTypeId,
        scheduledAt: beforeBreak!.start,
        durationMin: 60,
      })
      .expect(409);

    expect(res.body.message).toMatch(/break/i);
  });
});
