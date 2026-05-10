import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { Role } from "@prisma/client";
import { validate } from "../../middlewares/validate";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { ok, created, badRequest, param } from "../../utils/response";

const router = Router();

// Create/update prescription (doctor or receptionist)
router.post("/",
  authenticate, authorize(Role.DOCTOR, Role.RECEPTIONIST),
  validate(z.object({
    visitId: z.string().cuid(),
    mode: z.enum(["DIGITAL", "PHYSICAL"]).default("DIGITAL"),
    notes: z.string().optional(),
    followUpDate: z.string().datetime().optional(),
    medicines: z.array(z.object({
      name: z.string().min(1),
      dosage: z.string().min(1),
      frequency: z.string().min(1),
      duration: z.string().min(1),
      instructions: z.string().optional(),
    })).min(1),
  })),
  async (req, res) => {
    try {
      const visit = await prisma.visit.findUnique({ where: { id: req.body.visitId }, select: { hospitalId: true, doctorId: true } });
      if (!visit) return badRequest(res, "Visit not found");

      const prescription = await prisma.prescription.create({
        data: {
          visitId: req.body.visitId,
          doctorId: visit.doctorId ?? req.user!.userId,
          hospitalId: visit.hospitalId,
          mode: req.body.mode,
          notes: req.body.notes,
          followUpDate: req.body.followUpDate ? new Date(req.body.followUpDate) : undefined,
          medicines: { create: req.body.medicines },
        },
        include: { medicines: true, doctor: { include: { user: { select: { name: true } } } } },
      });
      created(res, prescription, "Prescription created");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// Get prescriptions for a patient
router.get("/patient/:patientId", authenticate, async (req, res) => {
  const prescriptions = await prisma.prescription.findMany({
    where: { visit: { patientId: param(req, "patientId") } },
    include: { medicines: true, doctor: { include: { user: { select: { name: true } } } }, visit: { select: { createdAt: true } } },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  ok(res, prescriptions);
});

// Get prescription by visit
router.get("/visit/:visitId", authenticate, async (req, res) => {
  const prescriptions = await prisma.prescription.findMany({
    where: { visitId: param(req, "visitId") },
    include: { medicines: true },
  });
  ok(res, prescriptions);
});

export default router;
