export type ImportField = { key: string; label: string; group: string; aliases: string[]; sensitive?: true };
const f = (group: string, key: string, label: string, ...aliases: string[]): ImportField => ({ key, label, group, aliases });

export const IMPORT_FIELDS: ImportField[] = [
  f("Identity", "studentCode", "Student code", "student id", "id", "code", "student no", "អត្តលេខ", "លេខកូដ"),
  f("Identity", "fullNameEn", "Full name (English, family name first)", "full name", "name", "english name", "latin name", "name in latin", "ឈ្មោះឡាតាំង"),
  f("Identity", "lastNameEn", "Last name (English)", "last name", "family name", "surname"),
  f("Identity", "firstNameEn", "First name (English)", "first name", "given name"),
  f("Identity", "fullNameKm", "Full name (Khmer, family name first)", "khmer name", "name in khmer", "ឈ្មោះ", "គោត្តនាម និងនាម", "នាមនិងគោត្តនាម"),
  f("Identity", "lastNameKm", "Last name (Khmer)", "គោត្តនាម", "នាមត្រកូល"),
  f("Identity", "firstNameKm", "First name (Khmer)", "នាម", "នាមខ្លួន"),
  f("Identity", "gender", "Gender", "sex", "ភេទ"),
  f("Identity", "dateOfBirth", "Date of birth", "dob", "birth date", "birthday", "ថ្ងៃខែឆ្នាំកំណើត"),
  f("Identity", "nationality", "Nationality", "សញ្ជាតិ"),
  f("Identity", "phone", "Phone number", "phone", "telephone", "mobile", "tel", "លេខទូរស័ព្ទ"),
  f("Identity", "email", "Email", "email address", "e-mail", "អ៊ីមែល"),
  f("Identity", "maritalStatus", "Marital status"),
  f("Admission", "generation", "Generation (graduation year)", "generation", "generation graduation year", "batch", "promotion", "graduation year", "ជំនាន់"),
  f("Admission", "program", "Program", "major", "skill", "course of study", "ជំនាញ"),
  f("Admission", "className", "Class", "class name", "group", "ថ្នាក់"),
  f("Admission", "yearLevel", "Class study year (1 or 2)", "year level", "study year"),
  f("Admission", "admissionDate", "Admission date", "enrolment date", "enrollment date", "start date"),
  f("Admission", "status", "Student status", "status", "ស្ថានភាព"),
  f("Admission", "scholarship", "Scholarship", "scholarship information", "អាហារូបករណ៍"),
  f("Admission", "admissionNotes", "Admission notes", "notes", "remark", "remarks", "ផ្សេងៗ"),
  f("Home address", "province", "Home province", "province", "hometown", "permanent province", "ខេត្ត"),
  f("Home address", "district", "Home district", "district", "khan", "srok", "ស្រុក"),
  f("Home address", "commune", "Home commune", "commune", "sangkat", "khum", "ឃុំ"),
  f("Home address", "village", "Home village", "village", "phum", "ភូមិ"),
  f("Home address", "residenceType", "Residence type (urban / rural)", "residence type"),
  f("Place of birth", "birthProvince", "Place of birth (province)", "place of birth", "birth province", "pob", "ទីកន្លែងកំណើត"),
  f("Current residence", "currentProvince", "Current province"),
  f("Current residence", "currentAddress", "Current address", "address", "អាសយដ្ឋានបច្ចុប្បន្ន"),
  f("Education", "previousSchool", "Previous school", "high school", "school", "វិទ្យាល័យ"),
  f("Education", "educationLevel", "Highest education level", "education level"),
  f("Education", "highSchoolYear", "High school graduation year", "bac ii year", "high school year"),
  f("Education", "educationBackground", "Education background"),
  ...([
    f("Family", "fatherName", "Father's name", "father", "father name", "ឈ្មោះឪពុក"),
    f("Family", "fatherOccupation", "Father's occupation"),
    f("Family", "motherName", "Mother's name", "mother", "mother name", "ឈ្មោះម្តាយ"),
    f("Family", "motherOccupation", "Mother's occupation"),
    f("Family", "guardianName", "Guardian name", "guardian"),
    f("Family", "familyMembers", "Number of family members", "family members"),
    f("Family", "siblings", "Number of siblings", "siblings"),
    f("Family", "emergencyName", "Emergency contact name", "emergency contact"),
    f("Family", "emergencyPhone", "Emergency contact phone", "emergency phone", "parent phone"),
    f("Family", "emergencyRelationship", "Emergency contact relationship", "relationship"),
  ].map((x): ImportField => ({ ...x, sensitive: true }))),
];

export const normalizeHeader = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, (m) => ` ${m.slice(1, -1)} `).replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

/** header index -> field key. Exact label or alias matches only, so a wrong guess never hides a column. */
export function suggestMapping(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {}, used = new Set<string>();
  headers.forEach((h, i) => {
    const n = normalizeHeader(h);
    const field = n && IMPORT_FIELDS.find((x) => !used.has(x.key) && [x.key.toLowerCase(), x.label, ...x.aliases].some((a) => normalizeHeader(a) === n));
    if (field) { mapping[i] = field.key; used.add(field.key); }
  });
  return mapping;
}
