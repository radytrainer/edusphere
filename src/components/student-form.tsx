"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch, type Control, type FieldErrors, type FieldValues, type Resolver, type UseFormSetValue } from "react-hook-form";
import { toast } from "sonner";
import { useAction, useApi } from "@/hooks/use-data";
import { useClasses, useGenerationOptions, useLocationOptions, useProgramOptions } from "@/hooks/use-reference";
import { api, ApiError, type Json } from "@/lib/api";
import { EDUCATION, GENDER, MARITAL, options, RESIDENCE, STATUS } from "@/lib/labels";
import { studentSchema } from "@/lib/schemas";
import { ageFrom, cn, displayName, nameEn, nameKm, todayISO } from "@/lib/utils";
import type { StudentDetail } from "@/server/services/students";
import { Details, PageHeader } from "./common";
import { useSession } from "./session";
import { Button, Card, ErrorState, Skeleton } from "./ui/core";
import { applyServerErrors, FormField, type FieldDef } from "./ui/form-dialog";
import { useConfirm } from "./ui/overlay";

const ADDRESS = { provinceCode: "", districtCode: "", communeCode: "", villageCode: "", addressLine: "", residenceType: "" };
const FAMILY = { fatherName: "", fatherOccupation: "", motherName: "", motherOccupation: "", guardianName: "", familyMembers: "", siblings: "", emergencyName: "", emergencyPhone: "", emergencyRelationship: "" };
const EMPTY = {
  isHistorical: false, studentCode: "", lastNameKm: "", firstNameKm: "", lastNameEn: "", firstNameEn: "", gender: "", dateOfBirth: "", nationality: "Cambodian", phone: "", email: "", maritalStatus: "",
  birth: ADDRESS, permanent: ADDRESS, current: ADDRESS, family: FAMILY, previousSchool: "", educationLevel: "", highSchoolYear: "", previousStudyProvinceCode: "", educationBackground: "",
  generationId: "", programId: "", classId: "", admissionDate: todayISO(), status: "ACTIVE", scholarship: "", admissionNotes: "",
};
type Values = typeof EMPTY;
const PLACEHOLDER_ID = "00000000-0000-4000-8000-000000000000";

/** Cross-field rules run only once basic rules pass, so a generation not chosen yet must not hide errors on earlier steps. */
const resolver: Resolver<FieldValues> = async (values, context, opts) => {
  const result = await (zodResolver(studentSchema) as unknown as Resolver<FieldValues>)(values.generationId ? values : { ...values, generationId: PLACEHOLDER_ID }, context, opts);
  return values.generationId ? result : { values: {}, errors: { ...result.errors, generationId: { type: "required", message: "Select a generation" } } as FieldErrors };
};

type SectionProps = { control: Control<FieldValues>; errors: FieldErrors; setValue: UseFormSetValue<FieldValues> };
const Grid = ({ fields, control, errors, title }: { fields: FieldDef[]; title?: string } & Omit<SectionProps, "setValue">) => (
  <fieldset className="min-w-0">{title && <legend className="mb-3 font-semibold">{title}</legend>}<div className="grid gap-4 sm:grid-cols-2">{fields.map((f) => <FormField key={f.name} def={f} control={control} errors={errors} />)}</div></fieldset>
);

