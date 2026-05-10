import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth";
import { Role } from "@prisma/client";
import { validate } from "../../middlewares/validate";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { ok, created, badRequest } from "../../utils/response";

const router = Router();

// Create camp (owner/admin)
router.post("/",
  authenticate, authorize(Role.OWNER, Role.ADMIN),
  validate(z.object({
    title: z.string().min(5),
    description: z.string().min(20),
    venue: z.string().min(5),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
    startDate: z.string().datetime(),
    endDate: z.string().datetime(),
  })),
  async (req, res) => {
    try {
      const camp = await prisma.camp.create({
        data: { ...req.body, hospitalId: req.user!.hospitalId!, startDate: new Date(req.body.startDate), endDate: new Date(req.body.endDate) },
      });
      created(res, camp, "Camp created");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// Public: list upcoming camps (with optional location filter)
router.get("/upcoming", async (req, res) => {
  const { lat, lng, radius = "50" } = req.query as Record<string, string>;
  const camps = await prisma.camp.findMany({
    where: { isActive: true, startDate: { gte: new Date() } },
    include: { hospital: { select: { name: true, city: true } } },
    orderBy: { startDate: "asc" },
    take: 20,
  });

  // If location provided, sort by distance
  if (lat && lng) {
    const userLat = parseFloat(lat);
    const userLng = parseFloat(lng);
    const maxKm = parseFloat(radius);
    const filtered = camps.filter((c) => {
      if (!c.latitude || !c.longitude) return true;
      const dist = haversineKm(userLat, userLng, c.latitude, c.longitude);
      return dist <= maxKm;
    });
    return ok(res, filtered);
  }

  ok(res, camps);
});

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default router;
