# MASTER PROJECT PROMPT: EduSphere
## Student Information Management & Analytics System

Act as a Senior Full-Stack Software Architect, UI/UX Designer, Database Engineer, Data Analyst, and Senior Software Developer.

Your task is to design and build a complete, production-ready web application named **EduSphere – Student Information & Analytics System**.

Do not build just a basic CRUD application. Build a professional, scalable, modern Student Information Management System (SIS) that helps school management manage student information, monitor academic progress, analyze demographics, generate reports, and track graduates.

---

# 1. PROJECT OVERVIEW

**Application Name:** EduSphere

**Tagline:** Manage Students. Understand Data. Empower Futures.

**Main Purpose:**

Centralize all student information from the school's establishment in 2005 until the present and future generations.

The school recruits new students every year. Each generation studies for two years.

Example:
- Generation 2025: Year 1 in 2025, Year 2 in 2026.
- Generation 2026: Year 1 in 2026, Year 2 in 2027.
- Generation 2027: Year 1 in 2027, Year 2 in 2028.

Multiple generations study simultaneously.

The number of students is different every year. Never hardcode student numbers, generations, programs, classes, or provinces.

All information must be managed dynamically through the database.

The system must support historical data from 2005, including incomplete historical student records.

# 2. TECHNOLOGY STACK

Use the following technologies:

Frontend:
- Next.js (latest stable version)
- TypeScript
- Tailwind CSS
- Shadcn UI
- Lucide Icons
- React Hook Form
- Zod validation

Backend:
- Node.js
- Next.js API Routes or a well-structured backend API
- RESTful API architecture

Database:
- PostgreSQL
- Prisma ORM
- Proper foreign keys, relationships, indexes, constraints, and migrations

Data Visualization:
- Recharts
- Interactive geographical maps
- Cambodia province choropleth map using GeoJSON and a suitable mapping library

Import / Export:
- ExcelJS for Excel
- CSV import/export
- PDF generation

Authentication:
- Secure authentication
- Role-based access control
- Session management

Deployment:
- Docker
- Docker Compose
- Environment variables
- Production-ready deployment configuration

Use maintainable architecture, reusable components, and clean code.

# 3. DESIGN SYSTEM AND UI/UX

Design a premium, modern SaaS dashboard.

Design references:
- Linear
- Notion
- Stripe Dashboard
- Vercel Dashboard
- Modern education management platforms

Visual direction:
- Professional and minimal
- Clean layouts
- Excellent typography
- Consistent spacing
- Rounded cards
- Subtle shadows
- Beautiful charts
- Clear information hierarchy
- Professional icons
- Consistent color system

Color palette:
- Primary: Professional Blue
- Secondary: Indigo
- Accent: Teal
- Background: Light neutral gray
- Cards: White
- Text: Dark slate
- Status colors: Green, Orange, Red

Support:
- Light mode
- Dark mode
- Responsive sidebar
- Collapsible navigation
- Responsive tables
- Skeleton loading
- Empty states
- Toast notifications
- Confirmation dialogs
- Tooltips
- Breadcrumb navigation

## Mobile-first requirements

Design for mobile screens first, then tablet and desktop.

Mobile:
- Bottom navigation or compact navigation
- Touch-friendly buttons
- Mobile-friendly student forms
- Responsive student profile
- Card-based student lists
- Easy filter controls
- No horizontal overflow
- Mobile-friendly charts

Tablet:
- Adaptive grid layouts
- Collapsible sidebar
- Responsive tables

Desktop:
- Full sidebar
- Advanced data tables
- Multi-column dashboard
- Detailed analytics

## Animation and interactions

Use Framer Motion or Motion for React.

Add professional and subtle animations:
- Page transitions
- Card entrance animations
- Number counter animations
- Sidebar transitions
- Modal animations
- Dropdown animations
- Chart animations
- Hover effects
- Loading transitions
- Interactive map hover effects

Do not overuse animations. Prioritize performance, accessibility, and usability.

# 4. MAIN APPLICATION MODULES

Create the following modules.

## Module A: Dashboard

Build a comprehensive management dashboard.

Display dynamic statistics:

- Total students
- Total generations
- Currently studying
- Graduated students
- Dropped-out students
- Male students
- Female students
- Total programs
- Students by province

Dashboard charts:

1. Student recruitment by generation.
2. Gender distribution.
3. Students by province.
4. Students by program.
5. Year 1 vs Year 2 comparison.
6. Student status distribution.
7. Student age distribution.
8. Annual student growth.

Add:
- Date filters
- Generation filters
- Program filters
- Province filters
- Gender filters
- Interactive chart tooltips
- Click chart segments to open filtered student lists
- Export dashboard reports