function AddressFields({ name, title, control, errors, setValue, brief, copyFrom }: SectionProps & { name: "birth" | "permanent" | "current"; title: string; brief?: boolean; copyFrom?: "permanent" }) {
  const address = useWatch({ control, name }) as typeof ADDRESS, source = useWatch({ control, name: copyFrom ?? name }) as typeof ADDRESS;
  const provinces = useLocationOptions(""), districts = useLocationOptions(address.provinceCode || null), communes = useLocationOptions(address.districtCode || null), villages = useLocationOptions(address.communeCode || null);
  const reset = (...keys: (keyof typeof ADDRESS)[]) => () => keys.forEach((k) => setValue(`${name}.${k}`, "", { shouldDirty: true }));
  const fields: FieldDef[] = [
    { name: `${name}.provinceCode`, label: "Province / capital", type: "select", options: provinces, placeholder: "Select province", onPick: reset("districtCode", "communeCode", "villageCode") },
    { name: `${name}.districtCode`, label: "District / khan", type: "select", options: districts, disabled: !address.provinceCode, placeholder: address.provinceCode ? "Select district" : "Choose a province first", onPick: reset("communeCode", "villageCode") },
    { name: `${name}.communeCode`, label: "Commune / sangkat", type: "select", options: communes, disabled: !address.districtCode, placeholder: address.districtCode ? "Select commune" : "Choose a district first", onPick: reset("villageCode") },
    { name: `${name}.villageCode`, label: "Village", type: "select", options: villages, disabled: !address.communeCode, placeholder: address.communeCode ? "Select village" : "Choose a commune first" },
    ...(brief ? [] : [{ name: `${name}.residenceType`, label: "Residence type", type: "select" as const, options: options(RESIDENCE) }, { name: `${name}.addressLine`, label: "Street, house or other details" }]),
  ];
  return (
    <div className="grid gap-3">
      <Grid title={title} fields={fields} control={control} errors={errors} />
      {copyFrom && source.provinceCode && <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setValue(name, { ...source }, { shouldDirty: true })}><Copy />Same as permanent home</Button>}
    </div>
  );
}

const STEPS = [
  { key: "personal", label: "Personal", fields: ["studentCode", "lastNameKm", "firstNameKm", "lastNameEn", "firstNameEn", "gender", "dateOfBirth", "nationality", "phone", "email", "maritalStatus"] },
  { key: "location", label: "Location", fields: ["birth", "permanent", "current"] },
  { key: "family", label: "Family", fields: ["family"] },
  { key: "education", label: "Education", fields: ["previousSchool", "educationLevel", "highSchoolYear", "previousStudyProvinceCode", "educationBackground"] },
  { key: "admission", label: "Admission", fields: ["generationId", "programId", "classId", "admissionDate", "status", "scholarship", "admissionNotes"] },
  { key: "review", label: "Review", fields: [] },
];

