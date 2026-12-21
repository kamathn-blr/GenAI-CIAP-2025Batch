import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { db } from '../config/db.js';
import { supabase, createRecoveryAuthClient } from '../config/supabase.js';
import { config } from '../config/env.js';
import { signToken, verifyToken } from '../utils/token.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_VERIFY_ATTEMPTS = 5;
const OTP_LOCKOUT_MS = 15 * 60 * 1000;

const otpRequestCooldowns = new Map();
const otpVerifyAttempts = new Map();
const pendingResetTokens = new Map();
const localOtpStore = new Map();

function hashSecretValue(value) {
  return crypto.createHmac('sha256', config.jwtSecret).update(String(value)).digest('hex');
}

function pruneExpiredMaps() {
  const now = Date.now();
  for (const [email, until] of otpRequestCooldowns.entries()) {
    if (until <= now) otpRequestCooldowns.delete(email);
  }
  for (const [email, state] of otpVerifyAttempts.entries()) {
    if (state.resetAt <= now) otpVerifyAttempts.delete(email);
  }
  for (const [jti, entry] of pendingResetTokens.entries()) {
    if (entry.expiresAt <= now) pendingResetTokens.delete(jti);
  }
  for (const [email, entry] of localOtpStore.entries()) {
    if (entry.expiresAt <= now) localOtpStore.delete(email);
  }
}

