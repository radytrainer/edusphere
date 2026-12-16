export type GroupBy = "generation" | "program" | "province" | "district" | "gender" | "status" | "age" | "course" | "class" | "company";

export const REPORTS = {
  enrollment: { title: "Student enrollment", description: "Students by intake, program, province or status", groupBy: ["generation", "program", "province", "status", "gender"] },
  generation: { title: "Generation comparison", description: "Size, balance and outcomes of each intake side by side", groupBy: ["generation"] },
  gender: { title: "Gender demographics", description: "Male and female balance across the school", groupBy: ["generation", "program", "province", "status", "age"] },
  province: { title: "Province demographics", description: "Where students come from", groupBy: ["province"] },
  district: { title: "District demographics", description: "Student origins at district level", groupBy: ["district"] },
  age: { title: "Age distribution", description: "Students by current age group", groupBy: ["age"] },
  program: { title: "Programs", description: "Students and outcomes per program", groupBy: ["program"] },
  class: { title: "Classes", description: "Class sizes, gender balance and capacity", groupBy: [] },
  academic: { title: "Academic performance", description: "Averages and pass rates from completed courses", groupBy: ["course", "class", "generation", "program"] },
  graduation: { title: "Graduation", description: "Graduation and dropout rates", groupBy: ["generation", "program", "province", "gender"] },
  internship: { title: "Internships", description: "Placements by intake, program or company", groupBy: ["generation", "program", "company"] },
  employment: { title: "Employment", description: "Graduate outcomes and employment rates", groupBy: ["generation", "program", "province", "gender"] },
} as const satisfies Record<string, { title: string; description: string; groupBy: readonly GroupBy[] }>;

export type ReportKey = keyof typeof REPORTS;
export const isReportKey = (k: string): k is ReportKey => Object.hasOwn(REPORTS, k);
