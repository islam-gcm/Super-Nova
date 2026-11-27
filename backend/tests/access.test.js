const assert = require("node:assert/strict");
const { test } = require("node:test");
const bcrypt = require("bcryptjs");

process.env.JWT_SECRET = "integration-test-secret-at-least-32-characters";

const User = require("../src/models/User");
const MembershipApplication = require("../src/models/MembershipApplication");
const { createApp } = require("../src/app");
const { canManageMembers, canExportData } = require("../src/services/permissions");

test("role grants and session tokens are enforced by API routes", async () => {
  const originalFindById = User.findById;
  const originalFindOne = User.findOne;
  const originalUserFind = User.find;
  const originalApplicationFind = MembershipApplication.find;
  const passwordHash = await bcrypt.hash("SecurePassword123", 4);
  const id = "507f1f77bcf86cd799439011";
  let viewer = {
    id, _id: id, fullName: "Test User", email: "test@example.com",
    roles: ["lead"], status: "active", authVersion: 0,
    permissions: { manageMembers: false, exportData: false },
    passwordHash,
    save: async () => {},
    toJSON() { return { id, fullName: this.fullName, email: this.email, roles: this.roles, permissions: this.permissions }; },
  };
  User.findById = () => ({ select: async () => viewer });
  User.findOne = () => ({ select: async () => viewer });
  const query = (rows) => ({ populate() { return this; }, sort() { return this; }, lean: async () => rows });
  User.find = () => query([{ fullName: "Test User", email: "test@example.com" }]);
  MembershipApplication.find = () => query([{ fullName: "Applicant", email: "applicant@example.com" }]);
  const server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  const request = (path, token, options = {}) => fetch(`${base}${path}`, {
    ...options,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.body ? { "Content-Type": "application/json" } : {}) },
  });

  try {
    const login = await request("/auth/login", null, { method: "POST", body: JSON.stringify({ email: viewer.email, password: "SecurePassword123" }) });
    assert.equal(login.status, 200);
    const { data } = await login.json();
    assert.ok(data.accessToken);
    assert.equal((await request("/auth/me", data.accessToken)).status, 200);

    assert.equal((await request("/users/export", data.accessToken)).status, 403);
    assert.equal((await request(`/users/${id}`, data.accessToken, { method: "PATCH", body: JSON.stringify({ status: "suspended" }) })).status, 403);
    assert.equal((await request(`/applications/${id}/decision`, data.accessToken, { method: "PATCH", body: JSON.stringify({ decision: "accepted", departmentId: id }) })).status, 403);

    viewer.permissions = { manageMembers: true, exportData: true };
    assert.equal(canManageMembers(viewer), true);
    assert.equal(canExportData(viewer), true);
    const memberExport = await request("/users/export", data.accessToken);
    assert.equal(memberExport.status, 200);
    assert.equal((await memberExport.json()).data.users.length, 1);
    const applicationExport = await request("/applications/export", data.accessToken);
    assert.equal(applicationExport.status, 200);
    assert.equal((await applicationExport.json()).data.applications.length, 1);

    viewer.roles = ["manager"];
    viewer.permissions = { manageMembers: false, exportData: false };
    assert.equal((await request("/users", data.accessToken)).status, 403);
    assert.equal(canManageMembers(viewer), false);
    assert.equal(canExportData(viewer), false);

    viewer.roles = ["hr"];
    assert.equal(canManageMembers(viewer), true);
    assert.equal(canExportData(viewer), true);

    viewer.roles = ["super_admin"];
    assert.equal(canManageMembers(viewer), true);
    assert.equal(canExportData(viewer), true);

    viewer.authVersion = 1;
    assert.equal((await request("/auth/me", data.accessToken)).status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    User.findById = originalFindById;
    User.findOne = originalFindOne;
    User.find = originalUserFind;
    MembershipApplication.find = originalApplicationFind;
  }
});
