import { prisma } from "../config/prisma";
import { Role, Prisma } from "@prisma/client";

// Use Prisma's generated input type to ensure type safety
type AuditParams = Omit<Prisma.AuditLogCreateInput, "hospital" | "actor"> & {
  hospitalId?: string;
  actorId?: string;
  actorRole?: Role;
};

export async function audit(params: {
  action: string;
  hospitalId?: string;
  actorId?: string;
  actorRole?: Role;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        action: params.action,
        hospitalId: params.hospitalId,
        actorId: params.actorId,
        actorRole: params.actorRole,
        entityType: params.entityType,
        entityId: params.entityId,
        metadata: params.metadata as Prisma.InputJsonValue ?? Prisma.JsonNull,
        ipAddress: params.ipAddress,
      },
    });
  } catch (err) {
    // Audit logging must never crash the main request flow
    console.error("[Audit] Log failed:", err);
  }
}