export function StudentForm({ student, generationId }: { student?: Json<StudentDetail>; generationId?: string }) {
  const router = useRouter(), { can } = useSession(), confirm = useConfirm(), { run, pending } = useAction(), editing = Boolean(student);
  const steps = STEPS.filter((s) => s.key !== "family" || can("students.view_family"));
  const [step, setStep] = useState(0), top = useRef<HTMLDivElement>(null);
  const { control, handleSubmit, trigger, setValue, setError, formState: { errors, isDirty } } = useForm<FieldValues>({ defaultValues: student ? toValues(student) : { ...EMPTY, generationId: generationId ?? "" }, resolver });
  const v = useWatch({ control }) as Values;
  const generations = useGenerationOptions(), programs = useProgramOptions(!editing), provinces = useLocationOptions("");
  const classes = useClasses(v.generationId || null, v.programId || null).data ?? [];
  const key = steps[step].key, last = step === steps.length - 1, ids = { control, errors };

  useEffect(() => {
    if (!isDirty || pending) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty, pending]);
  const goTo = (i: number) => { setStep(i); requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" })); };
  const stepOf = (field: string) => steps.findIndex((s) => s.fields.includes(field.split(".")[0]));
  const jump = async (i: number) => { if (i <= step || editing || (await trigger(steps.slice(step, i).flatMap((s) => s.fields)))) goTo(i); else toast.error("Please correct the highlighted fields first"); };

  const save = async (values: FieldValues, force = false) => {
    const body = { ...values };
    if (!can("students.view_family")) delete body.family;
    let duplicate = "";
    const ok = await run(async () => {
      try {
        const { id } = await api<{ id: string }>(student ? `/students/${student.id}` : `/students${force ? "?force=1" : ""}`, { method: student ? "PUT" : "POST", body });
        router.push(`/students/${id}`);
      } catch (e) {
        if (e instanceof ApiError && e.fields.duplicate) { duplicate = e.message; return; }
        if (applyServerErrors(e, setError)) { const i = stepOf(Object.keys((e as ApiError).fields)[0]); if (i >= 0) goTo(i); }
        throw e;
      }
    });
    if (duplicate) { if (await confirm({ title: "Register anyway?", description: `${duplicate} Continue only if this is a different person.`, confirmLabel: "Register anyway" })) await save(values, true); }
    else if (ok) toast.success(editing ? "Student updated" : "Student registered");
  };
  const submit = handleSubmit((values) => save(values), (errs) => { const i = Math.min(...Object.keys(errs).map(stepOf).filter((n) => n >= 0)); if (Number.isFinite(i)) goTo(i); toast.error("Please correct the highlighted fields"); });

  const label = (o: { value: string; label: string }[], value: string) => o.find((x) => x.value === value)?.label;
  const age = ageFrom(v.dateOfBirth), required = !v.isHistorical;
  return (
    <>
      <PageHeader crumbs={[{ label: "Students", href: "/students" }, ...(student ? [{ label: student.studentCode, href: `/students/${student.id}` }] : []), { label: editing ? "Edit" : "Register" }]} title={student ? `Edit ${displayName(student)}` : "Register a student"} description={editing ? "Status and class are changed from the profile, where their history is kept." : undefined} />
      <div ref={top} className="scroll-mt-20">
        <ol className="mb-4 flex gap-1 overflow-x-auto [scrollbar-width:none]" aria-label="Steps">
          {steps.map((s, i) => (
            <li key={s.key} className="min-w-fit flex-1"><button type="button" onClick={() => void jump(i)} aria-current={i === step ? "step" : undefined} className={cn("flex h-11 w-full items-center gap-2 border-b-2 px-2 font-medium whitespace-nowrap transition-colors md:h-10", i === step ? "border-primary" : i < step ? "border-primary/40 text-muted-foreground" : "border-border text-muted-foreground")}>
              <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full text-xs", i === step ? "bg-primary text-white" : i < step ? "bg-primary-soft text-primary dark:text-foreground" : "bg-muted")}>{i < step ? <Check className="size-3" /> : i + 1}</span><span className={cn(i !== step && "hidden sm:inline")}>{s.label}</span>
            </button></li>
          ))}
        </ol>
        <Card className="p-4 md:p-6">
          <form onSubmit={(e) => { e.preventDefault(); if (last) void submit(); else void jump(step + 1); }} noValidate className="grid gap-7">
            {key === "personal" && (
              <>
                <Grid {...ids} fields={[
                  { name: "isHistorical", label: "This is a historical record", type: "checkbox", wide: true, help: "For older students whose details are incomplete. Only a name and generation are required." },
                  { name: "lastNameKm", label: "Last name (Khmer)", lang: "km", placeholder: "គោត្តនាម" }, { name: "firstNameKm", label: "First name (Khmer)", lang: "km", placeholder: "នាម" },
                  { name: "lastNameEn", label: "Last name (English)" }, { name: "firstNameEn", label: "First name (English)" },
                  { name: "gender", label: "Gender", type: "select", options: options(GENDER), required }, { name: "dateOfBirth", label: "Date of birth", type: "date", required, help: age !== null && age >= 0 ? `${age} years old` : undefined },
                  { name: "studentCode", label: "Student code", placeholder: "Created automatically", help: editing ? undefined : "Leave empty unless the student already has a code" }, { name: "nationality", label: "Nationality" },
                ]} />
                <Grid {...ids} title="Contact" fields={[{ name: "phone", label: "Phone number", type: "tel" }, { name: "email", label: "Email", type: "email" }, { name: "maritalStatus", label: "Marital status", type: "select", options: options(MARITAL) }]} />
              </>
            )}
            {key === "location" && <><AddressFields {...ids} setValue={setValue} name="permanent" title="Permanent home" /><AddressFields {...ids} setValue={setValue} name="birth" title="Place of birth" brief copyFrom="permanent" /><AddressFields {...ids} setValue={setValue} name="current" title="Current residence" copyFrom="permanent" /></>}
            {key === "family" && (
              <>
                <Grid {...ids} title="Parents and guardian" fields={[{ name: "family.fatherName", label: "Father's name" }, { name: "family.fatherOccupation", label: "Father's occupation" }, { name: "family.motherName", label: "Mother's name" }, { name: "family.motherOccupation", label: "Mother's occupation" }, { name: "family.guardianName", label: "Guardian name" }, { name: "family.familyMembers", label: "Number of family members", type: "number" }, { name: "family.siblings", label: "Number of siblings", type: "number" }]} />
                <Grid {...ids} title="Emergency contact" fields={[{ name: "family.emergencyName", label: "Name" }, { name: "family.emergencyPhone", label: "Phone", type: "tel" }, { name: "family.emergencyRelationship", label: "Relationship to the student" }]} />
              </>
            )}
            {key === "education" && <Grid {...ids} fields={[{ name: "previousSchool", label: "Previous school" }, { name: "educationLevel", label: "Highest education level", type: "select", options: options(EDUCATION) }, { name: "highSchoolYear", label: "High school graduation year", type: "number" }, { name: "previousStudyProvinceCode", label: "Province of previous study", type: "select", options: provinces }, { name: "educationBackground", label: "Education background", type: "textarea", wide: true }]} />}
            {key === "admission" && <Grid {...ids} fields={[
              { name: "generationId", label: "Generation", type: "select", options: generations, required: true, onPick: () => setValue("classId", "") }, { name: "programId", label: "Program", type: "select", options: programs, onPick: () => setValue("classId", "") },
              ...(editing ? [] : [
                { name: "classId", label: "Class", type: "select", options: classes.map((c) => ({ value: c.id, label: `${c.program.code} ${c.name} · Year ${c.generationYear.yearLevel}` })), disabled: !v.generationId, placeholder: v.generationId ? "Assign later" : "Choose a generation first", help: v.generationId && !classes.length ? "No classes yet. You can assign one later." : undefined } satisfies FieldDef,
                { name: "status", label: "Status", type: "select", options: options(STATUS), required: true } satisfies FieldDef,
              ]),
              { name: "admissionDate", label: "Admission date", type: "date" }, { name: "scholarship", label: "Scholarship" }, { name: "admissionNotes", label: "Admission notes", type: "textarea", wide: true },
            ]} />}
            {key === "review" && <Details items={[
              ["Name (English)", nameEn(v)], ["Name (Khmer)", <span key="k" lang="km">{nameKm(v) || "–"}</span>], ["Student code", v.studentCode || "Created automatically"], ["Gender", label(options(GENDER), v.gender)], ["Date of birth", v.dateOfBirth && `${v.dateOfBirth.split("-").reverse().join("/")}${age !== null ? ` (${age} years)` : ""}`],
              ["Phone", v.phone], ["Email", v.email], ["Home province", label(provinces, v.permanent.provinceCode)], ["Place of birth", label(provinces, v.birth.provinceCode)], ["Previous school", v.previousSchool],
              ["Generation", label(generations, v.generationId)], ["Program", label(programs, v.programId)], ...(editing ? [] : [["Class", classes.find((c) => c.id === v.classId)?.name], ["Status", STATUS[v.status as keyof typeof STATUS]]] as [string, string | undefined][]),
            ]} />}
            <div className="flex flex-wrap justify-between gap-2 border-t pt-4">
              <Button variant="outline" onClick={() => (step ? goTo(step - 1) : router.back())}>{step ? "Back" : "Cancel"}</Button>
              <div className="flex gap-2">{editing && !last && <Button variant="outline" loading={pending} onClick={() => void submit()}>Save changes</Button>}<Button type="submit" loading={pending && last}>{last ? (editing ? "Save changes" : "Register student") : "Continue"}</Button></div>
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}

function toValues(s: Json<StudentDetail>): FieldValues {
  const pick = <T extends object>(shape: T, from: object | null | undefined): T => Object.fromEntries(Object.keys(shape).map((k) => [k, (from as Record<string, unknown> | null | undefined)?.[k] ?? ""])) as T;
  const at = (type: string) => pick(ADDRESS, s.addresses.find((a) => a.type === type));
  return { ...pick(EMPTY, s), isHistorical: s.isHistorical, dateOfBirth: s.dateOfBirth?.slice(0, 10) ?? "", admissionDate: s.admissionDate?.slice(0, 10) ?? "", classId: "", birth: at("BIRTH"), permanent: at("PERMANENT"), current: at("CURRENT"), family: pick(FAMILY, s.family) };
}
export function EditStudent({ id }: { id: string }) {
  const { data, error, refetch } = useApi<StudentDetail>(`/students/${id}`);
  if (error) return <Card><ErrorState message={error.message} retry={() => void refetch()} /></Card>;
  return data ? <StudentForm student={data} /> : <div className="grid gap-4" aria-busy><Skeleton className="h-9 w-64" /><Skeleton className="h-96" /></div>;
}
