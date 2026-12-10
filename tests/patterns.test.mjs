import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBlueprint, sectionFor, sectionSummary } from '../src/lib/patterns.ts';

const ailet = { duration: 120, sections: [
  { key: 'english', name: 'English Language', questions: 50, marks: 1, negative: 0.25, range: [1, 50], aliases: ['English'] },
  { key: 'gk', name: 'Current Affairs & General Knowledge', questions: 30, marks: 1, negative: 0.25, range: [51, 80], aliases: ['GK', 'Current Affairs'] },
  { key: 'reasoning', name: 'Logical Reasoning', questions: 70, marks: 1, negative: 0.25, range: [81, 150], aliases: ['Reasoning', 'Logical Reasoning'] },
] };
const q = (number, subject = 'General') => ({ id: 'q' + number, number, subject });

test('subject beats question-number range; General falls back to range', () => {
  assert.equal(sectionFor(q(10, 'Logical Reasoning'), ailet.sections), 'reasoning');
  assert.equal(sectionFor(q(10, 'current-affairs'), ailet.sections), 'gk');
  assert.equal(sectionFor(q(60), ailet.sections), 'gk');
  assert.equal(sectionFor(q(200), ailet.sections), null);
});

test('full AILET paper keeps the real 120-minute timer and section order', () => {
  const bp = buildBlueprint(Array.from({ length: 150 }, (_, i) => q(150 - i)), ailet);
  assert.equal(bp.complete, true);
  assert.equal(bp.duration, 120);
  assert.deepEqual(bp.sections.map(s => s.picked.length), [50, 30, 70]);
  assert.equal(bp.sections[0].picked[0].number, 1);
  assert.equal(bp.maxMarks, 150);
});

test('short PDF scales the timer and reports unassigned and surplus questions', () => {
  const qs = [...Array.from({ length: 30 }, (_, i) => q(i + 1)), q(300), q(301, 'English')];
  const bp = buildBlueprint(qs, ailet);
  assert.equal(bp.complete, false);
  assert.equal(bp.picked, 31);
  assert.equal(bp.duration, Math.ceil(120 * 31 / 150));
  assert.deepEqual(bp.unassigned.map(x => x.number), [300]);
  const many = buildBlueprint(Array.from({ length: 35 }, (_, i) => q(i + 1, 'GK')), ailet);
  assert.equal(many.sections[1].picked.length, 30);
  assert.equal(many.sections[1].surplus, 5);
});

test('section summary totals score and applicable marks per section', () => {
  const rows = sectionSummary(
    [{ section: 'english', marks: 1 }, { section: 'english', marks: 1 }, { section: 'gk', marks: 1 }, { section: 'gk', marks: 1 }],
    [{ outcome: 'correct', awarded: 1 }, { outcome: 'incorrect', awarded: -0.25 }, { outcome: 'unanswered', awarded: 0 }, { outcome: 'excluded', awarded: 0 }],
    { english: 'English Language', gk: 'GK' });
  assert.deepEqual(rows.map(r => [r.key, r.score, r.max, r.correct, r.incorrect, r.unanswered, r.excluded]), [['english', 0.75, 2, 1, 1, 0, 0], ['gk', 0, 1, 0, 0, 1, 1]]);
});

test('passage sets stay whole: placed by first question, never split to fill a section', () => {
  const small = { duration: 60, sections: [
    { key: 'english', name: 'English', questions: 5, marks: 1, negative: 0.25, range: [1, 50], aliases: ['English'] },
    { key: 'gk', name: 'GK', questions: 5, marks: 1, negative: 0.25, range: [51, 80], aliases: ['GK'] } ] };
  const qs = [1, 2, 3, 4].map(n => ({ ...q(n), passageId: 'P1' }))           // 4-question passage
    .concat([5, 6, 7].map(n => ({ ...q(n), passageId: 'P2' })))             // 3-question passage: cannot fit after P1
    .concat([q(8)], [50, 51].map(n => ({ ...q(n), passageId: 'P3' })));    // straddles 50/51: goes with Q50 to English
  const bp = buildBlueprint(qs, small);
  assert.deepEqual(bp.sections[0].picked.map(x => x.number), [1, 2, 3, 4, 8]);
  assert.equal(bp.sections[0].splitSkipped, 5);
  assert.equal(bp.sections[0].passageSets, 1);
  assert.equal(bp.sections[1].picked.length, 0);
});
