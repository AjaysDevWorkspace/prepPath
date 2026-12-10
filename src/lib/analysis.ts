// Deterministic post-exam analysis: topic tagging, topic gaps and written feedback. No external services.

type Rule = [RegExp, string];
const ENGLISH: Rule[] = [
  [/\bsynonym|similar in meaning|closest in meaning|nearest in meaning/i, 'Vocabulary: synonyms'],
  [/\bantonym|opposite in meaning/i, 'Vocabulary: antonyms'],
  [/\bidiom|\bphrase\b|phrasal verb/i, 'Idioms & phrases'],
  [/one[- ]word substitut|single word for/i, 'One-word substitution'],
  [/\bspell|misspelt|misspelled/i, 'Spelling'],
  [/rearrange|jumbled|para ?jumble|logical (?:order|sequence)|correct order of (?:the )?sentences/i, 'Para jumbles'],
  [/\berror\b|grammatical(?:ly)?|incorrect part|spot the/i, 'Grammar: error spotting'],
  [/fill in the blank|blank\b|_{3,}/i, 'Fill in the blanks'],
  [/(?:meaning|sense) of the word|word .{0,40}(?:means|used)|as used in the passage/i, 'Vocabulary in context'],
  [/\b(?:tone|attitude) of the (?:author|passage)|main idea|central (?:idea|theme)|title for the passage|author (?:implies|suggests|argues)/i, 'Reading comprehension'],
];
const GK: Rule[] = [
  [/constitution|\barticle \d+|parliament|lok sabha|rajya sabha|supreme court|high court|amendment|fundamental right|president of india|election commission/i, 'Polity & constitution'],
  [/\baward|\bprize|oscar|nobel|booker|padma|bharat ratna/i, 'Awards & honours'],
  [/olympic|\bcup\b|tournament|championship|\bmedal|cricket|football|hockey|chess|grand slam/i, 'Sports'],
  [/budget|\bgdp\b|\brbi\b|inflation|repo rate|\bbank|economy|\btax|gst|fiscal|stock exchange/i, 'Economy'],
  [/summit|treaty|united nations|\bun\b|g20|brics|quad|bilateral|\bimf\b|\bwto\b|nato|asean|sco\b/i, 'International affairs'],
  [/\bisro\b|nasa|satellite|space mission|chandrayaan|gaganyaan|artificial intelligence|\bai\b|vaccine|technology/i, 'Science & technology'],
  [/appointed|new (?:chief|ceo|chairman|governor|director)|sworn in|elected as/i, 'Appointments'],
  [/written by|author of|\bbook\b|novel|autobiography/i, 'Books & authors'],
  [/(?:day|week) is (?:celebrated|observed)|observed on|theme (?:of|for) (?:the )?\d{4}|international day/i, 'Important days'],
  [/river|mountain|national park|tiger reserve|wildlife|capital of|located in|lake|ramsar|biosphere/i, 'Geography & environment'],
  [/dynasty|mughal|empire|independence|freedom (?:movement|struggle)|ancient|medieval|\bking\b|revolt|harappa/i, 'History'],
  [/\bscheme\b|yojana|mission\b|ministry|government of india|launched/i, 'Government schemes'],
];
const REASONING: Rule[] = [
  [/principle\s*[:\-]|\bfacts?\s*[:\-]|\bliable\b|liability|plaintiff|defendant|\btort|negligen/i, 'Legal reasoning'],
  [/syllogism|\ball \w+ are\b.*\bsome\b|\bno \w+ (?:is|are)\b.*conclusion/i, 'Syllogism'],
  [/seated|sitting|circular (?:table|arrangement)|in a row|facing (?:the )?(?:centre|center|north|south)|linear arrangement|floors?\b.*building/i, 'Seating & arrangement'],
  [/blood relation|father|mother|brother|sister|\bson\b|daughter|uncle|aunt|nephew|niece|grand(?:father|mother|son|daughter)|husband|wife/i, 'Blood relations'],
  [/code language|coded as|\bcoding\b|written as .{0,20}\bin that code/i, 'Coding-decoding'],
  [/series|next (?:number|term|letter)|missing (?:number|term)|comes next/i, 'Series'],
  [/\bdirection|north|south|east|west|turns? (?:left|right)|km (?:towards|to the)/i, 'Directions'],
  [/assumption|implicit/i, 'Assumptions'],
  [/strengthen|weaken|argument/i, 'Arguments'],
  [/course of action/i, 'Course of action'],
  [/cause|effect/i, 'Cause & effect'],
  [/conclusion|inference|infer|follows? from|must be true|cannot be true/i, 'Inferences & conclusions'],
  [/\bis to\b|analog|related in the same way/i, 'Analogies'],
  [/odd one|does not belong|different from the rest/i, 'Classification'],
  [/calendar|day of the week|\bclock|angle between the hands/i, 'Calendar & clocks'],
  [/\brank|position from|tallest|shortest|heaviest|lightest|ordering/i, 'Ranking & ordering'],
];
const SECTION_RULES: Record<string, Rule[]> = { english: ENGLISH, gk: GK, reasoning: REASONING };

