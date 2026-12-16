import { describe, expect, it } from "vitest";
import { understand, type Question } from "@/lib/ask";
import { EMPTY, followUps, phrase, suggest } from "@/lib/suggest";
import { protect } from "@/lib/small-groups";

const words = {
  programs: [{ code: "WEP", name: "Web Programming", nameKm: "សរសេរកម្មវិធីវេប" }, { code: "SNA", name: "System and Network Administration", nameKm: null }],
  provinces: [{ code: "02", nameEn: "Battambang", nameKm: "បាត់ដំបង" }, { code: "12", nameEn: "Phnom Penh", nameKm: "រាជធានីភ្នំពេញ" }, { code: "08", nameEn: "Kandal", nameKm: "កណ្តាល" }],
  classNames: ["A", "B"],
};
const ask = (q: string) => understand(q, words);
const year = (kind: string, from: number, to = from, bare = false) => ({ kind, from, to, bare });

describe("questions", () => {
  it.each<[string, Partial<Question>]>([
    ["I want to know 2026 how many male or female students each class", { years: year("generation", 2026, 2026, true) as Question["years"], by: "class", gender: null }],
    ["how many female students in generation 2024", { years: year("generation", 2024) as Question["years"], gender: "FEMALE", by: null }],
    ["batch 2008", { years: year("generation", 2008) as Question["years"] }],
    ["2005-2007", { years: year("generation", 2007) as Question["years"] }],
    ["students in school year 2026-2027 by program", { years: year("academic", 2026) as Question["years"], by: "program" }],
    ["academic year 2025 men per class", { years: year("academic", 2025) as Question["years"], by: "class", gender: "MALE" }],
    ["generations 2020 to 2024 by generation", { years: year("generation", 2020, 2024) as Question["years"], by: "generation" }],
    ["students who started in 2023", { years: year("intake", 2023) as Question["years"], status: null }],
    ["how many girls from Phnom Penh study web programming", { gender: "FEMALE", provinces: ["12"], programs: ["WEP"] }],
    ["SNA students by province", { programs: ["SNA"], by: "province" }],
    ["how many boys in WEP A year 2", { programs: ["WEP"], classNames: ["A"], yearLevel: 2, gender: "MALE" }],
    ["first year class B", { yearLevel: 1, classNames: ["B"] }],
    ["how many dropped out in generation 2020", { status: "DROPPED_OUT", years: year("generation", 2020) as Question["years"] }],
    ["how many students are studying now?", { status: "ACTIVE" }],
    ["femal studens from batambang", { gender: "FEMALE", provinces: ["02"] }],
    ["ឆ្នាំ ២០២៦ មាននិស្សិតស្រីប៉ុន្មាននាក់", { gender: "FEMALE", years: year("generation", 2026, 2026, true) as Question["years"] }],
    ["ជំនាន់ 2026 មានប្រុសស្រីប៉ុន្មាននាក់ ក្នុងថ្នាក់នីមួយៗ", { gender: null, by: "class", years: year("generation", 2026) as Question["years"] }],
    ["និស្សិតមកពីខេត្តកណ្តាល", { provinces: ["08"], by: null }],
  ])("%s", (q, expected) => expect(ask(q)).toMatchObject({ ...expected, unknown: [] }));

  it("does not read the article in “a class” as class A", () => expect(ask("how many students in a class")).toMatchObject({ classNames: [], by: "class" }));
  it("reports words it does not know instead of guessing", () => {
    expect(ask("phone number of Sok Dara")).toMatchObject({ years: null, unknown: ["phone", "sok", "dara"] });
    expect(ask("")).toMatchObject({ years: null, by: null, unknown: [] });
  });
  it("copes with very long or odd input", () => { for (const q of ["(".repeat(5000), "§ # 2026 § [", "9".repeat(400)]) expect(() => ask(q)).not.toThrow(); });
});

