import { route } from "@/server/route";
import { nameEn, nameKm } from "@/lib/utils";
import { studentFilterSchema } from "@/lib/filters";
import { db } from "@/server/db";
import { listClasses } from "@/server/services/academics";
import { listStudents } from "@/server/services/students";

/** Global search: students first, then the places to filter by. */
export const GET = route(["students.view_all", "students.view_assigned"], async ({ search, user }) => {
  const q = search.get("q")?.trim().slice(0, 80) ?? "";
  if (q.length < 2) return { students: [], total: 0, links: [] };
  const contains = { contains: q, mode: "insensitive" as const };
  const [students, generations, programs, provinces, classes] = await Promise.all([
    listStudents(studentFilterSchema.parse({ q }), user, { skip: 0, take: 8 }, "name:asc"),
    db.generation.findMany({ where: { name: contains }, orderBy: { intakeYear: "desc" }, take: 4 }),
    db.program.findMany({ where: { OR: [{ code: contains }, { name: contains }] }, take: 4 }),
    db.province.findMany({ where: { OR: [{ nameEn: contains }, { nameKm: contains }] }, take: 4 }),
    listClasses(user, { archivedAt: null, OR: [{ name: { equals: q.replace(/^class\s+/i, ""), mode: "insensitive" } }, { room: contains }] }),
  ]);
  return {
    total: students.total,
    students: students.items.map((s) => ({ id: s.id, code: s.studentCode, name: nameEn(s), nameKm: nameKm(s), detail: [s.generation.name, s.program?.code].filter(Boolean).join(" · ") })),
    links: [
      ...generations.map((g) => ({ type: "Generation", label: g.name, href: `/generations/${g.id}` })),
      ...programs.map((p) => ({ type: "Program", label: `${p.code} – ${p.name}`, href: `/students?programId=${p.id}` })),
      ...provinces.map((p) => ({ type: "Province", label: `${p.nameEn} · ${p.nameKm}`, href: `/students?provinceCode=${p.code}` })),
      ...classes.slice(0, 6).map((c) => ({ type: "Class", label: `${c.program.code} ${c.name} · ${c.generationYear.generation.name} · Year ${c.generationYear.yearLevel}`, href: `/classes/${c.id}` })),
    ],
  };
});