/** Best-guess topic. With no section, only rules that are unambiguous across sections are tried. */
export function suggestTopic(text: string, sectionKey?: string | null, inPassage = false): string | null {
  const t = text || '';
  const order = sectionKey && SECTION_RULES[sectionKey] ? [SECTION_RULES[sectionKey]] : [ENGLISH, REASONING, GK];
  for (const rules of order) for (const [re, topic] of rules) if (re.test(t)) {
    if (topic === 'Reading comprehension' && sectionKey && sectionKey !== 'english') continue;
    return topic;
  }
  if (inPassage) return sectionKey === 'reasoning' ? 'Passage-based reasoning' : sectionKey === 'gk' ? 'Passage-based current affairs' : 'Reading comprehension';
  return null;
}

export type AnalysisItem = { id: string; section: string | null; topic: string | null; subject: string | null; passageId: string | null; marks: number; negative: number; text: string; options: string[] };
export type Outcome = { outcome: string; awarded: number };
export type TopicRow = { topic: string; section: string | null; sectionName: string; total: number; attempted: number; correct: number; incorrect: number; unanswered: number; score: number; max: number; accuracy: number | null; status: 'gap' | 'practice' | 'strong' };
export type FeedbackPoint = { tone: 'good' | 'warn' | 'tip'; text: string };

const pct = (n: number) => Math.round(n * 10) / 10;
const fmt = (n: number) => String(Math.round(n * 100) / 100);

export function topicLabel(item: AnalysisItem, sectionNames: Record<string, string>) {
  return item.topic?.trim() || suggestTopic(item.text + ' ' + item.options.join(' '), item.section, !!item.passageId)
    || (item.section && sectionNames[item.section] ? `${sectionNames[item.section]}: general` : item.subject && item.subject !== 'General' ? item.subject : 'General');
}

export function topicBreakdown(items: AnalysisItem[], details: Outcome[], sectionNames: Record<string, string>): TopicRow[] {
  const map = new Map<string, TopicRow>();
  items.forEach((item, i) => {
    const d = details[i]; if (!d || d.outcome === 'excluded') return;
    const topic = topicLabel(item, sectionNames); const key = (item.section || '') + '|' + topic;
    if (!map.has(key)) map.set(key, { topic, section: item.section, sectionName: item.section ? sectionNames[item.section] || '' : '', total: 0, attempted: 0, correct: 0, incorrect: 0, unanswered: 0, score: 0, max: 0, accuracy: null, status: 'strong' });
    const r = map.get(key)!;
    r.total++; r.max += item.marks; r.score += d.awarded;
    if (d.outcome === 'correct') { r.correct++; r.attempted++; } else if (d.outcome === 'incorrect') { r.incorrect++; r.attempted++; } else r.unanswered++;
  });
  const rows = [...map.values()].map(r => {
    const accuracy = r.attempted ? pct(r.correct / r.attempted * 100) : null;
    const skipped = r.total ? r.unanswered / r.total : 0;
    const status: TopicRow['status'] = (accuracy !== null && accuracy < 50) || (r.total >= 2 && skipped >= 0.5)
      ? 'gap' : (accuracy !== null && accuracy < 75) || r.unanswered > 0 ? 'practice' : 'strong';
    return { ...r, score: Math.round(r.score * 100) / 100, accuracy, status };
  });
  const rank = { gap: 0, practice: 1, strong: 2 };
  return rows.sort((a, b) => rank[a.status] - rank[b.status] || (b.max - b.score) - (a.max - a.score) || a.topic.localeCompare(b.topic));
}

export type FeedbackInput = {
  score: { score: number; maxScore: number; correct: number; incorrect: number; unanswered: number; attempted: number; negative: number; excluded: number; accuracy: number };
  sections: { key: string; name: string; score: number; max: number; total: number; excluded: number }[];
  topics: TopicRow[];
  items: AnalysisItem[]; details: Outcome[];
  durationMin: number; startedAt: Date; submittedAt: Date | null; deadline: Date;
};

