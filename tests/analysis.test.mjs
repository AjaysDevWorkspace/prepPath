import test from 'node:test';
import assert from 'node:assert/strict';
import { topicBreakdown, buildFeedback } from '../src/lib/analysis.ts';

const item = (id, section, text, passageId = null, topic = null) => ({ id, section, topic, subject: 'General', passageId, marks: 1, negative: 0.25, text, options: ['a', 'b', 'c', 'd'] });
const names = { english: 'English Language', reasoning: 'Logical Reasoning' };

test('topic gaps, strong topics and feedback from one attempt', () => {
  const items = [
    item('1', 'english', 'Choose the word most similar in meaning'), item('2', 'english', 'Choose the synonym of X'),
    item('3', 'english', 'What is the main idea of the passage?', 'P'), item('4', 'english', 'The author implies', 'P'), item('5', 'english', 'Tone of the author', 'P'),
    item('6', 'reasoning', 'A is the father of B. How is B related?'), item('7', 'reasoning', 'If P is the brother of Q'), item('8', 'reasoning', 'Find the odd one out'),
  ];
  const d = o => ({ outcome: o, awarded: o === 'correct' ? 1 : o === 'incorrect' ? -0.25 : 0 });
  const details = [d('correct'), d('correct'), d('incorrect'), d('incorrect'), d('correct'), d('incorrect'), d('incorrect'), d('unanswered')];
  const topics = topicBreakdown(items, details, names);
  const t = name => topics.find(x => x.topic === name);
  assert.equal(t('Vocabulary: synonyms').status, 'strong');
  assert.equal(t('Blood relations').status, 'gap');
  assert.equal(t('Reading comprehension').accuracy, 33.3);
  assert.equal(topics[0].status, 'gap');
  const score = { score: 2, maxScore: 8, correct: 3, incorrect: 4, unanswered: 1, attempted: 7, negative: 1, excluded: 0, accuracy: 3 / 7 * 100 };
  const sections = [{ key: 'english', name: 'English Language', score: 2.5, max: 5, total: 5, excluded: 0 }, { key: 'reasoning', name: 'Logical Reasoning', score: -0.5, max: 3, total: 3, excluded: 0 }];
  const start = new Date('2026-12-10T10:00:00Z');
  const fb = buildFeedback({ score, sections, topics, items, details, durationMin: 10, startedAt: start, submittedAt: new Date('2026-12-10T10:10:00Z'), deadline: new Date('2026-12-10T10:10:00Z') });
  const text = fb.points.map(p => p.text).join('\n');
  assert.match(fb.headline, /2 of 8 \(25%\)/);
  assert.match(text, /Wrong answers cost you 1 mark/);
  assert.match(text, /Weakest section: Logical Reasoning/);
  assert.match(text, /Topic gap: Blood relations \(Logical Reasoning\)/);
  assert.match(text, /Passage-based questions: 33\.3% accuracy/);
  assert.match(text, /Time ran out with 1 question unanswered.*English Language ~6 min, Logical Reasoning ~4 min/);
});
