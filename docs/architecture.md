# Architecture

## Overview

```mermaid
flowchart LR
  B[Browser<br/>React, TanStack Query] -->|JSON over HTTPS| P[Caddy<br/>TLS]
  P --> R[Next.js route handlers<br/>src/app/api]
  R --> S[Services<br/>src/server/services]
  S --> D[(PostgreSQL)]
  S --> F[Private upload folder]
```

| Layer | Folder | Responsibility |
|---|---|---|
| Pages | `src/app/(app)` | Screens. They read and write only through the API |
| Shared UI | `src/components`, `src/hooks` | Design system, charts, filters, session |
| Shared rules | `src/lib` | Zod schemas, permissions, grading and filters, used by browser and server |
| API | `src/app/api` | Each route is wrapped by `route(permission, handler)`, which checks session, permission and request origin. `publicRoute` has no session check: only sign-in, the logo, health and `/api/public/*` use it |
| Services | `src/server/services` | Business rules, transactions, audit entries |
| Data | `prisma` | Schema, migrations, seeds |

## Database

```mermaid
erDiagram
  generations ||--o{ students : recruits
  generations ||--|{ generation_years : "studies in"
  academic_years ||--o{ generation_years : hosts
  academic_years ||--o{ terms : contains
  generation_years ||--o{ classes : has
  programs ||--o{ classes : offers
  programs ||--o{ students : "current program"
  classes ||--o{ class_enrollments : holds
  students ||--o{ class_enrollments : "class history"
  classes ||--o{ class_staff : "taught by"
  users ||--o{ class_staff : teaches
  generation_years ||--o{ course_offerings : curriculum
  programs ||--o{ course_offerings : curriculum
  courses ||--o{ course_offerings : "planned as"
  terms ||--o{ course_offerings : schedules
  course_offerings ||--|{ assessments : "graded by"
  assessments ||--o{ student_results : scores
  students ||--o{ student_results : earns
  grading_schemes ||--|{ grade_rules : defines
  grading_schemes |o--o{ generations : "used by"
  students ||--o{ student_addresses : "birth, home, current"
  students ||--o| student_contacts : family
  students ||--o{ student_documents : files
  students ||--|{ student_status_history : "status history"
  students ||--o{ internships : completes
  students ||--o{ employment_records : outcomes
  provinces ||--|{ districts : contains
  districts ||--|{ communes : contains
  communes ||--o{ villages : contains
  provinces |o--o{ student_addresses : locates
  roles ||--o{ users : assigned
  roles ||--o{ role_permissions : grants
  permissions ||--o{ role_permissions : granted
  users ||--o{ sessions : opens
  import_jobs ||--o{ import_errors : reports
  generations |o--o{ import_jobs : target
```

Tables without relationships: `audit_logs` (keeps names, so entries outlive users), `location_history` (former names and codes), `school_settings` (one row) and `rate_limits`.

### How the main tables relate

- **Generation, academic year, study year.** A generation is one intake, named after the year it graduates: students of 2005–2007 are Generation 2007. `graduation_year` is always `intake_year` plus the duration, and student codes start with it (`2007-0001`). `generation_years` links a generation to an academic year for each year of study, so in 2026 Generation 2028 is in Year 1 while Generation 2027 is in Year 2. Nothing assumes a fixed number of students or years.
- **School year dates.** The ministry sets them, so each academic year has its own start and end. A new year copies the nearest recorded year as a proposal. New dates can be applied to one year, all later years or all years, and years may not overlap. Anything that asks "which study year is it now?" reads these dates.
- **Class.** Belongs to a generation year and a program, so "A" in Year 1 and "A" in Year 2 are different classes. A student moves by closing one enrollment and opening another. A partial unique index allows one active enrollment per student.
- **Curriculum.** A course is planned per generation year, program and term, with its own credits and assessments. Changing next year's plan leaves earlier results alone.
- **Results.** Only raw scores are stored. Percentages, grades, GPA and averages are calculated from scores and the generation's grading scheme, so they cannot disagree.
- **Status.** The current status is on the student. Every change is also a row in `student_status_history`.
- **Addresses.** One table holds place of birth, home and current residence. Dashboards and the map use the home address unless another is chosen.

### Safeguards in the database

- `audit_logs` and `student_status_history` reject updates and deletes by trigger.
- Check constraints keep a district inside its province, and so on, keep end dates after start dates, and refuse negative scores and salaries.
- Trigram indexes make name, phone and code searches fast in Khmer and English.

## Security

| Risk | Measure |
|---|---|
| Passwords | scrypt with a salt for each user, 12 or more characters, forced change of temporary passwords |
| Sessions | Random token, only its hash is stored, HttpOnly and SameSite cookie, 12 hours, ended at once by deactivation or password reset |
| Access | Permission on every route. Academic staff see only students of their classes, enforced in the shared student query. Family and salary fields are removed on the server |
| CSRF | SameSite cookie and an Origin check on every write |
| XSS | React escaping, Content Security Policy, uploads always sent as downloads |
| Injection | Parameterised queries. CSV cells that look like formulas are neutralised |
| Uploads | Type decided by content, size limits, random names, stored outside the public folder |
| Public page | Visitors receive counts only (`src/server/services/public.ts` selects no names, codes or contacts). In questions about home province or outcome, and on the map, groups of 1–4 are hidden, together with a second group when subtraction would reveal them. Requests are limited per address. An administrator can switch the page off |
| Guessing | Sign-in limit per account and per address, stored in PostgreSQL |

The sign-in limit also means someone who knows an email can block that account for 15 minutes. This was accepted over unlimited guessing.

Hiding small groups makes it hard to learn about one person from the public page, not impossible: someone who compares many different questions may still narrow a group down. Switch the page off in Settings if that is a concern.

## Decisions

| Decision | Reason |
|---|---|
| Generations are named by graduation year | The school's own convention. It replaces the intake-year naming in `readme.md` |
| Smart search uses fixed rules (`src/lib/ask.ts` reads questions, `src/lib/suggest.ts` writes them for suggestions and follow-ups), not an AI service | The same question always gives the same exact numbers, it costs nothing, and no data leaves the school. It understands only the topics it was built for and says which words it left out |
| A year alone in a question means the generation | The school speaks of "2026" as a generation. The answer says so and offers the school year instead |
| Admission details are columns of `students`, not a `student_intakes` table | A student is admitted once. A second table would only add a join |
| Family and emergency contact share one `student_contacts` row | The specification asks for one of each, and one permission protects both |
| Sessions built on Node's crypto, no authentication library | Only email and password sign-in is needed, with instant revocation |
| SheetJS reads spreadsheets, ExcelJS writes them | SheetJS also reads old `.xls` files. ExcelJS produces formatting, dropdowns and filters |
| Statistics load one small row per student and group them in memory | Dashboard, map, reports and exports share one calculation and always agree. Suitable for tens of thousands of students; beyond that, move `groupFacts` into SQL |
| Students are archived, never deleted | Keeps academic history |
| PDFs use the Battambang font | It shapes Khmer correctly. It lacks accented Latin letters, so "Takéo" prints as "Takeo" |
| District analysis uses ranked bars, not district outlines | Students per district are few, and the available district outlines do not match the current official codes |

Sources and licences of the location data and map are in [data/README.md](../data/README.md).
