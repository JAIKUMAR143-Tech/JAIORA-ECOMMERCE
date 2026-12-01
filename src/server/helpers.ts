import { desc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  notifications,
  payoutRequests,
  sellerLedgerEntries,
  users,
} from '../db/schema.ts';
import { sendJaioraEmail } from './email.ts';
import { toNumber } from './security.ts';

export async function createNotification(params: {
  userId: number;
  title: string;
  message: string;
  type: string;
  link?: string;
  emailTo?: string;
}): Promise<void> {
  try {
    await db.insert(notifications).values({
      userId: params.userId,
      title: params.title,
      message: params.message,
      type: params.type,
      link: params.link ?? null,
      isRead: false,
      emailDispatched: Boolean(params.emailTo),
    });

    if (params.emailTo) {
      await sendJaioraEmail({
        to: params.emailTo,
        subject: params.title,
        body: params.message,
      });
    }
  } catch (err) {
    console.error('Notification write failed:', err);
  }
}

export async function notifyAdmins(params: {
  title: string;
  message: string;
  type: string;
  link?: string;
}): Promise<void> {
  try {
    const admins = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.role, 'ADMIN'));

    for (const admin of admins) {
      await createNotification({
        userId: admin.id,
        title: params.title,
        message: params.message,
        type: params.type,
        link: params.link,
        emailTo: admin.email,
      });
    }
  } catch (err) {
    console.error('Admin notification failed:', err);
  }
}

export async function recordAuditLog(params: {
  actorId?: number | null;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string | number;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorId: params.actorId ?? null,
      actorEmail: params.actorEmail,
      action: params.action,
      entityType: params.entityType,
      entityId: String(params.entityId),
      details: params.details ?? {},
    });
  } catch (err) {
    console.error('Audit log write failed:', err);
  }
}

export interface SellerFinancialSummary {
  totalSales: number;
  grossEarnings: number;
  platformCommission: number;
  refundAdjustments: number;
  otherAdjustments: number;
  netEarnings: number;
  recordedPaidPayout: number;
  pendingPayout: number;
  availableBalance: number;
  ledgerEntries: Array<typeof sellerLedgerEntries.$inferSelect>;
  payouts: Array<typeof payoutRequests.$inferSelect>;
}

export async function computeSellerFinancials(
  sellerId: number
): Promise<SellerFinancialSummary> {
  const entries = await db
    .select()
    .from(sellerLedgerEntries)
    .where(eq(sellerLedgerEntries.sellerId, sellerId))
    .orderBy(desc(sellerLedgerEntries.createdAt));

  const payouts = await db
    .select()
    .from(payoutRequests)
    .where(eq(payoutRequests.sellerId, sellerId))
    .orderBy(desc(payoutRequests.createdAt));

  let grossEarnings = 0;
  let platformCommission = 0;
  let refundAdjustments = 0;
  let otherAdjustments = 0;
  let recordedPaidPayout = 0;

  for (const e of entries) {
    const amt = toNumber(e.amount);
    switch (e.entryType) {
      case 'GROSS_SALE':
        grossEarnings += amt;
        break;
      case 'COMMISSION_FEE':
        platformCommission += Math.abs(amt);
        break;
      case 'REFUND_ADJUSTMENT':
        refundAdjustments += amt;
        break;
      case 'OTHER_ADJUSTMENT':
        otherAdjustments += amt;
        break;
      case 'PAYOUT_RECORDED':
        recordedPaidPayout += Math.abs(amt);
        break;
    }
  }

  const netEarnings =
    Math.round(
      (grossEarnings - platformCommission + refundAdjustments + otherAdjustments) * 100
    ) / 100;

  const pendingPayout = payouts
    .filter((p) => p.status === 'Payout Requested' || p.status === 'Payout Approved')
    .reduce((sum, p) => sum + toNumber(p.amount), 0);

  const availableBalance = Math.max(
    0,
    Math.round((netEarnings - recordedPaidPayout - pendingPayout) * 100) / 100
  );

  return {
    totalSales: Math.round(grossEarnings * 100) / 100,
    grossEarnings: Math.round(grossEarnings * 100) / 100,
    platformCommission: Math.round(platformCommission * 100) / 100,
    refundAdjustments: Math.round(refundAdjustments * 100) / 100,
    otherAdjustments: Math.round(otherAdjustments * 100) / 100,
    netEarnings,
    recordedPaidPayout: Math.round(recordedPaidPayout * 100) / 100,
    pendingPayout: Math.round(pendingPayout * 100) / 100,
    availableBalance,
    ledgerEntries: entries,
    payouts,
  };
}

export async function getUnreadNotificationCount(userId: number): Promise<number> {
  const rows = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(eq(notifications.userId, userId));
  return rows.length;
}

export async function getSupportAgentIds(): Promise<number[]> {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.role, ['ADMIN', 'SUPPORT_AGENT']));
  return rows.map((r) => r.id);
}
