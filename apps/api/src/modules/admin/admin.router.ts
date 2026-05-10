import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { Role } from "@prisma/client";
import { validate } from "../../middlewares/validate";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { createStaffUser } from "../auth/auth.service";
import { ok, created, badRequest, param } from "../../utils/response";
import { audit } from "../../utils/audit";

const router = Router();

// All admin routes require ADMIN role
router.use(authenticate, authorize(Role.ADMIN));

// ── HOSPITAL MANAGEMENT ───────────────────────────────────────────────────────

router.post("/hospitals",
  validate(z.object({
    name: z.string().min(2),
    registrationNumber: z.string().min(5),
    addressLine1: z.string(),
    city: z.string(),
    state: z.string(),
    pincode: z.string().length(6),
    phone: z.string(),
    email: z.string().email(),
    followUpValidityDays: z.number().int().min(1).default(90),
  })),
  async (req, res) => {
    try {
      const hospital = await prisma.hospital.create({
        data: {
          ...req.body,
          featureToggle: { create: {} },        // defaults
          subscription: { create: {} },          // free plan
        },
        include: { featureToggle: true, subscription: true },
      });
      created(res, hospital, "Hospital onboarded");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

router.get("/hospitals", async (_req, res) => {
  const hospitals = await prisma.hospital.findMany({
    include: {
      _count: { select: { departments: true, users: true } },
      featureToggle: true,
      subscription: true,
    },
    orderBy: { createdAt: "desc" },
  });
  ok(res, hospitals);
});

router.get("/hospitals/:id", async (req, res) => {
  try {
    const hospital = await prisma.hospital.findUnique({
      where: { id: param(req, "id") },
      include: {
        featureToggle: true,
        subscription: true,
        departments: {
          include: {
            _count: { select: { doctors: true } },
            doctors: {
              include: { user: { select: { name: true, phone: true } }, schedules: true, breaks: true },
            },
          },
          orderBy: { name: "asc" },
        },
        users: {
          where: { role: { in: ["RECEPTIONIST", "DOCTOR", "OWNER"] } },
          include: { auth: { select: { email: true } } },
          orderBy: { role: "asc" },
        },
        _count: { select: { departments: true, users: true, camps: true } },
      },
    });
    if (!hospital) return res.status(404).json({ success: false, error: "Hospital not found" });
    ok(res, hospital);
  } catch (err: unknown) { res.status(500).json({ success: false, error: (err as Error).message }); }
});

// Audit-logs GET is defined below (line ~215) to keep it grouped with the others.

router.patch("/hospitals/:id/verify", async (req, res) => {
  const hospital = await prisma.hospital.update({ where: { id: param(req, "id") }, data: { isVerified: true } });
  await audit({
    action: "HOSPITAL_VERIFIED",
    hospitalId: hospital.id,
    actorId: req.user?.userId,
    actorRole: req.user?.role as Role,
    entityType: "Hospital",
    entityId: hospital.id,
  });
  ok(res, hospital, "Hospital verified");
});

// ── DEPARTMENT MANAGEMENT ─────────────────────────────────────────────────────

router.post("/hospitals/:hospitalId/departments",
  validate(z.object({ name: z.string().min(2), description: z.string().optional() })),
  async (req, res) => {
    try {
      const dept = await prisma.department.create({ data: { hospitalId: param(req, "hospitalId"), ...req.body } });
      await audit({
        action: "DEPARTMENT_ADDED",
        hospitalId: param(req, "hospitalId"),
        actorId: req.user?.userId,
        actorRole: req.user?.role as Role,
        entityType: "Department",
        entityId: dept.id,
        metadata: { name: dept.name },
      });
      created(res, dept);
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// ── DOCTOR MANAGEMENT ─────────────────────────────────────────────────────────

router.post("/hospitals/:hospitalId/doctors",
  validate(z.object({
    email: z.string().email(),
    password: z.string().min(8),
    name: z.string().min(2),
    phone: z.string().optional(),
    departmentId: z.string().cuid(),
    specialization: z.string(),
    qualification: z.string(),
    defaultAvgConsultMins: z.number().int().min(1).max(120).default(10),
    schedule: z.array(z.object({
      dayOfWeek: z.number().int().min(0).max(6),
      startTime: z.string().regex(/^\d{2}:\d{2}$/),
      endTime: z.string().regex(/^\d{2}:\d{2}$/),
    })).optional(),
    breaks: z.array(z.object({
      label: z.string().default("Break"),
      startTime: z.string().regex(/^\d{2}:\d{2}$/),
      endTime: z.string().regex(/^\d{2}:\d{2}$/),
    })).optional(),
  })),
  async (req, res) => {
    try {
      const { email, password, name, phone, departmentId, specialization, qualification, defaultAvgConsultMins, schedule, breaks } = req.body;

      const user = await createStaffUser({ email, password, name, phone, role: Role.DOCTOR, hospitalId: param(req, "hospitalId") });

      const doctor = await prisma.doctor.create({
        data: {
          userId: user.id,
          hospitalId: param(req, "hospitalId"),
          departmentId,
          specialization,
          qualification,
          defaultAvgConsultMins,
          schedules: schedule ? { create: schedule } : undefined,
          breaks: breaks ? { create: breaks.map((b: { label?: string; startTime: string; endTime: string }) => ({ ...b })) } : undefined,
        },
        include: { user: { select: { name: true } }, schedules: true, breaks: true },
      });
      await audit({
        action: "DOCTOR_ADDED",
        hospitalId: param(req, "hospitalId"),
        actorId: req.user?.userId,
        actorRole: req.user?.role as Role,
        entityType: "Doctor",
        entityId: doctor.id,
        metadata: { name: user.name, specialization, departmentId },
      });
      created(res, doctor, "Doctor configured");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// ── RECEPTIONIST MANAGEMENT ───────────────────────────────────────────────────

router.post("/hospitals/:hospitalId/receptionists",
  validate(z.object({
    email: z.string().email(),
    password: z.string().min(8),
    name: z.string().min(2),
    phone: z.string().optional(),
    departmentIds: z.array(z.string().cuid()).min(1),
  })),
  async (req, res) => {
    try {
      const { email, password, name, phone, departmentIds } = req.body;
      const user = await createStaffUser({ email, password, name, phone, role: Role.RECEPTIONIST, hospitalId: param(req, "hospitalId") });

      const receptionist = await prisma.receptionist.create({
        data: {
          userId: user.id,
          hospitalId: param(req, "hospitalId"),
          departments: { create: departmentIds.map((id: string) => ({ departmentId: id })) },
        },
        include: { departments: { include: { department: { select: { name: true } } } } },
      });
      await audit({
        action: "RECEPTIONIST_ADDED",
        hospitalId: param(req, "hospitalId"),
        actorId: req.user?.userId,
        actorRole: req.user?.role as Role,
        entityType: "Receptionist",
        entityId: receptionist.id,
        metadata: { name: user.name, departmentIds },
      });
      created(res, receptionist, "Receptionist configured");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// ── FEATURE TOGGLES ───────────────────────────────────────────────────────────

router.patch("/hospitals/:hospitalId/features",
  validate(z.object({
    digitalPrescriptions: z.boolean().optional(),
    aiSummaries: z.boolean().optional(),
    queueSwapping: z.boolean().optional(),
    smsNotifications: z.boolean().optional(),
    onlinePayments: z.boolean().optional(),
    reviews: z.boolean().optional(),
    digitalCaseCards: z.boolean().optional(),
    conversationRecording: z.boolean().optional(),
    campSystem: z.boolean().optional(),
    locationAwareAlerts: z.boolean().optional(),
    walkInRequiresPayment: z.boolean().optional(),
  })),
  async (req, res) => {
    const hospitalId = param(req, "hospitalId");
    const features = await prisma.featureToggle.update({
      where: { hospitalId },
      data: req.body,
    });
    await audit({
      action: "FEATURE_UPDATE",
      hospitalId,
      actorId: req.user?.userId,
      actorRole: req.user?.role as Role,
      entityType: "FeatureToggle",
      entityId: features.id,
      metadata: req.body as Record<string, unknown>,
    });
    ok(res, features, "Features updated");
  }
);

// ── AUDIT LOGS ────────────────────────────────────────────────────────────────

router.get("/hospitals/:hospitalId/audit-logs", async (req, res) => {
  const logs = await prisma.auditLog.findMany({
    where: { hospitalId: param(req, "hospitalId") },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { actor: { select: { name: true, role: true } } },
  });
  ok(res, logs);
});

export default router;


