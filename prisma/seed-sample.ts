/**
 * SAMPLE DATA FOR DEVELOPMENT ONLY. Every student below is invented by a fixed random seed.
 * Refuses to run in production or when students already exist.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import type { Prisma } from "../src/generated/prisma/client";
import { EMPLOYMENT, type StatusKey } from "../src/lib/labels";
import { hashPassword } from "../src/server/auth";
import { db } from "../src/server/db";
import { syncGenerationYears } from "../src/server/services/academics";

let state = 20050101;
const rand = () => { state |= 0; state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
const pick = <T,>(a: readonly T[]): T => a[int(0, a.length - 1)];
const weighted = <T,>(pairs: readonly (readonly [T, number])[]): T => { let r = rand() * pairs.reduce((s, p) => s + p[1], 0); for (const [v, w] of pairs) if ((r -= w) < 0) return v; return pairs[0][0]; };
const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));

const LAST = [["Sok", "សុខ"], ["Chan", "ចាន់"], ["Kim", "គឹម"], ["Heng", "ហេង"], ["Chea", "ជា"], ["Keo", "កែវ"], ["Long", "ឡុង"], ["Meas", "មាស"], ["Nhem", "ញ៉ែម"], ["Ouk", "អ៊ុក"], ["Phan", "ផាន"], ["Seng", "សេង"], ["Tep", "ទេព"], ["Yim", "យឹម"], ["Chhay", "ឆាយ"], ["Prak", "ប្រាក់"], ["Ros", "រស់"], ["Sam", "សំ"]] as const;
const FEMALE = [["Sreymom", "ស្រីមុំ"], ["Sophea", "សុភា"], ["Channary", "ចាន់ណារី"], ["Bopha", "បុប្ផា"], ["Kunthea", "គន្ធា"], ["Malis", "ម្លិះ"], ["Sreyneang", "ស្រីនាង"], ["Rachana", "រចនា"], ["Theary", "ធារី"], ["Phalla", "ផល្លា"], ["Sokha", "សុខា"], ["Leakhena", "លក្ខិណា"]] as const;
const MALE = [["Dara", "ដារ៉ា"], ["Vuthy", "វុទ្ធី"], ["Rithy", "រិទ្ធី"], ["Sovann", "សុវណ្ណ"], ["Piseth", "ពិសិដ្ឋ"], ["Bunthoeun", "ប៊ុនធឿន"], ["Makara", "មករា"], ["Samnang", "សំណាង"], ["Visal", "វិសាល"], ["Ratanak", "រតនៈ"], ["Sophal", "សុផល"], ["Virak", "វីរៈ"]] as const;

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Sample data must not be loaded in production");
  if (await db.student.count()) throw new Error("Students already exist; sample data was not loaded");
  const roles = new Map((await db.role.findMany()).map((r) => [r.name, r.id]));
  if (!roles.size) throw new Error("Run `npm run db:seed` first");

  await db.schoolSetting.update({ where: { id: 1 }, data: { name: "EduSphere Demo School (sample data)", nameKm: "សាលាគំរូ EduSphere" } });
  const passwordHash = await hashPassword("EduSphere-dev-2026");
  const demo = [["manager", "Demo Manager", "Management"], ["affairs", "Demo Student Affairs", "Student Affairs Staff"], ["teacher", "Demo Teacher", "Academic Staff"], ["viewer", "Demo Viewer", "Read-only Staff"]];
  for (const [id, name, role] of demo) await db.user.create({ data: { email: `${id}@edusphere.local`, name, roleId: roles.get(role)!, passwordHash } });
  const teacher = await db.user.findUniqueOrThrow({ where: { email: "teacher@edusphere.local" } });

  const programs = await Promise.all([
    db.program.create({ data: { code: "WEP", name: "Web Programming", nameKm: "កម្មវិធីគេហទំព័រ" } }),
    db.program.create({ data: { code: "SNAC", name: "System, Network Administration and Cybersecurity" } }),
  ]);
  const courseDefs = [["ENG", "English", 0], ["PL", "Professional Life", 0], ["ALG", "Algorithms", 1], ["WEB", "Web Development", 1], ["DB", "Databases", 1], ["LNX", "Linux Administration", 2], ["NET", "Networking", 2], ["SEC", "Cybersecurity", 2]] as const;
  const courses = await Promise.all(courseDefs.map(async ([code, name, p]) => ({ ...(await db.course.create({ data: { code, name } })), p })));
  const districts = await db.district.findMany(), communes = await db.commune.findMany({ select: { code: true, districtCode: true } });
  const provinceWeight = [["02", 14], ["01", 12], ["06", 10], ["17", 12], ["14", 9], ["03", 8], ["25", 7], ["21", 6], ["05", 5], ["04", 5], ["08", 4], ["12", 4], ["15", 4], ["20", 4], ["10", 3], ["13", 3], ["07", 3], ["22", 4], ["19", 2], ["16", 2], ["11", 1], ["18", 1], ["09", 1], ["24", 1]] as const;

  for (let year = 2005; year <= 2026; year++) {
    const finished = year <= 2024;
    const g = await db.$transaction(async (tx) => {
      const created = await tx.generation.create({ data: { name: `Generation ${year + 2}`, intakeYear: year, durationYears: 2, graduationYear: year + 2, status: finished ? "COMPLETED" : "ACTIVE" } });
      await syncGenerationYears(tx, created.id, year, 2);
      return created;
    });
    const years = await db.generationYear.findMany({ where: { generationId: g.id }, orderBy: { yearLevel: "asc" } });
    // Classes and curriculum exist only for recent intakes, like a real migration from paper.
    const detailed = year >= 2021;
    const classes: { id: string; programId: string; level: number; name: string }[] = [];
    const assessments: { id: string; max: number; programId: string; level: number }[] = [];
    for (const gy of detailed ? years : []) {
      const terms = [];
      for (const n of [1, 2]) terms.push(await db.term.upsert({ where: { academicYearId_sequence: { academicYearId: gy.academicYearId, sequence: n } }, update: {}, create: { academicYearId: gy.academicYearId, sequence: n, name: `Term ${n}`, startDate: day(year + gy.yearLevel - 1, n === 1 ? 1 : 7, 5), endDate: day(year + gy.yearLevel - 1, n === 1 ? 6 : 12, 20) } }));
      for (const [pi, p] of programs.entries()) {
        for (const name of pi ? ["A"] : ["A", "B"]) {
          const c = await db.class.create({ data: { generationYearId: gy.id, programId: p.id, name, room: `${pi ? "S" : "W"}${gy.yearLevel}${name}`, capacity: 60 } });
          classes.push({ id: c.id, programId: p.id, level: gy.yearLevel, name });
          if (year >= 2025 && name === "A") await db.classStaff.create({ data: { classId: c.id, userId: teacher.id } });
        }
        for (const [ci, course] of courses.filter((c) => c.p === 0 || c.p === pi + 1).entries()) {
          const o = await db.courseOffering.create({
            data: { generationYearId: gy.id, programId: p.id, courseId: course.id, termId: terms[ci % 2].id, credits: ci < 2 ? 2 : 4, assessments: { create: [{ name: "Assignment", weight: 30, sequence: 1 }, { name: "Midterm", weight: 30, sequence: 2 }, { name: "Final exam", weight: 40, sequence: 3 }] } },
            include: { assessments: true },
          });
          if (year + gy.yearLevel - 1 < 2026 || ci % 2 === 0) assessments.push(...o.assessments.map((a) => ({ id: a.id, max: 100, programId: p.id, level: gy.yearLevel })));
        }
      }
    }

    const size = int(38, 52) + (year - 2005) * 4 + int(-8, 10);
    const students: Prisma.StudentCreateManyInput[] = [], addresses: Prisma.StudentAddressCreateManyInput[] = [], family: Prisma.StudentFamilyCreateManyInput[] = [];
    const history: Prisma.StudentStatusHistoryCreateManyInput[] = [], enrollments: Prisma.ClassEnrollmentCreateManyInput[] = [], results: Prisma.StudentResultCreateManyInput[] = [];
    const internships: Prisma.InternshipCreateManyInput[] = [], jobs: Prisma.EmploymentRecordCreateManyInput[] = [];
    for (let n = 1; n <= size; n++) {
      const id = randomUUID(), female = rand() < 0.5 + (year - 2005) * 0.005, [lastEn, lastKm] = pick(LAST), [firstEn, firstKm] = pick<readonly [string, string]>(female ? FEMALE : MALE);
      const status: StatusKey = finished ? weighted([["GRADUATED", 88], ["DROPPED_OUT", 8], ["WITHDRAWN", 3], ["TRANSFERRED", 1]]) : weighted([["ACTIVE", 94], ["DROPPED_OUT", 4], ["SUSPENDED", 2]]);
      const program = year < 2010 || rand() < 0.65 ? programs[0] : programs[1], old = year < 2012;
      const missing = old && rand() < 0.25;
      students.push({
        id, studentCode: `${year + 2}-${String(n).padStart(4, "0")}`, firstNameEn: firstEn, lastNameEn: lastEn, firstNameKm: firstKm, lastNameKm: lastKm, gender: female ? "FEMALE" : "MALE",
        dateOfBirth: missing ? null : day(year - int(18, 22), int(1, 12), int(1, 28)), nationality: "Cambodian", phone: old ? null : `012 000 ${String(int(0, 999)).padStart(3, "0")}`, email: old ? null : `sample.${year}.${n}@example.com`,
        generationId: g.id, programId: program.id, status, admissionDate: day(year, 1, 5), scholarship: rand() < 0.7 ? "Full scholarship" : null, isHistorical: old,
        educationLevel: "UPPER_SECONDARY", highSchoolYear: year - 1, previousSchool: old ? null : "Sample High School",
      });
      const provinceCode = weighted(provinceWeight), district = pick(districts.filter((d) => d.provinceCode === provinceCode)), commune = pick(communes.filter((c) => c.districtCode === district.code));
      if (!(old && rand() < 0.08)) addresses.push({ studentId: id, type: "PERMANENT", provinceCode, districtCode: old ? null : district.code, communeCode: old ? null : commune?.code, residenceType: rand() < 0.85 ? "RURAL" : "URBAN" });
      addresses.push({ studentId: id, type: "BIRTH", provinceCode: rand() < 0.9 ? provinceCode : weighted(provinceWeight) });
      if (!old) {
        addresses.push({ studentId: id, type: "CURRENT", provinceCode: "12" });
        family.push({ studentId: id, fatherName: `Sample ${lastEn}`, fatherOccupation: pick(["Farmer", "Driver", "Teacher", "Construction worker"]), motherName: "Sample Mother", motherOccupation: pick(["Farmer", "Seller", "Housewife"]), familyMembers: int(3, 9), siblings: int(0, 6), emergencyName: `Sample ${lastEn}`, emergencyPhone: "012 000 000", emergencyRelationship: "Father" });
      }
      history.push({ studentId: id, newStatus: "ACTIVE", effectiveDate: day(year, 1, 5), reason: "Initial registration", changedByName: "Sample data" });
      const left = day(year + (status === "GRADUATED" ? 1 : int(0, 1)), status === "GRADUATED" ? 12 : int(2, 10), 15);
      if (status !== "ACTIVE") history.push({ studentId: id, previousStatus: "ACTIVE", newStatus: status, effectiveDate: left, reason: status === "GRADUATED" ? "Completed the program" : "Family reasons", changedByName: "Sample data" });

      const options = classes.filter((c) => c.programId === program.id), className = pick([...new Set(options.map((c) => c.name)), "A"]);
      for (const c of options.filter((c) => c.name === className && year + c.level - 1 <= 2026)) {
        const from = day(year + c.level - 1, 1, 5), until = day(year + c.level - 1, 12, 20);
        const gone = !["ACTIVE", "SUSPENDED", "GRADUATED"].includes(status);
        if (gone && left < from) continue;
        const current = !gone && !finished && year + c.level - 1 === 2026;
        enrollments.push({ studentId: id, classId: c.id, startDate: from, endDate: current ? null : gone && left < until ? left : until, status: current ? "ACTIVE" : gone && left < until ? "WITHDRAWN" : "COMPLETED" });
        const ability = 52 + rand() * 38;
        if (!gone) for (const a of assessments.filter((a) => a.programId === program.id && a.level === c.level)) results.push({ studentId: id, assessmentId: a.id, score: Math.min(a.max, Math.max(15, Math.round(ability + (rand() - 0.5) * 24))) });
      }
      if (status === "GRADUATED" && year >= 2015) {
        internships.push({ studentId: id, company: `Sample Company ${pick("ABCDEFGH".split(""))}`, position: program.code === "WEP" ? "Web developer intern" : "IT support intern", startDate: day(year + 1, 7, 1), endDate: day(year + 1, 12, 1) });
        if (rand() < 0.85) {
          const s = weighted<keyof typeof EMPLOYMENT>([["FULL_TIME", 74], ["PART_TIME", 5], ["SELF_EMPLOYED", 4], ["FREELANCE", 4], ["LOOKING", 8], ["FURTHER_STUDY", 5]]), employed = !["LOOKING", "FURTHER_STUDY"].includes(s);
          jobs.push({ studentId: id, status: s, company: employed ? `Sample Company ${pick("ABCDEFGH".split(""))}` : null, position: employed ? (program.code === "WEP" ? "Web developer" : "System administrator") : null, salary: employed ? int(25, 70) * 10 : null, startDate: employed ? day(year + 2, int(1, 6), 1) : null });
        }
      } else if (year === 2025 && status === "ACTIVE" && rand() < 0.4) internships.push({ studentId: id, company: `Sample Company ${pick("ABCDEFGH".split(""))}`, position: "Intern", startDate: day(2026, 9, 1), endDate: day(2027, 1, 31) });
    }
    await db.$transaction([
      db.student.createMany({ data: students }), db.studentAddress.createMany({ data: addresses }), db.studentFamily.createMany({ data: family }), db.studentStatusHistory.createMany({ data: history }),
      db.classEnrollment.createMany({ data: enrollments }), db.studentResult.createMany({ data: results }), db.internship.createMany({ data: internships }), db.employmentRecord.createMany({ data: jobs }),
      db.generation.update({ where: { id: g.id }, data: { lastStudentSeq: size } }),
    ]);
  }
  console.log("Sample data loaded:", { students: await db.student.count(), results: await db.studentResult.count() });
  console.log("Demo logins (password EduSphere-dev-2026):", demo.map((d) => `${d[0]}@edusphere.local`).join(", "));
}
main().then(() => db.$disconnect()).catch((e) => { console.error(e); process.exit(1); });
