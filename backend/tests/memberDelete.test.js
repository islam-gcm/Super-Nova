const assert = require("node:assert/strict");
const { test } = require("node:test");

const User = require("../src/models/User");
const Task = require("../src/models/Task");
const TaskAssignment = require("../src/models/TaskAssignment");
const Department = require("../src/models/Department");
const Notification = require("../src/models/Notification");
const InviteToken = require("../src/models/InviteToken");
const PasswordResetToken = require("../src/models/PasswordResetToken");
const auditService = require("../src/services/auditService");
auditService.writeAudit = async () => {};
const { remove } = require("../src/controllers/userController");

test("deleting a member revokes access and preserves anonymous task history", async () => {
  const originals = {
    findOne: User.findOne, assignmentFind: TaskAssignment.find, taskUpdate: Task.updateOne,
    departmentUpdate: Department.updateMany, notificationDelete: Notification.deleteMany,
    inviteDelete: InviteToken.deleteMany, resetDelete: PasswordResetToken.deleteMany,
  };
  const id = "507f1f77bcf86cd799439011";
  const member = {
    _id: id, fullName: "Former Member", email: "former@example.com", phone: "12345",
    passwordHash: "hash", roles: ["member"], status: "active", authVersion: 0,
    departments: [id], permissions: { manageMembers: false, exportData: false },
    save: async () => {},
  };
  const claim = { task: id, status: "claimed", save: async () => {} };
  let taskUpdated = false;
  User.findOne = () => ({ select: async () => member });
  TaskAssignment.find = async () => [claim];
  Task.updateOne = async () => { taskUpdated = true; };
  Department.updateMany = async () => {};
  Notification.deleteMany = async () => {};
  InviteToken.deleteMany = async () => {};
  PasswordResetToken.deleteMany = async () => {};
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };

  try {
    await remove({ validated: { params: { id } }, user: { roles: ["hr"] } }, res);
    assert.equal(res.code, 200);
    assert.equal(claim.status, "left");
    assert.equal(taskUpdated, true);
    assert.equal(member.status, "deleted");
    assert.equal(member.fullName, "Deleted member");
    assert.equal(member.email, `deleted+${id}@supernova.invalid`);
    assert.equal(member.passwordHash, undefined);
    assert.equal(member.authVersion, 1);
  } finally {
    User.findOne = originals.findOne;
    TaskAssignment.find = originals.assignmentFind;
    Task.updateOne = originals.taskUpdate;
    Department.updateMany = originals.departmentUpdate;
    Notification.deleteMany = originals.notificationDelete;
    InviteToken.deleteMany = originals.inviteDelete;
    PasswordResetToken.deleteMany = originals.resetDelete;
  }
});