All statistics must come from PostgreSQL, not mock data.

## Module B: Generation Management

Manage annual student intake.

Features:
- Create generation
- Edit generation
- Delete generation (only when safe)
- View generation details
- Set intake year
- Set study duration
- Manage Year 1 and Year 2
- View total enrolled students
- View male/female statistics
- View programs
- View graduation status

Support generations from 2005 onward.

Generation data must be dynamic.

Example:

Generation 2025
- Intake year: 2025
- Year 1: 2025
- Year 2: 2026
- Status: Completed

Generation 2026
- Intake year: 2026
- Year 1: 2026
- Year 2: 2027
- Status: Active

## Module C: Student Management

This is the most important module.

Create a complete student information management interface.

Student information should be organized into tabs.

### Personal Information
- Student ID
- Student code
- First name (Khmer)
- Last name (Khmer)
- First name (English)
- Last name (English)
- Gender
- Date of birth
- Automatically calculated age
- Nationality
- Profile photo
- Phone number
- Email
- Marital status (optional)

### Geographical Information

Store structured Cambodian administrative locations.

- Place of birth province
- Permanent home province
- District / Khan
- Commune / Sangkat
- Village
- Current province
- Current district
- Current commune
- Current village
- Current address
- Residence type: Urban / Rural

Use cascading dropdowns:
Province → District → Commune → Village.

Users should not need to type province names manually.

### Family Information
- Father's name
- Mother's name
- Guardian name
- Parent occupations
- Number of family members
- Number of siblings
- Emergency contact name
- Emergency contact phone
- Relationship

### Education Information
- Previous school
- Highest education level
- High school graduation year
- Previous study province
- Education background

### Admission Information
- Intake generation
- Admission date
- Program
- Class
- Student status
- Scholarship information
- Admission notes

### Student Profile

Create a beautiful student profile page.

Display:
- Profile photo
- Full name
- Student code
- Generation
- Program
- Gender
- Age
- Province
- Contact information
- Current academic status

Tabs:
1. Overview
2. Personal Information
3. Family
4. Education
5. Academic History
6. Results
7. Internship & Employment
8. Documents
9. Activity History

Allow users to edit information based on their permissions.

## Module D: Cambodia Geographic Database

Build a geographical reference database for all 25 provinces/capital and their administrative subdivisions.

Structure:

Provinces
→ Districts / Khan
→ Communes / Sangkat
→ Villages

Requirements:
- Import official administrative data where available.
- Store Khmer and English names.
- Use unique administrative codes where available.
- Support historical location records where administrative boundaries or names change.
- Support searching in Khmer and English.
- Provide cascading dropdowns.

Do not invent administrative data. Use a reliable official or verifiable dataset.

## Module E: Cambodia Student Distribution Map

Create a professional interactive map of Cambodia.

This is an important feature.

Use a province-level choropleth map.

Features:
- Display all 25 provinces/capital.
- Color provinces based on student population.
- Darker colors represent higher student populations.
- Lighter colors represent lower student populations.
- Show student count on hover.
- Click a province to view detailed statistics.
- Display province ranking.
- Display gender distribution by province.
- Display generation distribution by province.
- Display program distribution by province.

Map filters:
- All generations
- Specific generation
- Gender
- Program
- Academic year
- Student status
- Permanent hometown
- Place of birth
- Current residence

When a province is selected, show:

Province: Battambang

- Total students
- Male
- Female
- Percentage of total students
- Number of generations represented
- Program distribution
- Age distribution
- Student list

Add a second visualization for geographical distribution using district-level data.

Important:
Use actual database records to calculate map values. Never use hardcoded sample statistics in production.

## Module F: Programs and Class Management

Support multiple study programs.

Examples:
- WEP – Web Programming
- SNAC – System, Network Administration and Cybersecurity

Allow administrators to:
- Create programs
- Edit programs
- Archive programs
- Create classes
- Assign rooms
- Assign students
- Manage Class A, Class B, etc.
- View class statistics

Do not hardcode program names.

## Module G: Academic Tracking

Track student academic progress across the two-year program.

Support:
- Academic years
- Year 1 and Year 2
- Terms
- Courses
- Student enrollment
- Class assignments
- Student transfers
- Academic status
- Graduation

Allow historical academic structures to differ when curriculum changes between generations.

## Module H: Student Results

Manage student academic performance.

Features:
- Course management
- Term management
- Score entry
- Examination results
- Grade calculations
- Student transcripts
- Performance reports
- Class averages
- Generation comparisons

Use configurable grading rules rather than hardcoding grading systems.

## Module I: Student Status and History

Track student status:

