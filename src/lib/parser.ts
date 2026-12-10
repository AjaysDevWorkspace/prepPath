// Deterministic, dependency-free parsing of question papers and answer/solution keys.

export type ParsedPassage = { key: string; title: string; body: string; page: number; questionNumbers: number[] };
export type ParsedQuestion = { number: number; text: string; options: string[]; page: number; confidence: number; passageKey: string | null; topic: string | null };

const QUESTION = /^(?:Q(?:uestion)?\s*\.?\s*(?:no\.?\s*)?)?(\d{1,3})[.)\s:-]+(.+)$/i;
const OPTION = /^(?:\(([A-Ha-h])\)|([A-Ha-h])[.)])\s*(.+)$/;
const PASSAGE_START = /^(?:(?:directions?|instructions?)\b.{0,160}\b(?:passage|extract|paragraph|excerpt|read)\b|passage\s*(?:[-–:#]?\s*(?:[ivx]+|\d{1,2}|[a-z])\b)?(?:\s*[:.\-–]|\s*$)|read the (?:following|given|below)\b|(?:reading\s+)?comprehension\b)/i;
const RANGE = /(?:questions?|q\.?\s*nos?\.?|qs?\.?)\s*\(?\s*(\d{1,3})\s*(?:-|–|—|to|and|through)\s*(\d{1,3})/i;
const SECTION_HEAD = /^(?:(?:section|part)\s*[-–:]?\s*(?:[a-e]|[ivx]+|\d)\b.*|english(?: language)?|current affairs.*|general knowledge.*|general awareness|(?:logical|legal|analytical|critical) reasoning|quantitative (?:techniques|aptitude)|reasoning)\s*[:.\-–]?\s*$/i;
const PREAMBLE_NOISE = /instruction|marks?\b|duration|omr|candidate|booklet|roll\s*no|negative marking|time allowed/i;
const MAX_IMPLICIT_GROUP = 12;

/** Split "(a) one (b) two (c) three" into options when the letters run in sequence from A. */
export function splitInline(text: string): { head: string; options: string[] } {
  const marks = [...text.matchAll(/(?:^|\s)\(([A-Ha-h])\)\s*/g)];
  const seq = [] as RegExpMatchArray[];
  for (const m of marks) if (m[1].toUpperCase().charCodeAt(0) - 65 === seq.length) seq.push(m);
  if (seq.length < 2) return { head: text, options: [] };
  const options = seq.map((m, i) => text.slice(m.index! + m[0].length, i + 1 < seq.length ? seq[i + 1].index : undefined).trim());
  return { head: text.slice(0, seq[0].index).trim(), options: options.filter(Boolean) };
}

const joinText = (lines: string[]) => lines.join(' ').replace(/\s+/g, ' ').replace(/\s+([,.;:?!])/g, '$1').trim();

export function parseDocument(pages: string[]): { questions: ParsedQuestion[]; passages: ParsedPassage[] } {
  const lines = pages.flatMap((page, i) => page.split(/\n/).map(s => s.trim()).filter(Boolean).map(text => ({ text, page: i + 1 })));
  const questions: ParsedQuestion[] = [];
  const passages: ParsedPassage[] = [];
  let current: ParsedQuestion | null = null;
  let loose: { text: string; page: number }[] = [];      // lines after a question's options: option tail or a passage
  let preamble: { text: string; page: number }[] = [];   // lines before the first question of a block
  let capture: { title: string; body: string[]; page: number; from?: number; to?: number } | null = null;
  let active: { key: string; from?: number; to?: number; count: number } | null = null;
  let last = 0;

  const newPassage = (title: string, body: string[], page: number, from?: number, to?: number) => {
    const key = 'p' + (passages.length + 1);
    passages.push({ key, title: title || `Passage ${passages.length + 1}`, body: joinText(body), page, questionNumbers: [] });
    active = { key, from, to, count: 0 };
  };
  const implicitPassage = (block: { text: string; page: number }[]) => {
    const text = joinText(block.map(l => l.text));
    if (block.length >= 3 && text.length >= 350 && !PREAMBLE_NOISE.test(text.slice(0, 200))) { newPassage('', block.map(l => l.text), block[0].page); return true; }
    return false;
  };
  const flush = () => {
    if (current) {
      if (loose.length && current.options.length) current.options[current.options.length - 1] += ' ' + joinText(loose.map(l => l.text));
      questions.push(current); last = current.number;
    }
    current = null; loose = [];
  };
  const attach = (n: number): string | null => {
    if (!active) return null;
    if (active.from !== undefined && active.to !== undefined) {
      if (n >= active.from && n <= active.to) return active.key;
      if (n > active.to) active = null;
      return null;
    }
    if (active.count >= MAX_IMPLICIT_GROUP) { active = null; return null; }
    active.count++; return active.key;
  };
  const closeCapture = () => {
    if (!capture) return;
    const c = capture; capture = null;
    const range = c.from !== undefined ? c : (() => { const m = c.body.join(' ').match(RANGE); return m ? { from: Number(m[1]), to: Number(m[2]) } : {}; })();
    newPassage(c.title, c.body, c.page, range.from, range.to);
  };

  for (const { text: line, page } of lines) {
    if (line.length <= 70 && SECTION_HEAD.test(line) && !QUESTION.test(line)) { flush(); if (capture) closeCapture(); active = null; preamble = []; continue; }
    if (PASSAGE_START.test(line)) {
      flush(); if (capture) closeCapture();
      const m = line.match(RANGE);
      const isDirections = /^(?:directions?|instructions?|read the)/i.test(line);
      capture = { title: isDirections || line.length <= 60 ? line.slice(0, 200) : '', body: isDirections || line.length <= 60 ? [] : [line], page, from: m ? Number(m[1]) : undefined, to: m ? Number(m[2]) : undefined };
      preamble = []; continue;
    }
    const q = line.match(QUESTION);
    if (capture) {
      const n = q ? Number(q[1]) : -1;
      const plausible = q && (capture.from !== undefined ? n === capture.from : (n === last + 1 || n === last + 2 || n === 1)) && capture.body.length > 0;
      if (!plausible) { capture.body.push(line); continue; }
      closeCapture();
    }
    if (q && (!current || current.options.length > 0 || /\?|\bwhich\b|\bwhat\b/i.test(q[2]))) {
      if (current && current.options.length && loose.length) {
        const start = loose.findIndex(l => l.text.length >= 60);
        if (start >= 0 && implicitPassage(loose.slice(start))) loose = loose.slice(0, start);
      }
      if (!current && preamble.length) implicitPassage(preamble);
      preamble = [];
      flush();
      const n = Number(q[1]);
      const inline = splitInline(q[2]);
      current = { number: n, text: inline.head || q[2], options: inline.options, page, confidence: 0.7, passageKey: attach(n), topic: null };
      continue;
    }
    const opt = line.match(OPTION);
    if (current && (opt || splitInline(line).options.length >= 2) && !loose.length) {
      const inline = splitInline(line);
      if (inline.options.length >= 2 && !inline.head) current.options.push(...inline.options);
      else if (opt) current.options.push(opt[3]);
      continue;
    }
    if (current) { if (current.options.length) loose.push({ text: line, page }); else current.text += ' ' + line; }
    else preamble.push({ text: line, page });
  }
  flush(); if (capture) closeCapture();

  const valid = questions.filter(q => q.text.length >= 4 && q.options.length >= 2 && q.options.length <= 8);
  for (const q of valid) {
    q.text = joinText([q.text]); q.options = q.options.map(o => joinText([o]));
    q.confidence = q.options.length === 4 ? 0.85 : 0.6;
    const p = passages.find(x => x.key === q.passageKey);
    if (p) p.questionNumbers.push(q.number);
  }
  const used = passages.filter(p => p.questionNumbers.length);
  return { questions: valid.map(q => ({ ...q, passageKey: used.some(p => p.key === q.passageKey) ? q.passageKey : null })), passages: used };
}

export function parseQuestions(pages: string[]) { return parseDocument(pages).questions; }

/** "1. B" / "1-B, 2-C" lines. */
export function parseAnswerKey(text: string): Record<number, string[]> {
  const entries: Record<number, string[]> = {};
  for (const line of text.split(/[\n,;]+/)) {
    const m = line.trim().match(/^(?:Q\s*)?(\d{1,3})\s*[.)\s:\-=]+\s*\(?([A-Da-d](?:\s*[/&+]\s*[A-Da-d])*)\)?\s*$/i);
    if (m) entries[Number(m[1])] = m[2].toUpperCase().split(/\s*[/&+]\s*/);
  }
  return entries;
}

/** Answer keys that may also carry solutions: "12. (c) Explanation: ..." followed by continuation lines. */
export function parseSolutions(text: string): { answers: Record<number, string[]>; explanations: Record<number, string> } {
  const answers: Record<number, string[]> = {}; const explanations: Record<number, string> = {};
  const ENTRY = /^(?:Q(?:uestion)?\s*\.?\s*(?:no\.?\s*)?)?(\d{1,3})\s*[.)\s:\-=]+\s*(?:ans(?:wer)?\s*[:.\-]?\s*)?(?:\(([A-Ha-h](?:\s*[/&+]\s*[A-Ha-h])*)\)|([A-Ha-h](?:\s*[/&+]\s*[A-Ha-h])*)(?=$|\s*[.:\-–)]|\s+(?:sol|exp|because|reason|∵)))\s*[.:\-–)]?\s*(.*)$/i;
  const LEAD = /^(?:sol(?:ution)?|exp(?:lanation)?|reason|ans(?:wer)?)\s*[.:\-–]\s*/i;
  let cur: number | null = null;
  for (const raw of text.split(/\n/)) {
    const line = raw.trim(); if (!line) continue;
    if ((line.match(/\d{1,3}\s*[.)\s:\-=]+\s*\(?[A-Da-d]\)?\s*[,;]/g) || []).length >= 1 && /[,;]/.test(line) && line.length < 200 && !/[a-z]{4,}/i.test(line.replace(/\b[A-Da-d]\b/g, ''))) {
      Object.assign(answers, parseAnswerKey(line)); cur = null; continue;
    }
    const m = line.match(ENTRY);
    if (m) { cur = Number(m[1]); answers[cur] = (m[2] || m[3]).toUpperCase().split(/\s*[/&+]\s*/); const rest = m[4].replace(LEAD, '').trim(); if (rest) explanations[cur] = rest; continue; }
    if (cur !== null) { const add = line.replace(LEAD, ''); explanations[cur] = ((explanations[cur] || '') + ' ' + add).trim(); }
  }
  for (const k of Object.keys(explanations)) explanations[Number(k)] = explanations[Number(k)].slice(0, 3000);
  return { answers, explanations };
}