async function findSupabaseAuthUserByEmail(email) {
  if (!supabase) return null;
  let page = 1;
  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Unable to inspect Supabase Auth users: ${error.message}`);
    const users = data?.users || [];
    const match = users.find((u) => u.email?.toLowerCase() === email);
    if (match) return match;
    if (users.length < 200) return null;
    page += 1;
  }
}

async function ensureSupabaseAuthUser(email, profile) {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: {
      profile_id: profile.id,
      full_name: profile.full_name,
    },
  });

  if (!error && data?.user) return data.user;

  const msg = (error?.message || '').toLowerCase();
  if (msg.includes('already') || msg.includes('exists') || error?.status === 422) {
    return await findSupabaseAuthUserByEmail(email);
  }

  throw new Error(`Unable to provision Supabase Auth recovery user: ${error?.message || 'Unknown error'}`);
}

function recordFailedOtpAttempt(email) {
  const now = Date.now();
  const current = otpVerifyAttempts.get(email);
  if (!current || current.resetAt <= now) {
    otpVerifyAttempts.set(email, { count: 1, resetAt: now + OTP_LOCKOUT_MS });
    return 1;
  }
  current.count += 1;
  otpVerifyAttempts.set(email, current);
  return current.count;
}

function safeProfile(profile) {
  if (!profile) return profile;
  const { passwordHash, password_hash, ...safe } = profile;
  return safe;
}

export async function register(req, res, next) {
  try {
    const { email, password, college, branch, semester, bio } = req.body;
    const full_name = req.body.full_name || req.body.fullName;

    if (typeof email !== 'string' || typeof password !== 'string' || typeof full_name !== 'string' || !email.trim() || !password || !full_name.trim()) {
      return res.status(400).json({ success: false, error: 'Email, password, and full name are required for student registration.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
    }
    const existing = await db.collection('profiles').findOne({ email: cleanEmail });
    if (existing) {
      return res.status(409).json({ success: false, error: 'A student account with this email address already exists. Please log in.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const studentProfile = await db.collection('profiles').create({
      email: cleanEmail,
      passwordHash,
      full_name: full_name.trim(),
      college: typeof college === 'string' && college.trim() ? college.trim() : 'University Student',
      branch: typeof branch === 'string' && branch.trim() ? branch.trim() : 'Engineering',
      semester: Number.parseInt(semester, 10) || 1,
      bio: typeof bio === 'string' && bio.trim() ? bio.trim() : 'BrainSync Student Member',
      avatar_url: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(full_name.trim())}`,
      role: 'student',
      is_banned: false,
    });

    const token = signToken({ id: studentProfile.id, email: studentProfile.email, role: 'student' });
    res.status(201).json({
      success: true,
      message: 'Student account registered successfully! Welcome to BrainSync.',
      token,
      user: safeProfile(studentProfile),
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ success: false, error: 'A student account with this email address already exists. Please log in.' });
    }
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ success: false, error: 'Please enter your registered email and password.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const student = await db.collection('profiles').findOne({ email: cleanEmail });
    if (!student || student.is_banned) {
      return res.status(401).json({ success: false, error: 'Invalid email or password.' });
    }

    const storedHash = student.passwordHash || student.password_hash;
    if (!storedHash) {
      return res.status(401).json({ success: false, error: 'This account needs a password reset before it can be used.' });
    }

    const passwordMatches = await bcrypt.compare(password, storedHash);
    if (!passwordMatches) {
      return res.status(401).json({ success: false, error: 'Invalid email or password.' });
    }

    const token = signToken({ id: student.id, email: student.email, role: 'student' });
    res.json({ success: true, message: 'Student authentication successful.', token, user: safeProfile(student) });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res, next) {
  try {
    res.json({ success: true, user: safeProfile(req.user) });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const { full_name, college, branch, semester, bio, avatar_url } = req.body;
    const updates = {};
    if (typeof full_name === 'string' && full_name.trim()) updates.full_name = full_name.trim();
    if (typeof college === 'string') updates.college = college.trim();
    if (typeof branch === 'string') updates.branch = branch.trim();
    if (semester !== undefined) updates.semester = Number.parseInt(semester, 10);
    if (typeof bio === 'string') updates.bio = bio.trim();
    if (typeof avatar_url === 'string' && avatar_url.trim()) updates.avatar_url = avatar_url.trim();

    const updated = await db.collection('profiles').update(req.user.id, updates);
    if (!updated) return res.status(404).json({ success: false, error: 'Student profile not found.' });
    res.json({ success: true, message: 'Academic profile updated successfully.', user: safeProfile(updated) });
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    pruneExpiredMaps();
    const { email } = req.body;
    if (typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ success: false, error: 'Please enter your registered email address.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
    }

    const now = Date.now();
    const cooldownUntil = otpRequestCooldowns.get(cleanEmail) || 0;
    if (cooldownUntil > now) {
      const retryAfterSeconds = Math.ceil((cooldownUntil - now) / 1000);
      return res.status(429).json({
        success: false,
        error: `Please wait ${retryAfterSeconds} seconds before requesting another verification code.`,
        retryAfterSeconds,
      });
    }

    otpRequestCooldowns.set(cleanEmail, now + OTP_COOLDOWN_MS);
    const genericSuccess = {
      success: true,
      message: 'If an account with that email exists, a recovery verification code has been sent to your email.',
      cooldownSeconds: Math.ceil(OTP_COOLDOWN_MS / 1000),
    };

    const profile = await db.collection('profiles').findOne({ email: cleanEmail });
    if (!profile || profile.is_banned) {
      return res.json(genericSuccess);
    }

    if (supabase) {
      await ensureSupabaseAuthUser(cleanEmail, profile);
      const recoveryClient = createRecoveryAuthClient();
      const { error } = await recoveryClient.auth.resetPasswordForEmail(cleanEmail);
      if (error) {
        const msg = (error.message || '').toLowerCase();
        if (error.status === 429 || msg.includes('security purposes') || msg.includes('rate limit')) {
          return res.status(429).json({
            success: false,
            error: 'Please wait a moment before requesting another verification code.',
            retryAfterSeconds: 60,
          });
        }
        otpRequestCooldowns.delete(cleanEmail);
        console.error('[Auth] Supabase recovery email delivery failed:', error.message);
        return res.status(503).json({
          success: false,
          error: 'Unable to send recovery email right now. Please check Supabase email configuration and try again.',
        });
      }
    } else {
      const otpCode = String(crypto.randomInt(100000, 1000000));
      localOtpStore.set(cleanEmail, {
        otpHash: hashSecretValue(`${cleanEmail}:${otpCode}`),
        expiresAt: now + OTP_TTL_MS,
        used: false,
      });
    }

    return res.json(genericSuccess);
  } catch (err) {
    next(err);
  }
}

