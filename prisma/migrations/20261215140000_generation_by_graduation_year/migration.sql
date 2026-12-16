-- A generation is called by the year it graduates: students who start in 2005 and finish in 2007 are Generation 2007.
ALTER TABLE generations ADD COLUMN graduation_year INTEGER;
UPDATE generations SET graduation_year = intake_year + duration_years;
ALTER TABLE generations ALTER COLUMN graduation_year SET NOT NULL;
CREATE UNIQUE INDEX generations_graduation_year_key ON generations (graduation_year);
ALTER TABLE generations ADD CONSTRAINT generations_graduation CHECK (graduation_year = intake_year + duration_years);

-- Automatic names and student codes used the intake year. Both are unique, so they move through a temporary value.
UPDATE students s SET student_code = '~' || g.graduation_year || substr(s.student_code, 5)
  FROM generations g WHERE g.id = s.generation_id AND s.student_code ~ ('^' || g.intake_year || '-[0-9]{4,}$');
UPDATE students SET student_code = substr(student_code, 2) WHERE student_code LIKE '~%';
UPDATE generations SET name = '~' || graduation_year WHERE name = 'Generation ' || intake_year;
UPDATE generations SET name = 'Generation ' || graduation_year WHERE name = '~' || graduation_year;
