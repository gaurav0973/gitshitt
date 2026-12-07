import { and, eq, ne, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { payments, users } from "@/db/schema";
import { getWebhookSecret } from "@/lib/dodo";
import { verifyDodoWebhook } from "@/lib/webhookVerify";

interface DodoWebhookEvent {
  type?: string;
  data?: {
    payment_id?: string;
    total_amount?: number;
    currency?: string;
    is_partial?: boolean;
    metadata?: {
      userId?: string;
    };
  };
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const secret = getWebhookSecret();

  // Misconfiguration: respond non-2xx so Dodo keeps retrying until the secret is set.
  if (!secret) {
    console.error("Dodo webhook secret is not configured");
    return NextResponse.json(
      { error: "Webhook not configured" },
      { status: 500 },
    );
  }

  const verified = verifyDodoWebhook(
    rawBody,
    {
      webhookId: request.headers.get("webhook-id") ?? "",
      webhookSignature: request.headers.get("webhook-signature") ?? "",
      webhookTimestamp: request.headers.get("webhook-timestamp") ?? "",
    },
    secret,
  );

  if (!verified) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event: DodoWebhookEvent;
  try {
    event = JSON.parse(rawBody) as DodoWebhookEvent;
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  if (
    event.type === "refund.succeeded" ||
    event.type === "dispute.lost" ||
    event.type === "dispute.accepted"
  ) {
    // A partial refund keeps Pro. Revoke only when Dodo says it is a full one.
    if (event.type === "refund.succeeded" && event.data?.is_partial !== false) {
      console.warn(
        "Dodo refund not marked as full, Pro kept",
        event.data?.payment_id,
      );
      return NextResponse.json({ received: true, ignored: true });
    }
    return revokePro(event.data?.payment_id);
  }

  if (event.type !== "payment.succeeded" && event.type !== "payment.failed") {
    return NextResponse.json({ received: true });
  }

  const paymentId = event.data?.payment_id;
  const userId = event.data?.metadata?.userId;

  // Retrying won't fix a payload without our metadata, so acknowledge it.
  if (!paymentId || !userId) {
    console.error(
      "Dodo webhook missing payment_id or metadata.userId",
      event.type,
    );
    return NextResponse.json({ received: true, ignored: true });
  }

  const paymentRow = {
    userId,
    dodoPaymentId: paymentId,
    amountPaise: event.data?.total_amount ?? 14900,
    currency: event.data?.currency ?? "INR",
  };

  if (event.type === "payment.succeeded") {
    // Both writes are idempotent and run atomically, so Dodo retries and
    // out-of-order deliveries (e.g. failed arriving before succeeded) are safe.
    await db.batch([
      db
        .insert(payments)
        .values({ ...paymentRow, status: "succeeded" })
        .onConflictDoUpdate({
          target: payments.dodoPaymentId,
          set: { status: "succeeded", amountPaise: paymentRow.amountPaise },
          setWhere: ne(payments.status, "refunded"),
        }),
      db
        .update(users)
        .set({
          isPro: true,
          proGrantedAt: sql`coalesce(${users.proGrantedAt}, now())`,
          updatedAt: new Date(),
        })
        // A late retry must not give Pro back after a refund
        .where(
          and(
            eq(users.id, userId),
            sql`exists (select 1 from ${payments} where ${payments.dodoPaymentId} = ${paymentId} and ${payments.status} = 'succeeded')`,
          ),
        ),
    ]);
  } else {
    // Never downgrade a payment that already succeeded.
    await db
      .insert(payments)
      .values({ ...paymentRow, status: "failed" })
      .onConflictDoNothing({ target: payments.dodoPaymentId });
  }

  return NextResponse.json({ received: true });
}

// Refund and dispute events are matched on payment_id, not on our metadata.
async function revokePro(paymentId: string | undefined) {
  if (!paymentId) {
    console.error("Dodo refund or dispute webhook missing payment_id");
    return NextResponse.json({ received: true, ignored: true });
  }

  const [payment] = await db
    .select({ userId: payments.userId })
    .from(payments)
    .where(eq(payments.dodoPaymentId, paymentId))
    .limit(1);

  // The success event may not have arrived yet, so ask Dodo to retry
  if (!payment) {
    return NextResponse.json({ error: "Unknown payment" }, { status: 409 });
  }

  await db.batch([
    db
      .update(payments)
      .set({ status: "refunded" })
      .where(eq(payments.dodoPaymentId, paymentId)),
    db
      .update(users)
      .set({ isPro: false, proGrantedAt: null, updatedAt: new Date() })
      .where(
        and(
          eq(users.id, payment.userId),
          // Another successful payment still counts
          sql`not exists (select 1 from ${payments} where ${payments.userId} = ${payment.userId} and ${payments.status} = 'succeeded')`,
        ),
      ),
  ]);

  return NextResponse.json({ received: true });
}
