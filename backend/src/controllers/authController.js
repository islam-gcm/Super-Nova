const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/User");
const InviteToken = require("../models/InviteToken");
const PasswordResetToken = require("../models/PasswordResetToken");
const AuditLog = require("../models/AuditLog");
const ApiError = require("../utils/ApiError");
const { createAccessToken, createOpaqueToken, hashToken } = require("../utils/tokens");
const { sendEmail } = require("../services/emailService");
const { sendData } = require("../utils/response");
const { env } = require("../config/env");

const setAuthCookie = (res, token) => {
  res.cookie("accessToken", token, {
    httpOnly: true,
    secure: env.authCookie.secure,
    sameSite: env.authCookie.sameSite,
    ...(env.authCookie.domain ? { domain: env.authCookie.domain } : {}),
    maxAge: 24 * 60 * 60 * 1000,
    path: "/",
  });
};

const login = async (req, res) => {
  const { email, password } = req.validated.body;
  const user = await User.findOne({ email }).select("+passwordHash +authVersion");

  if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
  }
  if (user.status !== "active") {
    throw new ApiError(403, "ACCOUNT_NOT_ACTIVE", "This account is not active");
  }

  user.lastLoginAt = new Date();
  await user.save();
  const token = createAccessToken(user);
  setAuthCookie(res, token);

  return sendData(res, { user: user.toJSON(), accessToken: token });
};

const activate = async (req, res) => {
  const { token, password } = req.validated.body;
  const session = await mongoose.startSession();
  let user;

  try {
    await session.withTransaction(async () => {
      const invite = await InviteToken.findOne({
        tokenHash: hashToken(token),
        usedAt: { $exists: false },
        expiresAt: { $gt: new Date() },
      }).select("+tokenHash").session(session);

      if (!invite) throw new ApiError(400, "INVALID_INVITE", "This invitation is invalid or expired");

      user = await User.findOne({ _id: invite.user, status: "invited" }).session(session);
      if (!user) throw new ApiError(409, "ACCOUNT_ALREADY_ACTIVATED", "This account has already been activated");

      user.passwordHash = await bcrypt.hash(password, 12);
      user.status = "active";
      await user.save({ session });

      invite.usedAt = new Date();
      await invite.save({ session });

      await AuditLog.create([{
        actor: user._id,
        action: "account.activated",
        targetModel: "User",
        targetId: user._id,
        ip: req.ip,
        userAgent: req.get("user-agent"),
      }], { session });
    });
  } finally {
    await session.endSession();
  }

  const accessToken = createAccessToken(user);
  setAuthCookie(res, accessToken);
  return sendData(res, { user: user.toJSON(), accessToken }, 201);
};

const forgotPassword = async (req, res) => {
  const message = "If an active account uses that email, a reset link will arrive shortly.";
  const user = await User.findOne({ email: req.validated.body.email, status: "active" }).select("+authVersion");
  if (user) {
    const { rawToken, tokenHash } = createOpaqueToken();
    await PasswordResetToken.deleteMany({ user: user._id });
    const reset = await PasswordResetToken.create({
      user: user._id, tokenHash, authVersion: user.authVersion || 0,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });
    const url = `${env.clientUrl.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(rawToken)}`;
    try {
      await sendEmail({ to: user.email, subject: "Reset your SuperNova password", text: `Use this link within 30 minutes to reset your password: ${url}\n\nIf you did not request this, you can ignore this email.` });
    } catch (error) {
      await PasswordResetToken.deleteOne({ _id: reset._id });
      console.error("Password reset email failed:", error.message);
    }
  }
  return sendData(res, { message });
};

const resetPassword = async (req, res) => {
  const { token, password } = req.validated.body;
  const reset = await PasswordResetToken.findOneAndDelete({
    tokenHash: hashToken(token), expiresAt: { $gt: new Date() },
  }).select("+tokenHash");
  if (!reset) throw new ApiError(400, "INVALID_RESET_TOKEN", "This reset link is invalid or expired");
  const user = await User.findOne({ _id: reset.user, status: "active" }).select("+passwordHash +authVersion");
  if (!user || (user.authVersion || 0) !== reset.authVersion) {
    throw new ApiError(400, "INVALID_RESET_TOKEN", "This reset link is invalid or expired");
  }
  user.passwordHash = await bcrypt.hash(password, 12);
  user.authVersion = (user.authVersion || 0) + 1;
  await user.save();
  try {
    await PasswordResetToken.deleteMany({ user: user._id });
  } catch (error) {
    console.error("Expired reset token cleanup failed:", error.message);
  }
  try {
    await AuditLog.create({ actor: user._id, action: "account.password_reset", targetModel: "User", targetId: user._id, ip: req.ip, userAgent: req.get("user-agent") });
  } catch (error) {
    console.error("Password reset audit failed:", error.message);
  }
  clearAuthCookie(res);
  return sendData(res, { message: "Password updated. Please log in again." });
};

const clearAuthCookie = (res) => {
  res.clearCookie("accessToken", {
    path: "/",
    secure: env.authCookie.secure,
    sameSite: env.authCookie.sameSite,
    ...(env.authCookie.domain ? { domain: env.authCookie.domain } : {}),
  });
};

const logout = (_req, res) => {
  clearAuthCookie(res);
  return sendData(res, { message: "Logged out" });
};

const me = (req, res) => {
  return sendData(res, { user: req.user });
};

module.exports = { login, activate, logout, me, forgotPassword, resetPassword };
