import crypto from 'crypto';
import { Router } from 'express';
import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  notifications,
  otpVerifications,
  platformSettings,
  refreshTokens,
  sellers,
  users,
} from '../../db/schema.ts';
import { AuthRequest, requireAuth } from '../authMiddleware.ts';
import { isSmtpConfigured, sendJaioraEmail } from '../email.ts';
import { createNotification, notifyAdmins, recordAuditLog } from '../helpers.ts';
import {
  checkRateLimit,
  generateOtpCode,
  generateRefreshToken,
  hashPassword,
  hashToken,
  signAccessToken,
  verifyPassword,
} from '../security.ts';

export const authRouter = Router();

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  phone: z.string().trim().max(20).optional(),
});

const verifyOtpSchema = z.object({
  email: z.string().trim().email(),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const resetPasswordSchema = z.object({
  email: z.string().trim().email(),
  otp: z.string().trim().regex(/^\d{6}$/),
  newPassword: z.string().min(8).max(128),
});

const sellerRegisterSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  contactName: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  phone: z.string().trim().min(8).max(20),
  businessAddress: z.string().trim().min(8).max(300),
  gstin: z.string().trim().max(25).optional(),
  panNumber: z.string().trim().max(20).optional(),
  bankAccountMask: z.string().trim().max(30).optional(),
});

async function issueSessionTokens(user: typeof users.$inferSelect) {
  const accessToken = signAccessToken({
    userId: user.id,
    uid: user.uid,
    email: user.email,
    role: user.role,
  });
  const rawRefresh = generateRefreshToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db.insert(refreshTokens).values({
    userId: user.id,
    tokenHash: hashToken(rawRefresh),
    expiresAt,
  });
  return { accessToken, refreshToken: rawRefresh };
}

