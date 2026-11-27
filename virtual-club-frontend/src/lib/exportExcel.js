export async function exportExcel(filename, sheetName, columns, rows) {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = columns.map(([header, key, width = 22]) => ({ header, key, width }));
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).alignment = { vertical: "middle" };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = { from: "A1", to: `${String.fromCharCode(64 + columns.length)}1` };
  rows.forEach((row) => sheet.addRow(row));
  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function memberRows(users) {
  return users.map((member) => ({
    name: member.fullName, email: member.email, phone: member.phone || "",
    roles: member.roles.join(", "), status: member.status,
    departments: (member.departments || []).map((department) => department.name).join(", "),
    points: member.points || 0, completed: member.completedTasksCount || 0,
    joined: member.createdAt || "", lastLogin: member.lastLoginAt || "",
  }));
}

export function applicationRows(applications) {
  return applications.map((application) => ({
    name: application.fullName, email: application.email, phone: application.phone,
    field: application.fieldOfStudy, university: application.university || "",
    department: application.preferredDepartment?.name || "",
    motivation: application.motivation, skills: (application.skills || []).join(", "),
    interests: (application.interests || []).join(", "),
    weeklyMeeting: application.weeklyMeetingPreference || "",
    availableTimes: (application.availableTimes || []).join(", "),
    phenomenon: application.favoriteCosmicPhenomenon || "",
    status: application.status, applied: application.createdAt || "",
    reviewed: application.reviewedAt || "", reviewer: application.reviewedBy?.fullName || "",
    note: application.decisionNote || "",
  }));
}
