const assert = require("node:assert/strict");
const { test } = require("node:test");
const bcrypt = require("bcryptjs");

process.env.JWT_SECRET = "password-reset-test-secret-at-least-32-characters";
process.env.CLIENT_URL = "https://club.example.com";

const User = require("../src/models/User");
const PasswordResetToken = require("../src/models/PasswordResetToken");
const AuditLog = require("../src/models/AuditLog");
const emailService = require("../src/services/emailService");
let sentEmail;
emailService.sendEmail = async (message) => { sentEmail = message; };
const { createApp } = require("../src/app");

test("password reset uses one-time links and revokes old sessions", async () => {
  const originals = {
    findOne: User.findOne,
    deleteMany: PasswordResetToken.deleteMany,
    deleteOne: PasswordResetToken.deleteOne,
    create: PasswordResetToken.create,
    findOneAndDelete: PasswordResetToken.findOneAndDelete,
    auditCreate: AuditLog.create,
  };
  const id = "507f1f77bcf86cd799439011";
  const user = {
    id, _id: id, email: "member@example.com", status: "active", authVersion: 0,
    passwordHash: "old-hash", save: async () => {},
  };
  let stored;
  User.findOne = (query) => ({ select: async () => query.email === user.email || String(query._id) === id ? user : null });
  PasswordResetToken.deleteMany = async () => { stored = undefined; };
  PasswordResetToken.deleteOne = async () => { stored = undefined; };
  PasswordResetToken.create = async (record) => { stored = { ...record, _id: id }; return stored; };
  PasswordResetToken.findOneAndDelete = (query) => ({ select: async () => {
    if (!stored || stored.tokenHash !== query.tokenHash) return null;
    const found = stored;
    stored = undefined;
    return found;
  } });
  AuditLog.create = async () => {};

  const server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/v1/auth`;
  const post = (path, body) => fetch(`${base}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  try {
    const request = await post("/forgot-password", { email: user.email });
    assert.equal(request.status, 200);
    assert.equal(sentEmail.to, user.email);
    const token = new URL(sentEmail.text.match(/https:\/\/\S+/)[0]).searchParams.get("token");
    assert.ok(token);
    const reset = await post("/reset-password", { token, password: "NewSecurePassword123" });
    assert.equal(reset.status, 200);
    assert.equal(user.authVersion, 1);
    assert.equal(await bcrypt.compare("NewSecurePassword123", user.passwordHash), true);
    assert.equal((await post("/reset-password", { token, password: "AnotherPassword123" })).status, 400);
    assert.equal((await post("/forgot-password", { email: "unknown@example.com" })).status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    User.findOne = originals.findOne;
    PasswordResetToken.deleteMany = originals.deleteMany;
    PasswordResetToken.deleteOne = originals.deleteOne;
    PasswordResetToken.create = originals.create;
    PasswordResetToken.findOneAndDelete = originals.findOneAndDelete;
    AuditLog.create = originals.auditCreate;
  }
});
