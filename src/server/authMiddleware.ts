import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { sellers, users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifyAccessToken } from './security.ts';

export type UserRole = 'CUSTOMER' | 'SELLER' | 'ADMIN' | 'SUPPORT_AGENT';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  authProvider: string;
  isEmailVerified: boolean;
  isActive: boolean;
  avatarUrl: string | null;
  sellerId?: number | null;
  sellerApprovalStatus?: string | null;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

const INITIAL_ADMIN_EMAIL = 'jaikumarjaikumar6138@gmail.com';

async function loadUserWithSeller(userRow: typeof users.$inferSelect): Promise<AuthenticatedUser> {
  const sellerRows = await db
    .select({
      id: sellers.id,
      approvalStatus: sellers.approvalStatus,
    })
    .from(sellers)
    .where(eq(sellers.userId, userRow.id))
    .limit(1);

  return {
    id: userRow.id,
    uid: userRow.uid,
    fullName: userRow.fullName,
    email: userRow.email,
    phone: userRow.phone,
    role: userRow.role as UserRole,
    authProvider: userRow.authProvider,
    isEmailVerified: userRow.isEmailVerified,
    isActive: userRow.isActive,
    avatarUrl: userRow.avatarUrl,
    sellerId: sellerRows[0]?.id ?? null,
    sellerApprovalStatus: sellerRows[0]?.approvalStatus ?? null,
  };
}

async function resolveBearerToken(token: string): Promise<AuthenticatedUser | null> {
  // 1. Try JAIORA JWT access token first
  const jwtPayload = verifyAccessToken(token);
  if (jwtPayload) {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.id, jwtPayload.userId))
      .limit(1);
    if (!rows[0] || !rows[0].isActive) return null;
    return loadUserWithSeller(rows[0]);
  }

  // 2. Fall back to Firebase ID token verification (Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase().trim();
    if (!email) return null;

    // Check if user exists by email first (handles linking existing email user with Google)
    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existingByEmail[0]) {
      const existing = existingByEmail[0];
      if (!existing.isActive) return null;
      const shouldPromoteAdmin =
        email === INITIAL_ADMIN_EMAIL && existing.role !== 'ADMIN';
      if (
        existing.uid !== decoded.uid ||
        !existing.isEmailVerified ||
        shouldPromoteAdmin
      ) {
        const updated = await db
          .update(users)
          .set({
            uid: decoded.uid,
            isEmailVerified: true,
            avatarUrl: decoded.picture || existing.avatarUrl,
            role: shouldPromoteAdmin ? 'ADMIN' : existing.role,
            updatedAt: new Date(),
          })
          .where(eq(users.id, existing.id))
          .returning();
        return loadUserWithSeller(updated[0]);
      }
      return loadUserWithSeller(existing);
    }

    const assignedRole: UserRole =
      email === INITIAL_ADMIN_EMAIL ? 'ADMIN' : 'CUSTOMER';

    const upserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        fullName: decoded.name || email.split('@')[0] || 'JAIORA Member',
        email,
        role: assignedRole,
        authProvider: 'google',
        isEmailVerified: true,
        isActive: true,
        avatarUrl: decoded.picture || null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          fullName: decoded.name || email.split('@')[0] || 'JAIORA Member',
          isEmailVerified: true,
          avatarUrl: decoded.picture || null,
          updatedAt: new Date(),
        },
      })
      .returning();

    return loadUserWithSeller(upserted[0]);
  } catch {
    return null;
  }
}

export async function optionalAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      try {
        const user = await resolveBearerToken(token);
        if (user) {
          req.authUser = user;
        }
      } catch (err) {
        console.error('Optional auth lookup error:', err);
      }
    }
  }
  next();
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  try {
    const user = await resolveBearerToken(token);
    if (!user) {
      res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
      return;
    }
    req.authUser = user;
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    res.status(401).json({ error: 'Unauthorized request.' });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}