authRouter.post('/register', async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    if (!checkRateLimit(`reg:${email}`, 5, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many registration attempts. Please wait a few minutes.' });
      return;
    }

    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existing[0] && existing[0].isEmailVerified) {
      res.status(409).json({ error: 'An account with this email already exists. Please log in.' });
      return;
    }

    const passwordHash = hashPassword(parsed.data.password);
    if (existing[0]) {
      await db
        .update(users)
        .set({
          fullName: parsed.data.fullName,
          phone: parsed.data.phone || null,
          passwordHash,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing[0].id));
    } else {
      await db.insert(users).values({
        uid: `local_${crypto.randomUUID()}`,
        fullName: parsed.data.fullName,
        email,
        phone: parsed.data.phone || null,
        passwordHash,
        role: 'CUSTOMER',
        authProvider: 'email',
        isEmailVerified: false,
      });
    }

    const otp = generateOtpCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await db.insert(otpVerifications).values({
      email,
      purpose: 'REGISTER',
      codeHash: hashToken(otp),
      devPreviewCode: isSmtpConfigured() ? null : otp,
      expiresAt,
    });

    const mail = await sendJaioraEmail({
      to: email,
      subject: 'Your JAIORA Email Verification OTP',
      body: `Welcome to JAIORA! Use the 6-digit verification code ${otp} within 10 minutes to activate your account.`,
      otpPreview: otp,
    });

    res.status(201).json({
      message: 'Verification OTP sent to your email.',
      email,
      emailMode: mail.mode,
      devOtpPreview: mail.otpPreview,
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

authRouter.post('/verify-otp', async (req, res) => {
  try {
    const parsed = verifyOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid OTP input' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const otpRows = await db
      .select()
      .from(otpVerifications)
      .where(
        and(
          eq(otpVerifications.email, email),
          eq(otpVerifications.purpose, 'REGISTER'),
          isNull(otpVerifications.consumedAt)
        )
      )
      .orderBy(desc(otpVerifications.createdAt))
      .limit(1);

    const record = otpRows[0];
    if (!record) {
      res.status(400).json({ error: 'No active OTP found. Please request a new code.' });
      return;
    }
    if (record.expiresAt.getTime() < Date.now()) {
      res.status(400).json({ error: 'OTP has expired. Please request a new code.' });
      return;
    }
    if (record.attempts >= 5) {
      res.status(429).json({ error: 'Maximum OTP attempts exceeded. Please request a new code.' });
      return;
    }

    if (record.codeHash !== hashToken(parsed.data.otp)) {
      await db
        .update(otpVerifications)
        .set({ attempts: record.attempts + 1 })
        .where(eq(otpVerifications.id, record.id));
      res.status(400).json({ error: 'Incorrect 6-digit OTP. Please try again.' });
      return;
    }

    await db
      .update(otpVerifications)
      .set({ consumedAt: new Date() })
      .where(eq(otpVerifications.id, record.id));

    const updatedUsers = await db
      .update(users)
      .set({ isEmailVerified: true, updatedAt: new Date() })
      .where(eq(users.email, email))
      .returning();

    const user = updatedUsers[0];
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    await createNotification({
      userId: user.id,
      title: 'Welcome to JAIORA',
      message: `Hi ${user.fullName}, your JAIORA account is now verified. Discover verified Indian sellers and enjoy free shipping on orders above ₹499.`,
      type: 'WELCOME',
      link: '/',
      emailTo: user.email,
    });

    const tokens = await issueSessionTokens(user);
    res.json({
      message: 'Email verified! Welcome to JAIORA.',
      ...tokens,
      user: {
        id: user.id,
        uid: user.uid,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isEmailVerified: user.isEmailVerified,
      },
    });
  } catch (err) {
    console.error('Verify OTP error:', err);
    res.status(500).json({ error: 'Failed to verify OTP.' });
  }
});

authRouter.post('/resend-otp', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const purpose = req.body?.purpose === 'RESET_PASSWORD' ? 'RESET_PASSWORD' : 'REGISTER';
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email is required.' });
      return;
    }
    if (!checkRateLimit(`otp:${email}`, 3, 5 * 60 * 1000)) {
      res.status(429).json({ error: 'OTP rate limit reached. Please wait 5 minutes before requesting another code.' });
      return;
    }

    const userRows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!userRows[0]) {
      res.status(404).json({ error: 'No account found with this email.' });
      return;
    }

    const otp = generateOtpCode();
    await db.insert(otpVerifications).values({
      email,
      purpose,
      codeHash: hashToken(otp),
      devPreviewCode: isSmtpConfigured() ? null : otp,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const mail = await sendJaioraEmail({
      to: email,
      subject: purpose === 'RESET_PASSWORD' ? 'JAIORA Password Reset OTP' : 'JAIORA Verification OTP',
      body: `Your 6-digit JAIORA verification code is ${otp}. Valid for 10 minutes.`,
      otpPreview: otp,
    });

    res.json({
      message: 'A fresh 6-digit OTP has been dispatched.',
      emailMode: mail.mode,
      devOtpPreview: mail.otpPreview,
    });
  } catch (err) {
    console.error('Resend OTP error:', err);
    res.status(500).json({ error: 'Failed to resend OTP.' });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email and password.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    if (!checkRateLimit(`login:${email}`, 10, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes.' });
      return;
    }

    const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = rows[0];
    if (!user || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({ error: 'This account has been deactivated. Contact JAIORA support.' });
      return;
    }
    if (!user.isEmailVerified) {
      res.status(403).json({
        error: 'Email verification required before logging in.',
        requiresOtp: true,
        email: user.email,
      });
      return;
    }

    const tokens = await issueSessionTokens(user);
    const sellerRows = await db
      .select({ id: sellers.id, approvalStatus: sellers.approvalStatus })
      .from(sellers)
      .where(eq(sellers.userId, user.id))
      .limit(1);

    res.json({
      ...tokens,
      user: {
        id: user.id,
        uid: user.uid,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        authProvider: user.authProvider,
        isEmailVerified: user.isEmailVerified,
        sellerId: sellerRows[0]?.id ?? null,
        sellerApprovalStatus: sellerRows[0]?.approvalStatus ?? null,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed.' });
  }
});

authRouter.post('/refresh', async (req, res) => {
  try {
    const rawRefresh = String(req.body?.refreshToken || '').trim();
    if (!rawRefresh) {
      res.status(400).json({ error: 'Refresh token required.' });
      return;
    }
    const tokenRows = await db
      .select()
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.tokenHash, hashToken(rawRefresh)),
          isNull(refreshTokens.revokedAt)
        )
      )
      .limit(1);

    const record = tokenRows[0];
    if (!record || record.expiresAt.getTime() < Date.now()) {
      res.status(401).json({ error: 'Refresh token invalid or expired.' });
      return;
    }

    const userRows = await db
      .select()
      .from(users)
      .where(eq(users.id, record.userId))
      .limit(1);
    const user = userRows[0];
    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Account unavailable.' });
      return;
    }

    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(eq(refreshTokens.id, record.id));

    const tokens = await issueSessionTokens(user);
    res.json(tokens);
  } catch (err) {
    console.error('Refresh error:', err);
    res.status(500).json({ error: 'Token refresh failed.' });
  }
});

authRouter.post('/logout', async (req, res) => {
  try {
    const rawRefresh = String(req.body?.refreshToken || '').trim();
    if (rawRefresh) {
      await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(eq(refreshTokens.tokenHash, hashToken(rawRefresh)));
    }
    res.json({ message: 'Logged out successfully.' });
  } catch (err) {
    console.error('Logout error:', err);
    res.status(500).json({ error: 'Logout failed.' });
  }
});

authRouter.post('/forgot-password', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!checkRateLimit(`reset:${email}`, 4, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many reset requests. Please try again later.' });
      return;
    }

    const userRows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!userRows[0]) {
      res.json({ message: 'If an account exists for that email, a reset OTP has been sent.' });
      return;
    }

    const otp = generateOtpCode();
    await db.insert(otpVerifications).values({
      email,
      purpose: 'RESET_PASSWORD',
      codeHash: hashToken(otp),
      devPreviewCode: isSmtpConfigured() ? null : otp,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const mail = await sendJaioraEmail({
      to: email,
      subject: 'JAIORA Password Reset OTP',
      body: `Use OTP ${otp} within 10 minutes to reset your JAIORA password.`,
      otpPreview: otp,
    });

    res.json({
      message: 'Password reset OTP sent.',
      emailMode: mail.mode,
      devOtpPreview: mail.otpPreview,
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Failed to start password reset.' });
  }
});

authRouter.post('/reset-password', async (req, res) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const otpRows = await db
      .select()
      .from(otpVerifications)
      .where(
        and(
          eq(otpVerifications.email, email),
          eq(otpVerifications.purpose, 'RESET_PASSWORD'),
          isNull(otpVerifications.consumedAt)
        )
      )
      .orderBy(desc(otpVerifications.createdAt))
      .limit(1);

    const record = otpRows[0];
    if (!record || record.expiresAt.getTime() < Date.now()) {
      res.status(400).json({ error: 'OTP invalid or expired.' });
      return;
    }
    if (record.codeHash !== hashToken(parsed.data.otp)) {
      res.status(400).json({ error: 'Incorrect OTP code.' });
      return;
    }

    await db
      .update(otpVerifications)
      .set({ consumedAt: new Date() })
      .where(eq(otpVerifications.id, record.id));

    const updated = await db
      .update(users)
      .set({
        passwordHash: hashPassword(parsed.data.newPassword),
        isEmailVerified: true,
        updatedAt: new Date(),
      })
      .where(eq(users.email, email))
      .returning();

    if (updated[0]) {
      await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(eq(refreshTokens.userId, updated[0].id));
    }

    res.json({ message: 'Password updated successfully. You can now sign in.' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Password reset failed.' });
  }
});

authRouter.post('/change-password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.id, req.authUser!.id))
      .limit(1);
    const user = rows[0];
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (user.passwordHash && !verifyPassword(currentPassword, user.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    await db
      .update(users)
      .set({ passwordHash: hashPassword(newPassword), updatedAt: new Date() })
      .where(eq(users.id, user.id));

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Failed to change password.' });
  }
});

authRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const unreadRows = await db
      .select({ value: count() })
      .from(notifications)
      .where(
        and(eq(notifications.userId, req.authUser!.id), eq(notifications.isRead, false))
      );

    let sellerProfile = null;
    if (req.authUser!.sellerId) {
      const sRows = await db
        .select()
        .from(sellers)
        .where(eq(sellers.id, req.authUser!.sellerId))
        .limit(1);
      sellerProfile = sRows[0] ?? null;
    }

    res.json({
      user: req.authUser,
      sellerProfile,
      unreadNotifications: unreadRows[0]?.value ?? 0,
    });
  } catch (err) {
    console.error('Get me error:', err);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

authRouter.put('/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const fullName = String(req.body?.fullName || '').trim();
    const phone = req.body?.phone ? String(req.body.phone).trim() : null;
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    const updated = await db
      .update(users)
      .set({ fullName, phone, updatedAt: new Date() })
      .where(eq(users.id, req.authUser!.id))
      .returning();
    res.json({ user: updated[0] });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// First-run Admin Claim / Bootstrap (zero hardcoded credentials!)
authRouter.get('/bootstrap-status', async (_req, res) => {
  try {
    const adminCount = await db
      .select({ value: count() })
      .from(users)
      .where(eq(users.role, 'ADMIN'));
    const hasEnvPasscode = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim());
    const claimedSetting = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, 'admin_passcode_hash'))
      .limit(1);

    res.json({
      hasAdmin: (adminCount[0]?.value ?? 0) > 0,
      hasPasscodeConfigured: hasEnvPasscode || Boolean(claimedSetting[0]),
    });
  } catch (err) {
    console.error('Bootstrap status error:', err);
    res.status(500).json({ error: 'Failed to check setup status.' });
  }
});

