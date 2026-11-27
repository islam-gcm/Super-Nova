const ROLES = Object.freeze({
  SUPER_ADMIN: "super_admin",
  LEAD: "lead",
  HR: "hr",
  MANAGER: "manager",
  DEPARTMENT_HEAD: "department_head",
  MEMBER: "member",
});

const PRIVILEGED_ROLES = Object.freeze([ROLES.SUPER_ADMIN, ROLES.LEAD, ROLES.HR, ROLES.MANAGER, ROLES.DEPARTMENT_HEAD]);

module.exports = { ROLES, PRIVILEGED_ROLES };
