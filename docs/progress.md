# Progress checklist

Status against the specification in `readme.md`. "Tested" means an automated test covers it.

| Module | Status |
|---|---|
| A. Executive dashboard, filters, drill-down | Done, totals tested against list, map and reports |
| B. Generations | Done, tested |
| C. Student records, registration, profile, documents | Done, tested |
| D. Cambodian geography, former names | Done. Former names have no automated test |
| E. Distribution map | Done at province level. Districts are shown as charts |
| F. Programs and classes, transfers | Done, tested |
| G. Academic years, curriculum, grading, results, transcript | Done, tested |
| H. Status history | Done, tested |
| I. Internships and employment | Done, employment rate tested |
| J. Search and filters | Done, Khmer search tested |
| K. Reports (12), Excel, CSV, PDF, print | Done. Every report is tested in every format |
| Public pages without sign-in: full-page student map (`/explore`) and smart search (`/search`) with suggestions, a sentence builder and follow-up questions, in English and Khmer | Done, tested. Added on request, not in `readme.md` |
| Import wizard, historical migration, history, error report | Done, tested |
| Roles, permissions, row-level access, audit log | Done, tested |
| Phone, tablet, desktop; light and dark | Every main page tested for overflow at 360, 768 and 1280 pixels |
| Docker, HTTPS proxy, backup and restore | Done. Backup and restore were rehearsed once by hand on a test stack; HTTPS with a real domain was not |

## Known limits

- The interface is in English. Khmer is supported in all data, search, imports and exports, but menus are not translated.
- Smart search answers questions about numbers of students by year, class, program, province, gender and status. It does not answer questions about grades or jobs.
- Imports accept 5,000 students per file. Split larger files.
- No email is sent. Administrators pass on temporary passwords themselves.
- Backups need the cron entry described in [deployment.md](deployment.md).