authRouter.post('/claim-admin', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!checkRateLimit(`claim-admin:${req.authUser!.id}`, 5, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many admin activation attempts. Please wait 15 minutes.' });
      return;
    }
    const passcode = String(req.body?.passcode || '').trim();
    const envPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();

    if (req.authUser!.role === 'ADMIN') {
      res.json({ message: 'You already have Admin access.', role: 'ADMIN' });
      return;
    }

    const existingAdmins = await db
      .select({ value: count() })
      .from(users)
      .where(eq(users.role, 'ADMIN'));

    if (envPasscode) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Invalid administrator passcode.' });
        return;
      }
    } else if ((existingAdmins[0]?.value ?? 0) > 0) {
      const savedHashRow = await db
        .select()
        .from(platformSettings)
        .where(eq(platformSettings.key, 'admin_passcode_hash'))
        .limit(1);
      if (!savedHashRow[0] || !verifyPassword(passcode, savedHashRow[0].value)) {
        res.status(403).json({
          error:
            'An administrator is already configured. Provide the configured admin passcode or ask an existing Admin to assign your role.',
        });
        return;
      }
    } else {
      // First-run claim: atomically store user-chosen passcode hash and promote user to ADMIN
      if (passcode.length < 8) {
        res.status(400).json({ error: 'Please choose an admin passcode of at least 8 characters.' });
        return;
      }
      await db
        .insert(platformSettings)
        .values({
          key: 'admin_passcode_hash',
          value: hashPassword(passcode),
          updatedBy: req.authUser!.id,
        })
        .onConflictDoNothing();
    }

    await db
      .update(users)
      .set({ role: 'ADMIN', updatedAt: new Date() })
      .where(eq(users.id, req.authUser!.id));

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'ADMIN_ROLE_CLAIMED',
      entityType: 'user',
      entityId: req.authUser!.id,
    });

    res.json({ message: 'Administrator role activated.', role: 'ADMIN' });
  } catch (err) {
    console.error('Claim admin error:', err);
    res.status(500).json({ error: 'Failed to claim admin role.' });
  }
});

