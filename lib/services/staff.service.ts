import { prisma } from "../prisma";
import { hashPassword } from "../auth";

export type StaffPositionKey =
  | "ADMIN"
  | "LEGAL_STAFF"
  | "NOTARIS_ASSISTANT"
  | "FINANCE"
  | "CUSTOMER_SERVICE";

export const POSITION_LABELS: Record<StaffPositionKey, string> = {
  ADMIN: "Admin",
  LEGAL_STAFF: "Legal Staff",
  NOTARIS_ASSISTANT: "Asisten Notaris",
  FINANCE: "Keuangan",
  CUSTOMER_SERVICE: "Customer Service",
};

export type CreateStaffInput = {
  tenantId: string;
  email: string;
  password: string;
  position?: StaffPositionKey;
};

export type PlanLimits = {
  maxStaff: number;
  maxTransaksi: number | null;
  source: "subscription" | "tenant";
};

export async function getCurrentPlan(tenantId: string): Promise<PlanLimits> {
  const subscription = await prisma.subscription.findFirst({
    where: { tenantId, status: "ACTIVE" },
    include: { plan: true },
    orderBy: { startDate: "desc" },
  });

  if (subscription?.plan) {
    return {
      maxStaff: subscription.plan.maxStaff,
      maxTransaksi: subscription.plan.maxTransaksi,
      source: "subscription",
    };
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { staffLimit: true },
  });

  return {
    maxStaff: tenant?.staffLimit ?? 1,
    maxTransaksi: null,
    source: "tenant",
  };
}

export async function countStaff(tenantId: string): Promise<number> {
  return prisma.user.count({
    where: { tenantId, role: "STAFF" },
  });
}

export async function createStaff(input: CreateStaffInput) {
  const { tenantId, email, password, position } = input;

  const plan = await getCurrentPlan(tenantId);
  const currentCount = await countStaff(tenantId);

  if (currentCount >= plan.maxStaff) {
    throw new Error(
      `Limit staff tercapai (${currentCount}/${plan.maxStaff}), silakan upgrade paket`
    );
  }

  const suffix = Math.random().toString(36).slice(2, 6);
  const username = `staff-${suffix}`;

  const hashed = await hashPassword(password);

  const staff = await prisma.user.create({
    data: {
      tenantId,
      email,
      username,
      password: hashed,
      provider: "EMAIL",
      role: "STAFF",
      position: position ?? null,
    },
  });

  return staff;
}

export async function deleteStaff(staffId: string, tenantId: string) {
  const staff = await prisma.user.findFirst({
    where: { id: staffId, tenantId, role: "STAFF" },
  });

  if (!staff) {
    throw new Error("Staff tidak ditemukan atau bukan milik tenant ini.");
  }

  await prisma.user.delete({ where: { id: staffId } });
  return true;
}

export async function listStaff(tenantId: string) {
  return prisma.user.findMany({
    where: { tenantId, role: "STAFF" },
    select: {
      id: true,
      email: true,
      username: true,
      position: true,
      phone: true,
      isActive: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
}