describe("questions without an answer", () => {
  it.each([
    ["how are you?", "greeting"], ["Hello", "greeting"], ["thank you", "greeting"], ["who are you", "greeting"], ["សួស្តី", "greeting"],
    ["what is the weather in Phnom Penh", "unrelated"], ["2026 world cup", "unrelated"], ["I love pizza", "unrelated"], ["how many students have a car", "unrelated"], ["asdfgh", "unrelated"], ["what do you do", "unrelated"],
    ["phone number of female students in 2026", "personal"], ["names of students in WEP", "personal"], ["who is Sok Dara", "personal"], ["ឈ្មោះនិស្សិតឆ្នាំ 2026", "personal"],
    ["best students 2026", "results"], ["how many students passed the exam in 2026", "results"], ["how many graduated students have a job", "jobs"], ["how many teachers", "staff"], ["  ", "empty"],
  ])("%s: %s", (q, reason) => expect(ask(q).reason).toBe(reason));
  it.each(["hello, how many students in 2026?", "2026", "how many", "total", "all students", "WEP", "Battambang", "class A", "female", "និស្សិតសរុបប៉ុន្មាននាក់", "I want to know 2026 how many male or female students each class"])("answers: %s", (q) => expect(ask(q)).toMatchObject({ reason: null, unknown: [] }));
});

describe("small groups", () => {
  const c = (male: number, female: number) => ({ total: male + female, male, female });
  it("leaves larger groups as they are", () => expect(protect(c(20, 25), [c(10, 10), c(10, 15)]).rows).toEqual([{ ...c(10, 10), few: false }, { ...c(10, 15), few: false }]));
  it("hides a second group when one could be worked out from the total", () => {
    const { rows, whole } = protect(c(26, 22), [c(2, 1), c(8, 7), c(16, 14)]);
    expect(whole.total).toBe(48);
    expect(rows.map((r) => r.total)).toEqual([null, null, 30]);
  });
  it("hides the gender split when one side is very small", () => expect(protect(c(1, 30), []).whole).toEqual({ total: 31, male: null, female: null, few: false }));
  it("hides a very small total, but says when nobody matches", () => { expect(protect(c(2, 1), []).whole.total).toBeNull(); expect(protect(c(0, 0), []).whole.total).toBe(0); });
});

describe("suggestions", () => {
  const years = [2024, 2025, 2026], generation = year("generation", 2025) as Question["years"];
  it.each<Partial<Question>>([
    {}, { years: generation, by: "class" }, { years: year("generation", 2020, 2022) as Question["years"], by: "generation" }, { years: year("academic", 2025) as Question["years"], yearLevel: 2, programs: ["WEP"], classNames: ["A"], gender: "FEMALE" },
    { years: year("intake", 2023) as Question["years"], status: "DROPPED_OUT" }, { provinces: ["12", "08"], by: "province", status: "GRADUATED" }, { programs: ["SNA"], status: "ACTIVE", gender: "MALE", by: "program" },
  ])("a written question reads back the same: %j", (part) => {
    const q = { ...EMPTY, ...part }, back = ask(phrase(q, words));
    expect({ ...back, provinces: back.provinces.sort() }).toEqual({ ...q, provinces: [...q.provinces].sort() });
  });
  it("complete the word being typed", () => {
    expect(suggest("female students from bat", words, years).map((s) => s.text)).toEqual(["female students from Battambang"]);
    expect(suggest("students 202", words, years)[0].text).toBe("students generation 2024");
    expect(suggest("students 2026 by cl", words, years).map((s) => s.text)).toEqual(["students 2026 by class"]);
    expect(suggest("", words, years)).toEqual([]);
  });
  it("offer what a finished question does not say yet, and always something that is understood", () => {
    const list = suggest("students in 2026", words, years);
    expect(list.map((s) => s.add)).toEqual(["by class", "by province", "by program", "female"]);
    for (const s of list) expect(ask(s.text).unknown).toEqual([]);
  });
  it("lead from one answer to the next", () => {
    const next = followUps({ ...EMPTY, years: generation, by: "class" }, "class", words, years);
    expect(next.map((n) => n.label)).toEqual(["By province", "By program", "Only female", "Generation 2024", "Generation 2026"]);
    for (const n of next) expect(ask(n.q).unknown).toEqual([]);
  });
});
