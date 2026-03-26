export type PlanKey = "FREE" | "BASIC" | "PRO" | "BUSINESS" | "ENTERPRISE";

export const PLAN_CONFIG: Record<
  PlanKey,
  { maxStaff: number; maxTransactions?: number; price?: number }
> = {
  FREE: { maxStaff: 1, maxTransactions: 5, price: 0 },
  BASIC: { maxStaff: 3, price: 190000 },
  PRO: { maxStaff: 6, price: 290000 },
  BUSINESS: { maxStaff: 10, price: 390000 },
  ENTERPRISE: { maxStaff: 20, price: 490000 },
};
