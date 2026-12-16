export type Scheme = { name: string; passMark: number; rules: { letter: string; minPercent: number; gradePoint: number; description: string | null }[] };
export type AssessmentDef = { id: string; weight: number; maxScore: number };

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Weighted percentage over the assessments scored so far. `complete` is true once every one has a score. */
export function finalPercent(assessments: AssessmentDef[], scores: Record<string, number | undefined>) {
  let earned = 0, weight = 0;
  for (const a of assessments) {
    const score = scores[a.id];
    if (score === undefined) continue;
    earned += (score / a.maxScore) * a.weight;
    weight += a.weight;
  }
  if (!weight) return null;
  return { percent: round2((earned / weight) * 100), complete: assessments.every((a) => scores[a.id] !== undefined) };
}

export function gradeFor(percent: number, scheme: Scheme) {
  const rule = [...scheme.rules].sort((a, b) => b.minPercent - a.minPercent).find((r) => percent >= r.minPercent);
  return rule ? { letter: rule.letter, gradePoint: rule.gradePoint, description: rule.description, passed: percent >= scheme.passMark } : null;
}

/** Credit-weighted grade point average. */
export function gpa(courses: { credits: number; gradePoint: number }[]) {
  const credits = courses.reduce((s, c) => s + c.credits, 0);
  return credits ? round2(courses.reduce((s, c) => s + c.credits * c.gradePoint, 0) / credits) : null;
}
export const mean = (values: number[]) => (values.length ? round2(values.reduce((a, b) => a + b, 0) / values.length) : null);