export function buildFeedback(f: FeedbackInput): { headline: string; points: FeedbackPoint[]; timeUsedMin: number } {
  const s = f.score; const points: FeedbackPoint[] = [];
  const applicable = s.correct + s.incorrect + s.unanswered;
  const share = s.maxScore ? pct(s.score / s.maxScore * 100) : 0;
  const headline = applicable
    ? `You scored ${fmt(s.score)} of ${fmt(s.maxScore)} (${share}%), attempting ${s.attempted} of ${applicable} questions with ${pct(s.accuracy)}% accuracy.`
    : 'None of the questions in this exam had a verified answer, so nothing could be scored.';
  const scored = f.items.filter((_, i) => f.details[i]?.outcome !== 'excluded');
  const m = scored.length ? scored.reduce((n, q) => n + q.marks, 0) / scored.length : 1;
  const neg = scored.length ? scored.reduce((n, q) => n + q.negative, 0) / scored.length : 0;

  if (s.incorrect > 0 && s.negative > 0) points.push({ tone: 'warn', text: `Wrong answers cost you ${fmt(s.negative)} mark${s.negative === 1 ? '' : 's'} (${s.incorrect} incorrect). Without them your score would have been ${fmt(s.score + s.negative)}.` });
  if (s.attempted >= 5 && s.accuracy < 50 && s.incorrect >= 3 && neg > 0) points.push({ tone: 'tip', text: `Accuracy is below 50%. With +${fmt(m)} / −${fmt(neg)} marking, attempt a question when you can rule out at least two options; pure guesses only just break even.` });
  if (s.accuracy >= 75 && s.unanswered >= Math.max(3, Math.ceil(applicable * 0.15))) {
    const ev = s.accuracy / 100 * m - (1 - s.accuracy / 100) * neg;
    points.push({ tone: 'tip', text: `Your accuracy is ${pct(s.accuracy)}% but ${s.unanswered} questions were left blank. At this accuracy each extra attempt is worth about +${fmt(ev)} marks on average, so attempt more.` });
  }

  const secs = f.sections.filter(x => x.max > 0);
  if (secs.length >= 2) {
    const byShare = [...secs].sort((a, b) => b.score / b.max - a.score / a.max);
    const best = byShare[0], worst = byShare[byShare.length - 1];
    points.push({ tone: 'good', text: `Strongest section: ${best.name} (${fmt(best.score)} of ${fmt(best.max)}).` });
    if (worst.key !== best.key) points.push({ tone: 'warn', text: `Weakest section: ${worst.name} (${fmt(worst.score)} of ${fmt(worst.max)}). This is where you can gain the most marks.` });
  }

  const gaps = f.topics.filter(t => t.status === 'gap').slice(0, 3);
  for (const g of gaps) points.push({ tone: 'warn', text: `Topic gap: ${g.topic}${g.sectionName ? ` (${g.sectionName})` : ''}: ${g.correct} of ${g.attempted} attempted correct${g.unanswered ? `, ${g.unanswered} skipped` : ''}. Read the explanations below, then practise 15–20 questions on this topic.` });
  const strong = f.topics.filter(t => t.status === 'strong' && t.attempted >= 2).slice(0, 3);
  if (strong.length) points.push({ tone: 'good', text: `Strong topics: ${strong.map(t => t.topic).join(', ')}. Keep them warm with short mixed sets.` });

  const isPassage = (i: number) => !!f.items[i]?.passageId;
  const acc = (filter: (i: number) => boolean) => { let c = 0, a = 0; f.details.forEach((d, i) => { if (!filter(i)) return; if (d.outcome === 'correct') { c++; a++; } else if (d.outcome === 'incorrect') a++; }); return { c, a, acc: a ? c / a * 100 : null }; };
  const pa = acc(isPassage), oa = acc(i => !isPassage(i));
  if (pa.a >= 3 && pa.acc !== null && oa.acc !== null && pa.acc < oa.acc - 15) points.push({ tone: 'tip', text: `Passage-based questions: ${pct(pa.acc)}% accuracy against ${pct(oa.acc)}% elsewhere. Read the questions before the passage, find the line that supports your choice, and reject options that go beyond what the passage says.` });

  const end = f.submittedAt ? Math.min(f.submittedAt.getTime(), f.deadline.getTime()) : f.deadline.getTime();
  const used = Math.max(0, Math.round((end - f.startedAt.getTime()) / 60000));
  const left = Math.max(0, f.durationMin - used);
  const timedOut = !f.submittedAt || f.submittedAt.getTime() >= f.deadline.getTime() - 1000;
  if (timedOut && s.unanswered > 0) {
    const counts = f.sections.filter(x => x.total);
    const total = counts.reduce((n, x) => n + x.total, 0);
    const budget = counts.length >= 2 ? ' Try a time budget: ' + counts.map(x => `${x.name} ~${Math.round(f.durationMin * x.total / total)} min`).join(', ') + '.' : '';
    points.push({ tone: 'warn', text: `Time ran out with ${s.unanswered} question${s.unanswered === 1 ? '' : 's'} unanswered.${budget}` });
  } else if (left >= f.durationMin * 0.25 && s.unanswered > 0) points.push({ tone: 'tip', text: `You submitted with about ${left} minute${left === 1 ? '' : 's'} left and ${s.unanswered} question${s.unanswered === 1 ? '' : 's'} unanswered. Use spare time to revisit skipped and marked questions.` });
  else if (applicable) points.push({ tone: 'good', text: `Time: you used ${used} of ${f.durationMin} minutes.` });
  if (s.excluded) points.push({ tone: 'tip', text: `${s.excluded} question${s.excluded === 1 ? '' : 's'} had no verified answer and ${s.excluded === 1 ? 'was' : 'were'} not scored.` });
  return { headline, points, timeUsedMin: used };
}
