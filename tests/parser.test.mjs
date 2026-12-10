import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDocument, parseSolutions, splitInline } from '../src/lib/parser.ts';
import { suggestTopic } from '../src/lib/analysis.ts';

const passage = 'The idea of the rule of law is older than most modern constitutions. It insists that no person is above the law and that',
  passage2 = 'every exercise of public power must be traceable to a legal source. Courts in many countries have treated this principle as part of',
  passage3 = 'the basic structure of governance, and scholars continue to debate whether it requires only formal equality or also substantive fairness.';

const page1 = [
  'SECTION A: ENGLISH LANGUAGE',
  'Directions (Q. 1-3): Read the following passage carefully and answer the questions that follow.',
  passage, passage2, passage3,
  '1. What is the central idea of the passage?',
  '(a) Courts are supreme (b) No one is above the law (c) Constitutions are new (d) Scholars agree',
  '2. The word "traceable" as used in the passage means',
  'A. hidden', 'B. able to be followed back', 'C. temporary', 'D. illegal',
  '3. Which of the following is NOT stated in the passage?',
  'A. The idea is old', 'B. Scholars debate its scope', 'C. It applies only to judges', 'D. Courts value it',
  '4. Choose the word most similar in meaning to "candid".',
  'A. frank', 'B. secret', 'C. rude', 'D. lazy',
].join('\n');
const page2 = [
  'Read the following passage and answer the questions.',
  'Monsoon rainfall in India supplies most of the annual water used for agriculture, and variations in its timing affect sowing decisions,',
  'reservoir levels and food prices. A delayed onset can reduce early kharif sowing, while excess rain in a short period can cause floods',
  'that damage standing crops. Forecasting has improved, but local variability still makes planning difficult for small farmers.',
  '5. According to the passage, a delayed monsoon can',
  'A. raise reservoir levels', 'B. reduce early sowing', 'C. end floods', 'D. stop forecasting',
  '6. What makes planning difficult for small farmers?',
  'A. Local variability', 'B. Floods only', 'C. Prices', 'D. Reservoirs',
  'SECTION B: CURRENT AFFAIRS AND GENERAL KNOWLEDGE',
  '7. Which Article of the Constitution deals with the right to equality?',
  'A. Article 14', 'B. Article 21', 'C. Article 32', 'D. Article 356',
].join('\n');

test('passages with explicit and implicit ranges, inline options, section breaks', () => {
  const { questions, passages } = parseDocument([page1, page2]);
  assert.deepEqual(questions.map(q => q.number), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(passages.length, 2);
  assert.deepEqual(passages[0].questionNumbers, [1, 2, 3]);
  assert.match(passages[0].title, /^Directions/);
  assert.match(passages[0].body, /^The idea of the rule of law.*substantive fairness\.$/);
  assert.deepEqual(passages[1].questionNumbers, [5, 6]);
  assert.match(passages[1].body, /^Monsoon rainfall/);
  const q = n => questions.find(x => x.number === n);
  assert.deepEqual(q(1).options, ['Courts are supreme', 'No one is above the law', 'Constitutions are new', 'Scholars agree']);
  assert.equal(q(4).passageKey, null, 'Q4 is outside the 1-3 range');
  assert.equal(q(7).passageKey, null, 'section break ends the passage');
  assert.equal(q(3).options[3], 'Courts value it', 'passage text must not leak into options');
  assert.equal(q(4).topic, null, 'topics are tagged once the section is known');
});

test('long unlabelled text between questions becomes a passage, short wrap stays in the option', () => {
  const text = ['1. Which is a prime number?', 'A. 4', 'B. 6', 'C. 7', 'D. 9 and also', 'nine',
    'The committee met for three days to review the draft policy on urban transport, hearing from commuters, operators and planners.',
    'Members noted that bus frequency mattered more to riders than new routes, and that fare integration across modes was overdue.',
    'The final report recommended dedicated lanes on six corridors and a single ticket valid on buses and the metro for ninety minutes.',
    '2. What did riders value most?', 'A. New routes', 'B. Bus frequency', 'C. Metro', 'D. Lower fares',
    '3. How long is the single ticket valid?', 'A. 30 minutes', 'B. 60 minutes', 'C. 90 minutes', 'D. A day'].join('\n');
  const { questions, passages } = parseDocument([text]);
  assert.equal(questions[0].options[3], '9 and also nine');
  assert.equal(passages.length, 1);
  assert.deepEqual(passages[0].questionNumbers, [2, 3]);
});

test('solutions key: answers with explanations and continuation lines; compact keys', () => {
  const { answers, explanations } = parseSolutions(['1. (b) Explanation: The passage says no person is above the law.', 'It is the opening claim.', '2. B', '3. Ans: c Sol. Only judges is never stated.', '4-A, 5-B, 6-A', 'Q7. (a)'].join('\n'));
  assert.deepEqual(answers, { 1: ['B'], 2: ['B'], 3: ['C'], 4: ['A'], 5: ['B'], 6: ['A'], 7: ['A'] });
  assert.equal(explanations[1], 'The passage says no person is above the law. It is the opening claim.');
  assert.equal(explanations[3], 'Only judges is never stated.');
  assert.equal(explanations[2], undefined);
});

test('inline option splitting needs letters in sequence', () => {
  assert.deepEqual(splitInline('Pick one (a) red (b) blue').options, ['red', 'blue']);
  assert.deepEqual(splitInline('Section (b) of the Act').options, []);
});

test('topic suggestions by section', () => {
  assert.equal(suggestTopic('If A is the father of B and B is the sister of C', 'reasoning'), 'Blood relations');
  assert.equal(suggestTopic('Principle: A person is liable for negligence. Facts: Ravi\'s father ...', 'reasoning'), 'Legal reasoning');
  assert.equal(suggestTopic('Who won the 2026 Booker Prize?', 'gk'), 'Awards & honours');
  assert.equal(suggestTopic('Which body conducts elections to Parliament? A. Election Commission B. Supreme Court', null), 'Polity & constitution');
  assert.equal(suggestTopic('What does the author imply?', 'english', true), 'Reading comprehension');
  assert.equal(suggestTopic('Plain question', 'reasoning', true), 'Passage-based reasoning');
});
