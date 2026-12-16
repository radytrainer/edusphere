import { z } from "zod";

/** Filter value meaning "this field is empty". */
export const NONE = "none";

const list = z.preprocess(
  (v) => (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : v),
  z.array(z.string().max(64)).max(2000).optional(),
);
const uuidList = list.refine((v) => !v || v.every((id) => id === NONE || z.uuid().safeParse(id).success), "Invalid id");
const uuid = z.preprocess((v) => v || undefined, z.uuid().optional());
const int = (min: number, max: number) => z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().int().min(min).max(max).optional());
const date = z.preprocess((v) => v || undefined, z.iso.date().optional());

/** One filter vocabulary shared by lists, dashboard, map, reports and exports. */
export const studentFilterSchema = z.object({
  q: z.string().trim().max(100).optional(),
  ids: uuidList,
  generationId: uuidList,
  programId: uuidList,
  classId: uuid,
  gender: list,
  status: list,
  provinceBasis: z.preprocess((v) => v || undefined, z.enum(["PERMANENT", "BIRTH", "CURRENT"]).default("PERMANENT")),
  provinceCode: list,
  districtCode: list,
  ageMin: int(0, 120),
  ageMax: int(0, 120),
  intakeFrom: int(1990, 2200),
  intakeTo: int(1990, 2200),
  academicYearId: uuid,
  yearLevel: int(1, 6),
  admittedFrom: date,
  admittedTo: date,
  employment: list,
  archived: z.preprocess((v) => v === true || v === "true", z.boolean()),
});
export type StudentFilters = z.infer<typeof studentFilterSchema>;
export const FILTER_KEYS = Object.keys(studentFilterSchema.shape) as (keyof StudentFilters)[];

export const parseFilters = (params: URLSearchParams) =>
  studentFilterSchema.parse(Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? undefined])));
