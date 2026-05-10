import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { Role } from "@prisma/client";
import { validate } from "../../middlewares/validate";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { param, ok, created, badRequest, notFound } from "../../utils/response";

const router = Router();

// Submit review (patient — only after completed visit)
router.post("/",
  authenticate, authorize(Role.PATIENT),
  validate(z.object({
    visitId: z.string().cuid(),
    rating: z.number().int().min(1).max(5),
    reviewText: z.string().max(1000).optional(),
  })),
  async (req, res) => {
    try {
      const { visitId, rating, reviewText } = req.body;

      // Verify visit belongs to patient and is completed
      const visit = await prisma.visit.findFirst({
        where: { id: visitId, patientId: req.user!.userId, completedAt: { not: null } },
      });
      if (!visit) return badRequest(res, "Visit not found or not completed");

      // Enforce written review for low ratings
      if (rating < 3 && !reviewText?.trim()) {
        return badRequest(res, "A written review is required for ratings below 3 stars");
      }

      const existing = await prisma.review.findUnique({ where: { visitId } });
      if (existing) return badRequest(res, "You have already reviewed this visit");

      const review = await prisma.review.create({
        data: {
          visitId,
          patientId: req.user!.userId,
          hospitalId: visit.hospitalId,
          doctorId: visit.doctorId,
          rating,
          reviewText,
          isPublic: rating >= 3, // private if below 3
        },
      });
      created(res, review, "Review submitted");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// Public reviews for hospital
router.get("/hospital/:hospitalId", async (req, res) => {
  const { page = "1", limit = "10" } = req.query as Record<string, string>;
  const skip = (Number(page) - 1) * Number(limit);

  const [reviews, total] = await Promise.all([
    prisma.review.findMany({
      where: { hospitalId: param(req, "hospitalId"), isPublic: true },
      orderBy: { createdAt: "desc" },
      skip, take: Number(limit),
      select: { rating: true, reviewText: true, createdAt: true, doctorId: true },
    }),
    prisma.review.count({ where: { hospitalId: param(req, "hospitalId"), isPublic: true } }),
  ]);

  const avgRating = await prisma.review.aggregate({
    where: { hospitalId: param(req, "hospitalId") },
    _avg: { rating: true },
  });

  ok(res, reviews, undefined, { total, page: Number(page), avgRating: avgRating._avg.rating });
});

// Private reviews (owner/admin)
router.get("/hospital/:hospitalId/private",
  authenticate, authorize(Role.OWNER, Role.ADMIN),
  async (req, res) => {
    const reviews = await prisma.review.findMany({
      where: { hospitalId: param(req, "hospitalId"), isPublic: false },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    ok(res, reviews);
  }
);

export default router;