export async function verifyResetOtp(req, res, next) {
  try {
    pruneExpiredMaps();
    const { email, otp } = req.body;
    if (typeof email !== 'string' || !email.trim() || !EMAIL_REGEX.test(email.trim().toLowerCase())) {
      return res.status(400).json({ success: false, error: 'Please provide a valid email address.' });
    }
    if (typeof otp !== 'string' || !/^\d{6,8}$/.test(otp.trim())) {
      return res.status(400).json({ success: false, error: 'Please enter the 6-digit verification code sent to your email.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.trim();

    const attemptState = otpVerifyAttempts.get(cleanEmail);
    if (attemptState && attemptState.resetAt > Date.now() && attemptState.count >= MAX_OTP_VERIFY_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        error: 'Too many invalid verification attempts. Please wait 15 minutes or request a new code.',
      });
    }

    const profile = await db.collection('profiles').findOne({ email: cleanEmail });
    if (!profile || profile.is_banned) {
      recordFailedOtpAttempt(cleanEmail);
      return res.status(400).json({ success: false, error: 'Invalid or expired verification code.' });
    }

    if (supabase) {
      const recoveryClient = createRecoveryAuthClient();
      const { data, error } = await recoveryClient.auth.verifyOtp({
        email: cleanEmail,
        token: cleanOtp,
        type: 'recovery',
      });
      if (error || !data?.user) {
        recordFailedOtpAttempt(cleanEmail);
        return res.status(400).json({
          success: false,
          error: 'Invalid or expired verification code. Please check the code or request a new one.',
        });
      }
    } else {
      const entry = localOtpStore.get(cleanEmail);
      if (!entry || entry.used || entry.expiresAt <= Date.now()) {
        recordFailedOtpAttempt(cleanEmail);
        return res.status(400).json({
          success: false,
          error: 'Invalid or expired verification code. Please request a new one.',
        });
      }
      const submittedHash = hashSecretValue(`${cleanEmail}:${cleanOtp}`);
      const hashesMatch =
        submittedHash.length === entry.otpHash.length &&
        crypto.timingSafeEqual(Buffer.from(submittedHash), Buffer.from(entry.otpHash));
      if (!hashesMatch) {
        recordFailedOtpAttempt(cleanEmail);
        return res.status(400).json({
          success: false,
          error: 'Invalid or expired verification code. Please check the code or request a new one.',
        });
      }
      entry.used = true;
      localOtpStore.set(cleanEmail, entry);
    }

    otpVerifyAttempts.delete(cleanEmail);

    const jti = crypto.randomUUID();
    pendingResetTokens.set(jti, {
      profileId: profile.id,
      email: cleanEmail,
      expiresAt: Date.now() + RESET_TOKEN_TTL_MS,
      used: false,
    });

    const resetToken = signToken(
      { purpose: 'password_reset', jti, profileId: profile.id, email: cleanEmail },
      '10m'
    );

    return res.json({
      success: true,
      message: 'Verification successful. You may now set a new password.',
      resetToken,
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    pruneExpiredMaps();
    const { resetToken, newPassword, confirmPassword } = req.body;

    if (typeof resetToken !== 'string' || !resetToken.trim()) {
      return res.status(401).json({
        success: false,
        error: 'OTP verification is required before resetting your password.',
      });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        error: 'New password must be at least 6 characters.',
      });
    }
    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        error: 'Passwords do not match.',
      });
    }

    const decoded = verifyToken(resetToken.trim());
    if (!decoded || decoded.purpose !== 'password_reset' || !decoded.jti || !decoded.profileId || !decoded.email) {
      return res.status(401).json({
        success: false,
        error: 'Password reset session is invalid or has expired. Please verify your email again.',
      });
    }

    const tokenState = pendingResetTokens.get(decoded.jti);
    if (
      !tokenState ||
      tokenState.used ||
      tokenState.expiresAt <= Date.now() ||
      tokenState.profileId !== decoded.profileId ||
      tokenState.email !== decoded.email
    ) {
      return res.status(401).json({
        success: false,
        error: 'Password reset session has expired or was already used. Please verify your email again.',
      });
    }

    const profile = await db.collection('profiles').findById(decoded.profileId);
    if (!profile || profile.email !== decoded.email || profile.is_banned) {
      return res.status(401).json({
        success: false,
        error: 'Unable to reset password for this account.',
      });
    }

    // Consume the reset token immediately to prevent replay/concurrent reuse
    tokenState.used = true;
    pendingResetTokens.set(decoded.jti, tokenState);

    const newPasswordHash = await bcrypt.hash(newPassword, 12);
    await db.collection('profiles').update(profile.id, { passwordHash: newPasswordHash });

    if (supabase) {
      try {
        const authUser = await findSupabaseAuthUserByEmail(profile.email);
        if (authUser) {
          await supabase.auth.admin.updateUserById(authUser.id, { password: newPassword });
        }
      } catch (syncErr) {
        console.warn('[Auth] Supabase Auth password sync warning:', syncErr.message);
      }
    }

    pendingResetTokens.delete(decoded.jti);

    return res.json({
      success: true,
      message: 'Your password has been updated successfully. Please sign in with your new password.',
    });
  } catch (err) {
    next(err);
  }
}