- Applicant
- Selected
- Active
- Graduated
- Dropped out
- Suspended
- Transferred
- Withdrawn

Store status history with:
- Previous status
- New status
- Effective date
- Reason
- Updated by

Never permanently delete important historical academic records.

## Module J: Internship and Employment

Track graduate outcomes.

Fields:
- Student
- Internship company
- Internship position
- Internship start date
- Internship end date
- Employment company
- Job position
- Employment status
- Salary (restricted access)
- Employment date
- Follow-up notes

Reports:
- Students in internship
- Full-time employed
- Looking for jobs
- Employment rates by generation
- Employment by program
- Employment by province

## Module K: Advanced Search

Create a powerful global search.

Allow search by:
- Student code
- Khmer name
- English name
- Phone
- Email
- Generation
- Province
- Program
- Class

Advanced filters:
- Gender
- Age range
- Intake year
- Academic year
- Province
- District
- Program
- Student status
- Graduation status

Use efficient database queries and pagination.

# 5. IMPORT AND EXPORT SYSTEM

This is a critical requirement.

Build a complete Excel/CSV import and export center.

### Import

Allow administrators to upload:
- XLSX
- XLS
- CSV

Import workflow:

Step 1: Upload file.

Step 2: Select target generation.

Step 3: Preview file contents.

Step 4: Map Excel columns to database fields.

Step 5: Validate records.

Step 6: Show errors and warnings.

Step 7: Detect duplicate students.

Step 8: Confirm import.

Step 9: Process records.

Step 10: Show import summary.

Import summary:
- Total records
- Successfully imported
- Failed records
- Duplicate records
- Skipped records

Allow downloading an error report.

### Export

Allow exporting:
- All students
- Selected students
- Filtered student lists
- Individual generation
- Students by province
- Students by gender
- Students by program
- Academic reports
- Graduate reports

Formats:
- Excel (.xlsx)
- CSV
- PDF

Create professionally formatted Excel templates with:
- School branding
- Column headers
- Filters
- Appropriate data types
- Multiple worksheets when needed

For PDF:
- Professional report title
- School logo
- Report generation date
- Summary statistics
- Tables
- Charts where appropriate
- Page numbers

### Data Migration

Build an import process specifically for historical student information from 2005 onward.

Allow older records to have missing optional fields.

Do not reject historical records simply because they lack email, phone, family details, or other optional information.

# 6. REPORTING AND ANALYTICS CENTER

Create a dedicated reporting center.

Report categories:

1. Student enrollment reports
2. Generation comparison reports
3. Gender demographic reports
4. Province demographic reports
5. District demographic reports
6. Age distribution reports
7. Program reports
8. Class reports
9. Academic performance reports
10. Graduation reports
11. Internship reports
12. Employment reports

Allow:
- Multiple filters
- Dynamic charts
- Tables
- Sorting
- Grouping
- Drill-down
- Excel/PDF export
- Printable reports

Users should be able to generate reports without writing SQL.

# 7. DATABASE DESIGN AND ARCHITECTURE

Design a normalized PostgreSQL database.

Suggested main tables:

- users
- roles
- permissions
- students
- student_intakes
- intake_years
- academic_years
- programs
- classes
- class_enrollments
- provinces
- districts
- communes
- villages
- student_contacts
- student_addresses
- student_documents
- student_status_history
- terms
- courses
- student_results
- internships
- employment_records
- import_jobs
- import_errors
- audit_logs

Review and improve this schema before implementation.

Important database rules:

1. Each student has a unique student code.
2. A generation represents an annual intake.
3. Each generation has a two-year study cycle.
4. Student numbers are calculated dynamically.
5. Students can have different programs.
6. Academic years and classes are related through foreign keys.
7. Personal student information should not be duplicated unnecessarily.
8. Historical records must be preserved.
9. Use transactions for important operations.
10. Add indexes for frequently searched fields.
11. Add created_at and updated_at fields.
12. Use soft deletion or archival where appropriate.
13. Use appropriate constraints and referential integrity.

Ensure the system supports historical academic structures and curriculum changes.

# 8. AUTHENTICATION AND PERMISSIONS

Implement role-based access control.

Suggested roles:

Super Administrator:
- Full system access
- User and role management
- Database configuration

Management:
- View dashboards
- Access reports
- View student information
- Export permitted reports

Student Affairs Staff:
- Create and edit student records
- Manage generations
- Manage enrollment

Academic Staff:
- View assigned student information
- Manage academic records and results

Read-only Staff:
- View permitted information only

Sensitive information such as family details and salary must have additional permissions.

Implement audit logs to record:
- User
- Action
- Record type
- Record ID
- Timestamp
- Changes made

