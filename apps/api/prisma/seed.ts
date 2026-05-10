/**
 * ZeroWait — Idempotent Production Seed
 *
 * Strategy: upsert / findFirst before creating — never wipes existing data.
 * Run with: npx prisma db seed
 *           OR: tsx prisma/seed.ts
 */

import { PrismaClient, Role, TokenStatus, TokenType, QueueStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// ── HELPERS ───────────────────────────────────────────────────────────────────

async function hashPw(pw: string) {
  return bcrypt.hash(pw, 10);
}

/** Create user + auth if they don't already exist (matched by email) */
async function upsertUser(data: {
  email: string; password: string; name: string;
  role: Role; phone?: string; hospitalId?: string;
}) {
  const existing = await prisma.userAuth.findUnique({ where: { email: data.email }, include: { user: true } });
  if (existing) { console.log(`  [skip] User already exists: ${data.email}`); return existing.user; }

  const passwordHash = await hashPw(data.password);
  const user = await prisma.user.create({
    data: {
      name: data.name,
      role: data.role,
      phone: data.phone,
      hospitalId: data.hospitalId,
      auth: { create: { email: data.email, passwordHash } },
      ...(data.role === Role.PATIENT ? { patient: { create: {} } } : {}),
    },
  });
  console.log(`  [created] User: ${data.email} (${data.role})`);
  return user;
}

// ── SEED ──────────────────────────────────────────────────────────────────────

async function main() {
  console.log("\n🌱 ZeroWait — Idempotent Seed Starting…\n");

  // ── 1. ADMIN + DEV ACCOUNTS ───────────────────────────────────────────────
  console.log("→ Admin / Dev accounts");
  await upsertUser({ email: "admin@zerowait.dev",     password: "Admin@123",        name: "ZeroWait Admin",     role: Role.ADMIN });
  await upsertUser({ email: "dev@zerowait.dev",       password: "Dev@123456",        name: "ZeroWait Developer", role: Role.ADMIN });

  // ── 2. HOSPITAL ──────────────────────────────────────────────────────────
  console.log("\n→ Hospital");
  let hospital = await prisma.hospital.findFirst({ where: { registrationNumber: "GJ-HOS-2024-001" } });
  if (!hospital) {
    hospital = await prisma.hospital.create({
      data: {
        name: "City Care Hospital",
        registrationNumber: "GJ-HOS-2024-001",
        addressLine1: "123, Science City Road, Sola",
        city: "Ahmedabad",
        state: "Gujarat",
        pincode: "380060",
        phone: "+91 79 2685 0000",
        email: "admin@citycare.in",
        website: "https://citycare.in",
        isVerified: true,
        followUpValidityDays: 90,
        featureToggle: {
          create: {
            digitalPrescriptions: true,
            aiSummaries: true,
            queueSwapping: true,
            smsNotifications: true,
            onlinePayments: true,
            reviews: true,
            digitalCaseCards: true,
            campSystem: true,
            locationAwareAlerts: true,
            walkInRequiresPayment: false, // Direct confirm mode
          },
        },
        subscription: { create: { plan: "pro", billingCycle: "yearly" } },
      },
    });
    console.log(`  [created] Hospital: ${hospital.name} (${hospital.id})`);
  } else {
    console.log(`  [skip] Hospital already exists: ${hospital.name}`);
  }

  // ── 3. DEPARTMENTS ────────────────────────────────────────────────────────
  console.log("\n→ Departments");
  const deptData = [
    { name: "General OPD",  description: "General outpatient consultations" },
    { name: "Cardiology",   description: "Heart and cardiovascular care" },
    { name: "Pediatrics",   description: "Child and adolescent healthcare" },
  ];

  const departments: Record<string, { id: string; name: string }> = {};
  for (const d of deptData) {
    const existing = await prisma.department.findFirst({ where: { hospitalId: hospital.id, name: d.name } });
    if (existing) {
      console.log(`  [skip] Dept: ${d.name}`);
      departments[d.name] = existing;
    } else {
      const dept = await prisma.department.create({ data: { hospitalId: hospital.id, ...d } });
      departments[d.name] = dept;
      console.log(`  [created] Dept: ${dept.name}`);
    }
  }

  // ── 4. HOSPITAL OWNER ──────────────────────────────────────────────────────
  console.log("\n→ Owner");
  const ownerUser = await upsertUser({
    email: "owner@citycare.in", password: "Owner@123",
    name: "Dr. Rajesh Mehta", role: Role.OWNER, hospitalId: hospital.id, phone: "+91 98765 00001",
  });

  // ── 5. DOCTORS ────────────────────────────────────────────────────────────
  console.log("\n→ Doctors");
  const doctorData = [
    {
      email: "dr.sharma@citycare.in", password: "Doctor@123", name: "Dr. Priya Sharma",
      phone: "+91 98765 11111", dept: "General OPD",
      specialization: "General Medicine", qualification: "MBBS, MD",
      avgMins: 8, registrationNumber: "GJ-MED-12345",
      schedule: [
        { dayOfWeek: 1, startTime: "09:00", endTime: "17:00" },
        { dayOfWeek: 2, startTime: "09:00", endTime: "17:00" },
        { dayOfWeek: 3, startTime: "09:00", endTime: "17:00" },
        { dayOfWeek: 4, startTime: "09:00", endTime: "17:00" },
        { dayOfWeek: 5, startTime: "09:00", endTime: "17:00" },
        { dayOfWeek: 6, startTime: "09:00", endTime: "13:00" },
      ],
      breaks: [{ label: "Lunch", startTime: "13:00", endTime: "13:30" }],
    },
    {
      email: "dr.patel@citycare.in", password: "Doctor@123", name: "Dr. Arjun Patel",
      phone: "+91 98765 22222", dept: "Cardiology",
      specialization: "Interventional Cardiology", qualification: "MBBS, MD, DM (Cardiology)",
      avgMins: 15, registrationNumber: "GJ-MED-23456",
      schedule: [
        { dayOfWeek: 1, startTime: "10:00", endTime: "18:00" },
        { dayOfWeek: 2, startTime: "10:00", endTime: "18:00" },
        { dayOfWeek: 3, startTime: "10:00", endTime: "18:00" },
        { dayOfWeek: 4, startTime: "10:00", endTime: "18:00" },
        { dayOfWeek: 5, startTime: "10:00", endTime: "18:00" },
      ],
      breaks: [
        { label: "Lunch", startTime: "13:00", endTime: "14:00" },
        { label: "Prayer", startTime: "16:00", endTime: "16:15" },
      ],
    },
    {
      email: "dr.joshi@citycare.in", password: "Doctor@123", name: "Dr. Kavya Joshi",
      phone: "+91 98765 33333", dept: "Pediatrics",
      specialization: "Child Health & Development", qualification: "MBBS, DCH, MD (Pediatrics)",
      avgMins: 10, registrationNumber: "GJ-MED-34567",
      schedule: [
        { dayOfWeek: 1, startTime: "09:00", endTime: "14:00" },
        { dayOfWeek: 2, startTime: "09:00", endTime: "14:00" },
        { dayOfWeek: 3, startTime: "09:00", endTime: "14:00" },
        { dayOfWeek: 4, startTime: "09:00", endTime: "14:00" },
        { dayOfWeek: 5, startTime: "09:00", endTime: "14:00" },
        { dayOfWeek: 6, startTime: "09:00", endTime: "12:00" },
      ],
      breaks: [{ label: "Tea Break", startTime: "11:30", endTime: "11:45" }],
    },
  ];

  const doctorMap: Record<string, string> = {}; // email → doctor.id
  for (const d of doctorData) {
    const existingAuth = await prisma.userAuth.findUnique({ where: { email: d.email }, include: { user: { include: { doctor: true } } } });
    if (existingAuth?.user?.doctor) {
      console.log(`  [skip] Doctor: ${d.name}`);
      doctorMap[d.email] = existingAuth.user.doctor.id;
      continue;
    }

    const pwHash = await hashPw(d.password);
    const user = await prisma.user.create({
      data: {
        name: d.name, role: Role.DOCTOR, phone: d.phone, hospitalId: hospital.id,
        auth: { create: { email: d.email, passwordHash: pwHash } },
        doctor: {
          create: {
            hospitalId: hospital.id,
            departmentId: departments[d.dept].id,
            specialization: d.specialization,
            qualification: d.qualification,
            registrationNumber: d.registrationNumber,
            defaultAvgConsultMins: d.avgMins,
            schedules: { create: d.schedule },
            breaks: { create: d.breaks },
          },
        },
      },
      include: { doctor: true },
    });
    doctorMap[d.email] = user.doctor!.id;
    console.log(`  [created] Doctor: ${d.name}`);
  }

  // ── 6. RECEPTIONIST ───────────────────────────────────────────────────────
  console.log("\n→ Receptionist");
  const recepUser = await upsertUser({
    email: "recep@citycare.in", password: "Recep@123",
    name: "Meera Desai", role: Role.RECEPTIONIST, phone: "+91 98765 44444", hospitalId: hospital.id,
  });

  const existingRecep = await prisma.receptionist.findFirst({ where: { userId: recepUser.id } });
  if (!existingRecep) {
    const recep = await prisma.receptionist.create({
      data: {
        userId: recepUser.id, hospitalId: hospital.id,
        departments: {
          create: Object.values(departments).map(d => ({ departmentId: d.id })),
        },
      },
    });
    console.log(`  [created] Receptionist profile: ${recepUser.name}`);
  } else {
    console.log(`  [skip] Receptionist profile already exists`);
  }

  // ── 7. PATIENTS ───────────────────────────────────────────────────────────
  console.log("\n→ Patients");
  const patientData = [
    { email: "rahul.verma@gmail.com",  password: "Patient@123", name: "Rahul Verma",  phone: "+91 90001 11111" },
    { email: "sunita.nair@gmail.com",  password: "Patient@123", name: "Sunita Nair",  phone: "+91 90001 22222" },
    { email: "amit.shah@gmail.com",    password: "Patient@123", name: "Amit Shah",    phone: "+91 90001 33333" },
    { email: "priya.gupta@gmail.com",  password: "Patient@123", name: "Priya Gupta",  phone: "+91 90001 44444" },
    { email: "ravi.kumar@gmail.com",   password: "Patient@123", name: "Ravi Kumar",   phone: "+91 90001 55555" },
  ];

  const patientMap: Record<string, string> = {}; // email → patient.id
  for (const p of patientData) {
    const existing = await prisma.userAuth.findUnique({
      where: { email: p.email }, include: { user: { include: { patient: true } } },
    });
    if (existing?.user?.patient) {
      console.log(`  [skip] Patient: ${p.name}`);
      patientMap[p.email] = existing.user.patient.id;
      continue;
    }
    const pwHash = await hashPw(p.password);
    const user = await prisma.user.create({
      data: {
        name: p.name, role: Role.PATIENT, phone: p.phone,
        auth: { create: { email: p.email, passwordHash: pwHash } },
        patient: { create: { age: 25 + Math.floor(Math.random() * 40), gender: "Unknown" } },
      },
      include: { patient: true },
    });
    patientMap[p.email] = user.patient!.id;
    console.log(`  [created] Patient: ${p.name}`);
  }

  // ── 8. TODAY'S QUEUES + TOKENS ────────────────────────────────────────────
  console.log("\n→ Today's queues & tokens");
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const queueDefs = [
    { doctorEmail: "dr.sharma@citycare.in",  dept: "General OPD",  tokens: 6, strategy: "FIFO" as const },
    { doctorEmail: "dr.patel@citycare.in",   dept: "Cardiology",   tokens: 4, strategy: "FIFO" as const },
    { doctorEmail: "dr.joshi@citycare.in",   dept: "Pediatrics",   tokens: 5, strategy: "FIFO" as const },
  ];

  for (const qDef of queueDefs) {
    const doctorId = doctorMap[qDef.doctorEmail];
    if (!doctorId) continue;
    const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
    if (!doctor) continue;

    const existingQ = await prisma.queue.findFirst({ where: { doctorId, queueDate: today } });
    if (existingQ) {
      console.log(`  [skip] Queue for ${qDef.dept} already exists`);
      continue;
    }

    const queue = await prisma.queue.create({
      data: {
        hospitalId: hospital.id,
        departmentId: departments[qDef.dept].id,
        doctorId,
        queueDate: today,
        status: QueueStatus.ACTIVE,
        strategy: qDef.strategy,
        openedAt: new Date(),
      },
    });

    // Create tokens with realistic statuses
    const patientEmails = Object.keys(patientMap);
    const tokenStatuses: TokenStatus[] = [
      TokenStatus.COMPLETED,
      TokenStatus.ACTIVE,
      TokenStatus.CONFIRMED,
      TokenStatus.CONFIRMED,
      TokenStatus.REQUESTED,
      TokenStatus.REQUESTED,
    ].slice(0, qDef.tokens);

    for (let i = 0; i < qDef.tokens; i++) {
      const pEmail = patientEmails[i % patientEmails.length];
      const patientId = patientMap[pEmail];
      const status = tokenStatuses[i] ?? TokenStatus.CONFIRMED;
      const accessCode = `T${i + 1}SEED`;

      await prisma.token.create({
        data: {
          queueId: queue.id,
          patientId,
          tokenNo: i + 1,
          tokenType: i % 3 === 0 ? TokenType.WALKIN : TokenType.VIRTUAL,
          status,
          accessCode: accessCode,
          publicAccessCode: accessCode,
          purpose: i % 2 === 0 ? "Routine checkup and fever" : "Follow-up consultation",
          calledAt: status === TokenStatus.ACTIVE || status === TokenStatus.COMPLETED ? new Date(Date.now() - 15 * 60000) : null,
          completedAt: status === TokenStatus.COMPLETED ? new Date(Date.now() - 5 * 60000) : null,
          issuedAt: new Date(Date.now() - (qDef.tokens - i) * 20 * 60000),
        },
      });
    }

    // Add one emergency delay
    if (qDef.dept === "General OPD") {
      await prisma.emergencyDelay.create({
        data: {
          queueId: queue.id,
          addedByUserId: recepUser.id,
          reason: "Minor emergency procedure — patient stabilization in progress",
          delayMins: 15,
        },
      });
      await prisma.queue.update({
        where: { id: queue.id },
        data: { totalEmergencyDelayMins: 15 },
      });
    }

    console.log(`  [created] Queue: ${qDef.dept} (${qDef.tokens} tokens)`);
  }

  // ── 9. PAST VISITS + PRESCRIPTIONS + REVIEWS ──────────────────────────────
  console.log("\n→ Past visits, prescriptions, reviews");
  const pastVisitDef = {
    patientEmail: "rahul.verma@gmail.com",
    doctorEmail: "dr.sharma@citycare.in",
    dept: "General OPD",
  };

  const pastPatientId = patientMap[pastVisitDef.patientEmail];
  const pastDoctorId = doctorMap[pastVisitDef.doctorEmail];

  if (pastPatientId && pastDoctorId) {
    const existingReview = await prisma.review.findFirst({ where: { patientId: pastPatientId, hospitalId: hospital.id } });
    if (!existingReview) {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 7);
      pastDate.setHours(0, 0, 0, 0);

      // Past case
      const pastCase = await prisma.case.create({
        data: {
          patientId: pastPatientId,
          departmentId: departments[pastVisitDef.dept].id,
          hospitalId: hospital.id,
          validUntil: new Date(Date.now() + 83 * 24 * 60 * 60 * 1000),
        },
      });

      // Past visit
      const pastVisit = await prisma.visit.create({
        data: {
          caseId: pastCase.id,
          patientId: pastPatientId,
          hospitalId: hospital.id,
          doctorId: pastDoctorId,
          consultationFee: 400,
          completedAt: new Date(pastDate.getTime() + 11 * 3600000),
          createdAt: new Date(pastDate.getTime() + 9 * 3600000),
        },
      });

      // Prescription
      const prescription = await prisma.prescription.create({
        data: {
          visitId: pastVisit.id,
          doctorId: pastDoctorId,
          hospitalId: hospital.id,
          mode: "DIGITAL",
          notes: "Take adequate rest. Drink plenty of fluids. Avoid spicy food.",
          followUpDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          medicines: {
            create: [
              { name: "Paracetamol 500mg", dosage: "500mg", frequency: "3 times a day", duration: "5 days", instructions: "After meals" },
              { name: "Cetirizine 10mg",   dosage: "10mg",  frequency: "Once at bedtime", duration: "7 days", instructions: "May cause drowsiness" },
              { name: "Pantoprazole 40mg", dosage: "40mg",  frequency: "Once before breakfast", duration: "10 days", instructions: "30 minutes before food" },
            ],
          },
        },
      });

      // Review
      await prisma.review.create({
        data: {
          visitId: pastVisit.id,
          patientId: pastPatientId,
          hospitalId: hospital.id,
          doctorId: pastDoctorId,
          rating: 5,
          reviewText: "Excellent experience. Dr. Sharma was very thorough and explained everything clearly. The ZeroWait system made the queue completely stress-free!",
          isPublic: true,
        },
      });

      console.log(`  [created] Past visit + prescription + 5-star review`);
    } else {
      console.log(`  [skip] Past visit data already exists`);
    }
  }

  console.log("\n✅ Seed complete!\n");
  console.log("═══════════════════════════════════════════════════");
  console.log("  DEMO LOGIN CREDENTIALS");
  console.log("═══════════════════════════════════════════════════");
  console.log("  Admin:        admin@zerowait.dev        / Admin@123");
  console.log("  Hospital Owner: owner@citycare.in       / Owner@123");
  console.log("  Receptionist: recep@citycare.in         / Recep@123");
  console.log("  Doctor (OPD): dr.sharma@citycare.in     / Doctor@123");
  console.log("  Doctor (Cardio): dr.patel@citycare.in   / Doctor@123");
  console.log("  Doctor (Peds): dr.joshi@citycare.in     / Doctor@123");
  console.log("  Patient:      rahul.verma@gmail.com     / Patient@123");
  console.log("═══════════════════════════════════════════════════\n");
}

main()
  .catch((e) => { console.error("❌ Seed failed:", e); process.exit(1); })
  .finally(() => prisma.$disconnect());
