export const PERMISSIONS = {
  "dashboard.view": "View the dashboard and distribution map",
  "students.view_all": "View every student",
  "students.view_assigned": "View only students in assigned classes",
  "students.create": "Register students",
  "students.edit": "Edit student records and status",
  "students.archive": "Archive and restore students",
  "students.view_family": "View and edit family and emergency contacts",
  "students.view_documents": "View student documents",
  "generations.manage": "Manage generations",
  "programs.manage": "Manage programs and classes",
  "enrollment.manage": "Assign and transfer students between classes",
  "academics.manage": "Manage academic years, terms, courses, curriculum and grading",
  "results.view": "View student results",
  "results.manage": "Enter and edit results",
  "careers.view": "View internships and employment",
  "careers.manage": "Manage internships and employment",
  "employment.view_salary": "View and edit salaries",
  "reports.view": "View reports",
  "data.export": "Export data",
  "data.import": "Import data",
  "geography.manage": "Manage geographic reference data",
  "settings.manage": "Manage school settings",
  "users.manage": "Manage users and roles",
  "audit.view": "View the audit log",
} as const;

export type PermissionKey = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as PermissionKey[];

export const DEFAULT_ROLES: { name: string; description: string; permissions: PermissionKey[] }[] = [
  { name: "Super Administrator", description: "Full system access", permissions: ALL_PERMISSIONS },
  {
    name: "Management",
    description: "Dashboards, reports and read access to student information",
    permissions: ["dashboard.view", "students.view_all", "students.view_family", "students.view_documents", "results.view",
      "careers.view", "employment.view_salary", "reports.view", "data.export", "audit.view"],
  },
  {
    name: "Student Affairs Staff",
    description: "Student records, generations and enrollment",
    permissions: ["dashboard.view", "students.view_all", "students.create", "students.edit", "students.archive",
      "students.view_family", "students.view_documents", "generations.manage", "programs.manage", "enrollment.manage",
      "results.view", "careers.view", "careers.manage", "reports.view", "data.export", "data.import"],
  },
  {
    name: "Academic Staff",
    description: "Academic records and results for assigned classes",
    permissions: ["dashboard.view", "students.view_assigned", "academics.manage", "results.view", "results.manage", "reports.view"],
  },
  {
    name: "Read-only Staff",
    description: "Non-sensitive information only",
    permissions: ["dashboard.view", "students.view_all", "reports.view"],
  },
];
