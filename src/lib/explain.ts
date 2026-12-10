// Optional: draft explanations with a local Ollama model. Off unless OLLAMA_MODEL is set. No paid API.
export const explainerConfigured = () => Boolean(process.env.OLLAMA_MODEL);

export function explanationPrompt(q: { text: string; options: string[]; correct: string[] }, passage?: { title: string; body: string } | null) {
  const opts = q.options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join('\n');
  return [
    'You are a tutor for Indian entrance and government exams. Explain the answer to one multiple-choice question.',
    `The verified correct answer is ${q.correct.join(', ')}. Do not change it or suggest another answer.`,
    'In 3 to 5 plain sentences: say why the correct option is right, then briefly why each other option is wrong. No headings, no markdown.',
    passage ? `Passage (${passage.title}):\n${passage.body.slice(0, 4000)}` : '',
    `Question: ${q.text}\n${opts}`,
  ].filter(Boolean).join('\n\n');
}

export async function draftExplanation(q: { text: string; options: string[]; correct: string[] }, passage?: { title: string; body: string } | null) {
  const base = (process.env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
  const res = await fetch(base + '/api/generate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: process.env.OLLAMA_MODEL, prompt: explanationPrompt(q, passage), stream: false, options: { temperature: 0.2 } }),
    signal: AbortSignal.timeout(90000),
  });
  if (!res.ok) throw new Error(`Local model returned ${res.status}. Check that Ollama is running and the model "${process.env.OLLAMA_MODEL}" is pulled.`);
  const json = await res.json() as { response?: string };
  const text = (json.response || '').replace(/\s+\n/g, '\n').trim();
  if (!text) throw new Error('Local model returned an empty explanation.');
  return text.slice(0, 2000);
}
