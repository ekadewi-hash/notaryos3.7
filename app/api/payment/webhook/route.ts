import { NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const {
      order_id,
      status_code,
      gross_amount,
      signature_key,
      transaction_status,
    } = body;

    // ========================
    // SIGNATURE VALIDATION
    // ========================

    const serverKey = process.env.MIDTRANS_SERVER_KEY;
    if (!serverKey) {
      console.error("MIDTRANS_SERVER_KEY is not set");
      return NextResponse.json({ error: "Server misconfiguration" }, { status: 500 });
    }

    const expectedHash = crypto
      .createHash("sha512")
      .update(order_id + status_code + gross_amount + serverKey)
      .digest("hex");

    if (expectedHash !== signature_key) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 403 });
    }

    // ========================
    // PARSE ORDER ID (DYNAMIC)
    // ========================
    // Format: ${planName}-${tenantId}-${timestamp}
    // Example: BASIC-cldxxx123-1700000000000

    const parts = (order_id as string).split("-");
    if (parts.length < 3) {
      return NextResponse.json({ error: "Invalid order_id format" }, { status: 400 });
    }

    const planName = parts[0].toUpperCase();
    const tenantId = parts[1];

    // ========================
    // HANDLE SUCCESS PAYMENT
    // ========================

    if (transaction_status === "settlement" || transaction_status === "capture") {
      const now = new Date();
      const endDate = new Date();
      endDate.setDate(endDate.getDate() + 30);

      // Verify the tenant exists
      const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
      if (!tenant) {
        console.error(`Webhook: tenant not found for id=${tenantId}`);
        return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
      }

      // Look up the SubscriptionPlan by name
      const subscriptionPlan = await prisma.subscriptionPlan.findFirst({
        where: { name: { equals: planName, mode: "insensitive" } },
      });

      // Update Tenant.plan enum to reflect the new plan
      const planEnum = ["FREE", "BASIC", "PRO", "BUSINESS", "ENTERPRISE"].includes(planName)
        ? (planName as "FREE" | "BASIC" | "PRO" | "BUSINESS" | "ENTERPRISE")
        : null;

      if (planEnum) {
        await prisma.tenant.update({
          where: { id: tenantId },
          data: { plan: planEnum },
        });
      }

      // Deactivate any existing active subscriptions for this tenant
      await prisma.subscription.updateMany({
        where: { tenantId, status: "ACTIVE" },
        data: { status: "INACTIVE", endDate: now },
      });

      // Create a new active subscription record
      if (subscriptionPlan) {
        await prisma.subscription.create({
          data: {
            tenantId,
            planId: subscriptionPlan.id,
            status: "ACTIVE",
            startDate: now,
            endDate,
          },
        });
      }

      // Record the invoice
      await prisma.invoice.create({
        data: {
          tenantId,
          orderId: order_id,
          amount: Number(gross_amount),
          status: "PAID",
          paymentMethod: "MIDTRANS",
          planName,
        },
      });

      console.log(`Webhook: payment success — tenant=${tenantId}, plan=${planName}, order=${order_id}`);
    }

    return NextResponse.json({ message: "Webhook OK" });
  } catch (error) {
    console.error("Webhook error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