// Seller onboarding registration
authRouter.post('/seller-register', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = sellerRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid seller details' });
      return;
    }

    const existing = await db
      .select()
      .from(sellers)
      .where(eq(sellers.userId, req.authUser!.id))
      .limit(1);

    if (existing[0]) {
      res.status(409).json({
        error: `You already have a seller application (${existing[0].approvalStatus}).`,
        seller: existing[0],
      });
      return;
    }

    const defaultCommRows = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, 'default_commission_rate'))
      .limit(1);
    const defaultComm = defaultCommRows[0]?.value || '10.00';

    const inserted = await db
      .insert(sellers)
      .values({
        userId: req.authUser!.id,
        businessName: parsed.data.businessName,
        contactName: parsed.data.contactName,
        email: parsed.data.email.toLowerCase(),
        phone: parsed.data.phone,
        businessAddress: parsed.data.businessAddress,
        gstin: parsed.data.gstin || null,
        panNumber: parsed.data.panNumber || null,
        bankAccountMask: parsed.data.bankAccountMask || null,
        commissionRate: defaultComm,
        approvalStatus: 'PENDING',
      })
      .returning();

    const seller = inserted[0];

    await createNotification({
      userId: req.authUser!.id,
      title: 'Seller Registration Received',
      message: `Your JAIORA Seller Hub application for "${seller.businessName}" has been received and is pending administrator review.`,
      type: 'SELLER_APPLICATION',
      link: '/seller',
      emailTo: seller.email,
    });

    await notifyAdmins({
      title: 'New Seller Registration',
      message: `${seller.businessName} (${seller.contactName}) applied to sell on JAIORA.`,
      type: 'ADMIN_SELLER_APPROVAL',
      link: '/admin',
    });

    res.status(201).json({
      message: 'Seller application submitted! Pending administrator approval.',
      seller,
    });
  } catch (err) {
    console.error('Seller register error:', err);
    res.status(500).json({ error: 'Failed to submit seller registration.' });
  }
});
