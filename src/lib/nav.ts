import { BarChart3, BriefcaseBusiness, CalendarRange, ClipboardCheck, FileSpreadsheet, GraduationCap, LayoutDashboard, Map, MessageCircleQuestion, School, Settings, Users, type LucideIcon } from "lucide-react";
import type { PermissionKey } from "./permissions";

export type NavItem = { href: string; label: string; icon: LucideIcon; needs: PermissionKey[] };
const students: PermissionKey[] = ["students.view_all", "students.view_assigned"];
export const NAV: { group: string; items: NavItem[] }[] = [
  { group: "Overview", items: [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, needs: ["dashboard.view"] },
    { href: "/map", label: "Student map", icon: Map, needs: ["dashboard.view"] },
    { href: "/search", label: "Quick answers", icon: MessageCircleQuestion, needs: ["students.view_all"] },
    { href: "/reports", label: "Reports", icon: BarChart3, needs: ["reports.view"] },
  ] },
  { group: "School", items: [
    { href: "/students", label: "Students", icon: Users, needs: students },
    { href: "/generations", label: "Generations", icon: GraduationCap, needs: students },
    { href: "/programs", label: "Programs & classes", icon: School, needs: students },
    { href: "/academics", label: "Academic setup", icon: CalendarRange, needs: ["academics.manage"] },
    { href: "/results", label: "Results", icon: ClipboardCheck, needs: ["results.view"] },
    { href: "/careers", label: "Careers", icon: BriefcaseBusiness, needs: ["careers.view"] },
  ] },
  { group: "Administration", items: [
    { href: "/import-export", label: "Import & export", icon: FileSpreadsheet, needs: ["data.import", "data.export"] },
    { href: "/settings", label: "Settings", icon: Settings, needs: ["settings.manage", "users.manage", "geography.manage", "audit.view"] },
  ] },
];
