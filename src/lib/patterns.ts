import type { PatternSection } from '@/db/schema';

export type PatternLike = { duration: number; sections: PatternSection[] };
export type BlueprintQuestion = { id: string; number: number; subject: string | null; passageId?: string | null };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * Which section a question belongs to.
 * 1. Its subject matches a section name/alias ("English", "GK", "Logical Reasoning"...).
 * 2. Otherwise its question number falls in the section's printed range (AILET Q1–50 = English).
 * The default subject "General" counts as no subject.
 */
export function sectionFor(q: BlueprintQuestion, sections: PatternSection[]): string | null {
  const subject = q.subject && norm(q.subject) !== 'general' ? norm(q.subject) : '';
  if (subject) {
    const bySubject = sections.find(s => [s.key, s.name, ...s.aliases].some(a => norm(a) === subject));
    if (bySubject) return bySubject.key;
  }
  const byRange = sections.find(s => s.range && q.number >= s.range[0] && q.number <= s.range[1]);
  return byRange ? byRange.key : null;
}

/**
 * Sort approved questions into the pattern's sections, in the real exam's section order.
 * A passage and its questions travel together: the whole set goes to the section of its
 * lowest-numbered question, and a section is never filled with half a passage.
 */
export function buildBlueprint<Q extends BlueprintQuestion>(questions: Q[], pattern: PatternLike) {
  const sorted = [...questions].sort((a, b) => a.number - b.number);
  const groups: Q[][] = [];
  const byPassage = new Map<string, Q[]>();
  for (const q of sorted) {
    if (q.passageId) { const g = byPassage.get(q.passageId); if (g) { g.push(q); continue; } const ng = [q]; byPassage.set(q.passageId, ng); groups.push(ng); }
    else groups.push([q]);
  }
  const buckets = new Map<string, Q[][]>(pattern.sections.map(s => [s.key, []]));
  const unassigned: Q[] = [];
  for (const g of groups) {
    const key = sectionFor(g[0], pattern.sections) ?? g.map(q => sectionFor(q, pattern.sections)).find(Boolean) ?? null;
    if (key) buckets.get(key)!.push(g); else unassigned.push(...g);
  }
  const sections = pattern.sections.map(s => {
    const sets = buckets.get(s.key)!;
    const picked: Q[] = []; let found = 0; let splitSkipped = 0;
    for (const g of sets) { found += g.length; if (picked.length + g.length <= s.questions) picked.push(...g); else if (g.length > 1) splitSkipped += g.length; }
    return { key: s.key, name: s.name, required: s.questions, found, marks: s.marks, negative: s.negative,
      picked, surplus: Math.max(0, found - picked.length), passageSets: sets.filter(g => g.length && g[0].passageId && picked.includes(g[0])).length, splitSkipped };
  });
  const required = sections.reduce((n, s) => n + s.required, 0);
  const picked = sections.reduce((n, s) => n + s.picked.length, 0);
  const complete = picked === required;
  // Short PDF: keep marking and section order, scale the timer to the questions present.
  const duration = complete || !required ? pattern.duration : Math.max(5, Math.ceil(pattern.duration * picked / required));
  return { sections, unassigned, required, picked, complete, duration,
    maxMarks: sections.reduce((n, s) => n + s.picked.length * s.marks, 0) };
}

/** Section-wise score from the scorer's per-question details. */
export function sectionSummary(entries: { section: string | null; marks: number }[], details: { outcome: string; awarded: number }[], names: Record<string, string>) {
  const out = new Map<string, { key: string; name: string; total: number; correct: number; incorrect: number; unanswered: number; excluded: number; score: number; max: number }>();
  entries.forEach((e, i) => {
    const key = e.section || 'other';
    if (!out.has(key)) out.set(key, { key, name: names[key] || 'Other', total: 0, correct: 0, incorrect: 0, unanswered: 0, excluded: 0, score: 0, max: 0 });
    const row = out.get(key)!; const d = details[i];
    row.total++; row.score += d.awarded; if (d.outcome !== 'excluded') row.max += e.marks;
    if (d.outcome === 'correct') row.correct++; else if (d.outcome === 'incorrect') row.incorrect++; else if (d.outcome === 'unanswered') row.unanswered++; else row.excluded++;
  });
  return [...out.values()];
}