# 9. USER EXPERIENCE REQUIREMENTS

Make the system extremely easy to use.

Avoid unnecessarily complicated workflows.

Examples:

- Register a student in a guided multi-step form.
- Automatically calculate age from date of birth.
- Automatically associate a student with their generation.
- Reuse existing province and program data.
- Use searchable dropdowns.
- Display useful validation messages.
- Provide quick actions.
- Allow bulk student operations.
- Use confirmation before destructive actions.
- Preserve form data when validation fails.
- Show clear success/error notifications.

Create helpful empty states explaining what the user should do next.

# 10. SECURITY AND DATA QUALITY

Implement:

- Server-side validation
- Authentication and authorization
- Secure password/session handling
- SQL injection protection
- XSS protection
- CSRF protection where applicable
- File upload validation
- Rate limiting for sensitive endpoints
- Database backups
- Environment variable protection
- Audit logs
- Data validation
- Duplicate detection
- Restricted access to personal information

Never expose secrets or database credentials in frontend code.

# 11. TESTING

Implement:

- Unit tests
- API tests
- Database integration tests
- Authentication tests
- Permission tests
- Import/export tests
- Student registration tests
- Generation management tests
- Report calculation tests
- Responsive UI tests

Test important edge cases:
- Different student counts per generation.
- Missing historical information.
- Students changing classes.
- Students changing status.
- Students belonging to different programs.
- Duplicate imports.
- Invalid geographical relationships.
- Concurrent student registration.

# 12. PROJECT DEVELOPMENT PHASES

Do not attempt to build the entire system in one giant component.

Build in manageable phases.

Phase 1: Project setup
- Architecture
- Database schema
- Prisma models
- Database migrations
- Authentication
- Design system
- Responsive layout

Phase 2: Core student management
- Generation management
- Student management
- Programs
- Classes
- Student profiles

Phase 3: Demographics
- Cambodian administrative data
- Geographic relationships
- Demographic reports
- Interactive Cambodia map

Phase 4: Academic management
- Academic years
- Terms
- Courses
- Results
- Student progression

Phase 5: Import and export
- Excel import
- CSV import
- Validation
- Duplicate detection
- Excel export
- PDF export

Phase 6: Analytics and reporting
- Dashboard
- Generation comparisons
- Gender analytics
- Province analytics
- Academic analytics
- Graduate analytics

Phase 7: Internship and alumni
- Internship tracking
- Employment tracking
- Alumni records

Phase 8: Quality and deployment
- Security
- Testing
- Performance
- Docker
- Backup and restore
- Production deployment documentation

# 13. IMPORTANT DEVELOPMENT INSTRUCTIONS

Follow these instructions strictly:

1. First inspect the existing project before changing anything.
2. If there is an existing application, preserve working functionality.
3. Start by creating a detailed project architecture and database ERD.
4. Explain the relationships between the database tables.
5. Build the system incrementally.
6. Use reusable components.
7. Use TypeScript properly. Avoid unnecessary `any`.
8. Do not put all business logic in frontend components.
9. Use clean service and repository patterns where appropriate.
10. All database operations must use the backend.
11. All dashboard statistics must be calculated from real database records.
12. Never use hardcoded student statistics in production.
13. Create seed data only for development and clearly label it as sample data.
14. Build responsive layouts from the beginning.
15. Ensure Khmer and English text render correctly.
16. Use proper loading, error, and empty states.
17. Make every button and interactive control functional.
18. Do not create decorative buttons that do nothing.
19. Implement proper form validation.
20. Document important implementation decisions.

For each phase:
- Explain what will be built.
- Implement the functionality.
- Test it.
- Fix errors.
- Update project documentation.
- Maintain a progress checklist.

Do not stop after creating a dashboard mockup. Implement the actual database, APIs, forms, search, reports, import/export, and map functionality.

# 14. FINAL EXPECTED RESULT

Deliver a complete application named EduSphere.

The final product should provide:

- A beautiful, professional dashboard.
- Complete student profiles.
- Annual generation management from 2005 onward.
- Two-year academic tracking.
- Province and demographic analytics.
- Interactive Cambodia student distribution map.
- Advanced student search.
- Excel/CSV import and export.
- PDF reports.
- Academic results management.
- Internship and employment tracking.
- Secure user roles and permissions.
- Audit history.
- Responsive mobile-first design.
- Light and dark themes.
- Docker deployment.
- Database backup and restore documentation.

The system must be scalable, maintainable, secure, accessible, and easy for non-technical school staff to use.

**Start now with Phase 1. First inspect the project, propose the architecture, create the database ERD, and implement the foundation. Do not skip database design or build the whole system as a static UI prototype.**