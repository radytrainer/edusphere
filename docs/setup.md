# Development setup

You need Node.js 22 or later and PostgreSQL 14 or later (or Docker).

```bash
docker run -d --name edusphere-dev-db -p 5433:5432 -e POSTGRES_USER=edusphere \
  -e POSTGRES_PASSWORD=edusphere_dev -e POSTGRES_DB=edusphere postgres:17-alpine
cp .env.example .env       # then set DATABASE_URL, ADMIN_EMAIL and ADMIN_PASSWORD
npm ci
npx prisma generate
npm run db:migrate         # creates the tables
npm run db:seed            # permissions, roles, Cambodian locations, grading scheme, first administrator
npm run db:seed:sample     # optional: invented students, for development only
npm run dev                # http://localhost:3000
```

The sample data adds `manager@`, `affairs@`, `teacher@` and `viewer@edusphere.local`, one for each role, all with the password `EduSphere-dev-2026`. It refuses to run in production or when students already exist.

## Commands

| Command | Purpose |
|---|---|
| `npm run lint` | Type check |
| `npm run test:unit` | Calculation, parsing and validation rules. Needs no database |
| `npm test` | Builds the app, then runs every test |
| `npm run db:migrate:dev` | Create a migration after changing `prisma/schema.prisma` |

`npm test` drops and recreates a database named after `DATABASE_URL` with `_test` added, so it never touches development data. The database user must be allowed to create databases. Browser tests use an installed Chrome, Edge or Chromium (`CHROME_PATH` overrides the location) and are skipped when none is found.
