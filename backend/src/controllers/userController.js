const User = require("../models/User");
const Department = require("../models/Department");
const Task = require("../models/Task");
const TaskAssignment = require("../models/TaskAssignment");
const Notification = require("../models/Notification");
const InviteToken = require("../models/InviteToken");
const PasswordResetToken = require("../models/PasswordResetToken");
const ApiError = require("../utils/ApiError");
const { sendData } = require("../utils/response");
const { pagination, paginationMeta } = require("../utils/pagination");
const { ROLES } = require("../constants");
const { writeAudit } = require("../services/auditService");
const { isSuperAdmin } = require("../services/permissions");

const list = async (req, res) => {
  const { page, limit, skip } = pagination(req.validated.query);
  const [users, total] = await Promise.all([
    User.find({ status: { $ne: "deleted" } }).populate("departments", "name slug").sort({ fullName: 1 }).skip(skip).limit(limit),
    User.countDocuments({ status: { $ne: "deleted" } }),
  ]);
  return sendData(res, { users }, 200, paginationMeta(page, limit, total));
};

const update = async (req, res) => {
  const { roles, departmentIds, status } = req.validated.body;
  const user = await User.findOne({ _id: req.validated.params.id, status: { $ne: "deleted" } }).select("+authVersion");
  if (!user) throw new ApiError(404, "USER_NOT_FOUND", "User not found");
  if (user.roles.includes(ROLES.SUPER_ADMIN)) {
    throw new ApiError(403, "SUPER_ADMIN_PROTECTED", "Super Admin access cannot be changed here");
  }
  if (!isSuperAdmin(req.user) && user.roles.some((role) => [ROLES.LEAD, ROLES.HR].includes(role))) {
    throw new ApiError(403, "PRIVILEGED_USER_PROTECTED", "Only Super Admin can change leadership accounts");
  }

  const removesActiveLead = user.roles.includes(ROLES.LEAD)
    && ((roles && !roles.includes(ROLES.LEAD)) || status === "suspended");
  if (removesActiveLead) {
    const otherActiveLeads = await User.countDocuments({
      _id: { $ne: user._id },
      roles: ROLES.LEAD,
      status: "active",
    });
    if (otherActiveLeads === 0) {
      throw new ApiError(409, "LAST_LEAD_REQUIRED", "Create another active lead before changing this account");
    }
  }

  if (departmentIds) {
    const uniqueDepartmentIds = [...new Set(departmentIds)];
    const [activeCount, headDepartments] = await Promise.all([
      Department.countDocuments({ _id: { $in: uniqueDepartmentIds }, isActive: true }),
      Department.find({ heads: user._id }).select("_id").lean(),
    ]);

    if (activeCount !== uniqueDepartmentIds.length) {
      throw new ApiError(422, "DEPARTMENT_NOT_FOUND", "Every assigned department must be active");
    }

    const assigned = new Set(uniqueDepartmentIds);
    if (headDepartments.some((department) => !assigned.has(String(department._id)))) {
      throw new ApiError(
        409,
        "DEPARTMENT_HEAD_ASSIGNMENT_REQUIRED",
        "Remove the user as department head before removing that department"
      );
    }
    user.departments = uniqueDepartmentIds;
  }

  if (roles) {
    if (!isSuperAdmin(req.user) && roles.some((role) => [ROLES.LEAD, ROLES.HR].includes(role))) {
      throw new ApiError(403, "LEADERSHIP_GRANT_FORBIDDEN", "Only Super Admin can assign leadership roles");
    }
    const nextRoles = [...new Set(roles)];
    if (user.roles.includes(ROLES.DEPARTMENT_HEAD)) nextRoles.push(ROLES.DEPARTMENT_HEAD);
    user.roles = [...new Set(nextRoles)];
    if (!user.roles.includes(ROLES.LEAD)) user.permissions = { manageMembers: false, exportData: false };
  }

  if (status) {
    if (user.status === "invited" && status === "active") {
      throw new ApiError(409, "INVITE_ACTIVATION_REQUIRED", "Invited users must activate their own account");
    }
    if (status === "suspended" && user.status !== "suspended") {
      user.authVersion = (user.authVersion || 0) + 1;
    }
    user.status = status;
  }

  await user.save();
  await writeAudit(req, "user.access_updated", "User", user._id, {
    roles,
    departmentIds,
    status,
  });
  await user.populate("departments", "name slug");
  return sendData(res, { user });
};

const updatePermissions = async (req, res) => {
  const user = await User.findOne({ _id: req.validated.params.id, status: { $ne: "deleted" } });
  if (!user) throw new ApiError(404, "USER_NOT_FOUND", "User not found");
  if (!user.roles.includes(ROLES.LEAD) || user.roles.includes(ROLES.SUPER_ADMIN)) {
    throw new ApiError(422, "LEAD_REQUIRED", "Only Lead permissions can be delegated here");
  }
  user.permissions = req.validated.body;
  await user.save();
  await writeAudit(req, "user.permissions_updated", "User", user._id, req.validated.body);
  return sendData(res, { user });
};

const remove = async (req, res) => {
  const user = await User.findOne({ _id: req.validated.params.id, status: { $ne: "deleted" } }).select("+passwordHash +authVersion");
  if (!user) throw new ApiError(404, "USER_NOT_FOUND", "User not found");
  if (user.roles.some((role) => [ROLES.SUPER_ADMIN, ROLES.LEAD, ROLES.HR].includes(role))) {
    throw new ApiError(403, "PRIVILEGED_USER_PROTECTED", "Leadership accounts cannot be deleted here");
  }
  const claims = await TaskAssignment.find({ member: user._id, status: "claimed" });
  for (const claim of claims) {
    claim.status = "left";
    claim.leftAt = new Date();
    await claim.save();
    await Task.updateOne({ _id: claim.task, assignedCount: { $gt: 0 }, status: { $in: ["open", "filled", "in_progress"] } }, { $inc: { assignedCount: -1 }, $set: { status: "open" } });
  }
  await Promise.all([
    Department.updateMany({ heads: user._id }, { $pull: { heads: user._id } }),
    Notification.deleteMany({ recipient: user._id }),
    InviteToken.deleteMany({ user: user._id }),
    PasswordResetToken.deleteMany({ user: user._id }),
  ]);
  user.fullName = "Deleted member";
  user.email = `deleted+${user._id}@supernova.invalid`;
  user.phone = undefined;
  user.passwordHash = undefined;
  user.roles = [ROLES.MEMBER];
  user.departments = [];
  user.permissions = { manageMembers: false, exportData: false };
  user.status = "deleted";
  user.authVersion = (user.authVersion || 0) + 1;
  await user.save();
  await writeAudit(req, "user.deleted", "User", user._id);
  return sendData(res, { message: "Member deleted" });
};

const exportAll = async (_req, res) => {
  const users = await User.find({ status: { $ne: "deleted" } }).populate("departments", "name").sort({ fullName: 1 }).lean();
  return sendData(res, { users });
};

module.exports = { list, update, updatePermissions, remove, exportAll };
