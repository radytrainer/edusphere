export const GENDER = { MALE: "Male", FEMALE: "Female", OTHER: "Other" } as const;
export const MARITAL = { SINGLE: "Single", MARRIED: "Married", DIVORCED: "Divorced", WIDOWED: "Widowed" } as const;
export const RESIDENCE = { URBAN: "Urban", RURAL: "Rural" } as const;
export const STATUS = {
  APPLICANT: "Applicant", SELECTED: "Selected", ACTIVE: "Active", GRADUATED: "Graduated", DROPPED_OUT: "Dropped out",
  SUSPENDED: "Suspended", TRANSFERRED: "Transferred", WITHDRAWN: "Withdrawn",
} as const;
export const GENERATION_STATUS = { PLANNED: "Planned", ACTIVE: "Active", COMPLETED: "Completed" } as const;
export const EDUCATION = {
  PRIMARY: "Primary school", LOWER_SECONDARY: "Lower secondary (Grade 9)", UPPER_SECONDARY: "Upper secondary (Grade 12)",
  VOCATIONAL: "Vocational", ASSOCIATE: "Associate degree", BACHELOR: "Bachelor's degree", OTHER: "Other",
} as const;
export const EMPLOYMENT = {
  FULL_TIME: "Full-time", PART_TIME: "Part-time", SELF_EMPLOYED: "Self-employed", FREELANCE: "Freelance",
  LOOKING: "Looking for a job", FURTHER_STUDY: "Further study", NOT_LOOKING: "Not looking",
} as const;
export const ADDRESS_TYPE = { PERMANENT: "Permanent hometown", BIRTH: "Place of birth", CURRENT: "Current residence" } as const;
export const DOCUMENT_CATEGORIES = ["Birth certificate", "National ID", "High school certificate", "Transcript", "Family book", "Contract", "Other"] as const;
/** Outcomes that count as having a job. */
export const EMPLOYED_STATUSES = ["FULL_TIME", "PART_TIME", "SELF_EMPLOYED", "FREELANCE"] as const;

export type StatusKey = keyof typeof STATUS;
export type GenderKey = keyof typeof GENDER;
export type AddressTypeKey = keyof typeof ADDRESS_TYPE;

export const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));
export const NOT_RECORDED = "Not recorded";
