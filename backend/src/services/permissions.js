const { ROLES } = require("../constants");

const hasRole = (user, role) => user.roles.includes(role);
const isSuperAdmin = (user) => hasRole(user, ROLES.SUPER_ADMIN);
const canManageMembers = (user) => isSuperAdmin(user) || hasRole(user, ROLES.HR)
  || (hasRole(user, ROLES.LEAD) && user.permissions?.manageMembers === true);
const canExportData = (user) => isSuperAdmin(user) || hasRole(user, ROLES.HR)
  || (hasRole(user, ROLES.LEAD) && user.permissions?.exportData === true);

module.exports = { isSuperAdmin, canManageMembers, canExportData };
