const GEMINI_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=AIzaSyDqoL_bpAcuJFRDBGEmEV_y3zoQ3a63i94';

interface Message {
  role: string;
  content: string;
}

async function callGemini(messages: Message[], temperature = 0.3): Promise<string> {
  const systemParts: string[] = [];
  const contents: { role: string; parts: { text: string }[] }[] = [];

  for (const msg of messages) {
    if (msg.role === 'system') {
      systemParts.push(msg.content);
    } else {
      contents.push({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: [{ text: msg.content }],
      });
    }
  }

  const body: Record<string, unknown> = {
    contents,
    generationConfig: { temperature },
  };

  if (systemParts.length) {
    body.systemInstruction = { parts: [{ text: systemParts.join('\n\n') }] };
  }

  const res = await fetch(GEMINI_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Gemini ${res.status}: ${text.slice(0, 200)}`);
  }

  const json = await res.json();
  const parts = json?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new Error('Gemini returned no content');
  }

  const result = parts.map((p: { text?: string }) => p?.text || '').join('').trim();
  if (!result) throw new Error('Gemini returned empty text');
  return result;
}

function parseJSON(raw: string): unknown {
  const text = raw.trim();
  try {
    return JSON.parse(text);
  } catch {
    /* fallback */
  }
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try {
      return JSON.parse(fenced[1]);
    } catch {
      /* fallback */
    }
  }
  const objIdx = text.indexOf('{');
  const arrIdx = text.indexOf('[');
  const starts: number[] = [];
  if (objIdx >= 0) starts.push(objIdx);
  if (arrIdx >= 0) starts.push(arrIdx);
  if (!starts.length) throw new Error('No JSON found in response');
  const start = Math.min(...starts);
  const endObj = text.lastIndexOf('}');
  const endArr = text.lastIndexOf(']');
  const end = Math.max(endObj, endArr);
  if (end <= start) throw new Error('No JSON close found');
  return JSON.parse(text.slice(start, end + 1));
}

const FEYNMAN_SYSTEM = `Sen \u2014 psixologiya bo'yicha tajribali o'qituvchisan. Talabaning Feynman uslubidagi tushuntirishini baholaysan.
Faqat JSON qaytar. Format:
{"score": 0-10 butun son, "verdict": "A'lo" | "Yaxshi" | "Qoniqarli" | "Qoniqarsiz", "feedback": "qisqa rivojlantiruvchi feedback", "missing": ["yetishmagan tushunchalar"], "strengths": ["kuchli tomonlar"]}`;

export async function evaluateExplanation(params: {
  concept: string;
  reference: string;
  explanation: string;
}) {
  try {
    const raw = await callGemini(
      [
        { role: 'system', content: FEYNMAN_SYSTEM },
        {
          role: 'user',
          content: `Tushuncha: ${params.concept}\n\nTo'g'ri ta'rif:\n${params.reference}\n\nTalabaning tushuntirishi:\n${params.explanation}\n\nYuqoridagi sxema bo'yicha faqat JSON qaytar.`,
        },
      ],
      0.2,
    );

    const parsed = parseJSON(raw) as Record<string, unknown>;
    const score = Math.max(0, Math.min(10, Math.round(Number(parsed.score ?? 0)) || 0));
    const verdict = String(parsed.verdict ?? '').trim() || 'Qoniqarli';
    const feedback = String(parsed.feedback ?? '').trim() || 'Tushuntirishingiz qabul qilindi.';
    const missing = Array.isArray(parsed.missing) ? parsed.missing.map(String).slice(0, 6) : [];
    const strengths = Array.isArray(parsed.strengths) ? parsed.strengths.map(String).slice(0, 6) : [];
    return { score, verdict, feedback, missing, strengths, source: 'gemini' as const };
  } catch {
    return localEvaluate(params.reference, params.explanation);
  }
}

const tutorSystem = (topic: string, context: string) =>
  `Sen \u2014 o'zbek tilida darslik bo'yicha shaxsiy AI tyutorsan. Mavzu: "${topic}".
Foydalanuvchi savollarini ushbu mavzu kontekstida tushuntir, misol bilan, sodda til bilan, 3-6 jumlada.
Agar savol mavzudan tashqari bo'lsa, hurmat bilan mavzuga qaytar.

--- MAVZU KONTEKSTI ---
${context || '(kontekst kiritilmagan)'}`;

export async function askTutor(params: {
  topic: string;
  context: string;
  messages: { role: string; content: string }[];
}) {
  const messages = [
    { role: 'system', content: tutorSystem(params.topic, params.context) },
    ...params.messages.map((m) => ({ role: m.role, content: m.content })),
  ];
  const reply = (await callGemini(messages, 0.4)).trim();
  return { reply };
}

const adaptiveSystem = (count: number) =>
  `Sen \u2014 psixologiya bo'yicha tajribali o'qituvchisan. Talabaning zaif tomonlariga qarab ${count} ta ko'p variantli savol tuzasan.
Faqat JSON massiv qaytar. Har element: {"question": "...", "options": ["a","b","c","d"], "correct_index": 0-3, "explanation": "qisqa izoh"}.
Savollar mavzu kontekstidan kelib chiqsin, real amaliyot vaziyatlari bo'lsin.`;

export async function generateAdaptiveQuiz(params: {
  topic: string;
  context: string;
  weak_areas: string[];
  count: number;
}) {
  const userContent = `Mavzu: ${params.topic}

Talabaning zaif tomonlari:
${params.weak_areas.length ? params.weak_areas.map((w) => `- ${w}`).join('\n') : "(aniqlanmadi \u2014 umumiy bo'yicha savol tuz)"}

Mavzu konteksti:
${params.context || "(yo'q)"}

${params.count} ta savolni JSON massiv ko'rinishida qaytar.`;

  const raw = await callGemini(
    [
      { role: 'system', content: adaptiveSystem(params.count) },
      { role: 'user', content: userContent },
    ],
    0.6,
  );

  const parsed = parseJSON(raw);
  const arr = Array.isArray(parsed) ? parsed : Array.isArray((parsed as Record<string, unknown>)?.questions) ? (parsed as Record<string, unknown[]>).questions : [];

  const questions: { question: string; options: string[]; correct_index: number; explanation: string }[] = [];
  for (const item of arr.slice(0, params.count)) {
    if (!item || typeof item !== 'object') continue;
    const q = item as Record<string, unknown>;
    const options = Array.isArray(q.options) ? q.options.map(String).slice(0, 4) : [];
    if (options.length < 2) continue;
    let ci = Number(q.correct_index ?? 0);
    if (!Number.isFinite(ci)) ci = 0;
    ci = Math.max(0, Math.min(options.length - 1, Math.round(ci)));
    questions.push({
      question: String(q.question ?? '').trim() || 'Savol',
      options,
      correct_index: ci,
      explanation: String(q.explanation ?? '').trim(),
    });
  }

  if (!questions.length) throw new Error("Adaptiv savollar bo'sh keldi");
  return { questions };
}

// Local fallback evaluator
const STOP_WORDS = new Set([
  'uchun', 'lekin', 'shuning', 'bilan', 'haqida', 'kabi', 'agar',
  'yoki', 'ammo', 'shu', 'narsa', 'asosan', "ko'p",
]);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019`]/g, "'");
}

function tokenize(text: string): Set<string> {
  const words = normalize(text).match(/[a-z']+/g) ?? [];
  const set = new Set(words.filter((w) => w.length >= 4));
  STOP_WORDS.forEach((w) => set.delete(w));
  return set;
}

function localEvaluate(reference: string, explanation: string) {
  const refTokens = tokenize(reference);
  const expTokens = tokenize(explanation);

  const overlap = new Set<string>();
  refTokens.forEach((t) => {
    if (expTokens.has(t)) overlap.add(t);
  });

  const coverage = refTokens.size > 0 ? overlap.size / refTokens.size : 0;
  const wordCount = (explanation.match(/\S+/g) || []).length;

  let bonus = 0;
  if (wordCount >= 25) bonus = 1;
  if (wordCount >= 50) bonus = 2;

  let score = Math.round(8 * coverage + bonus);
  score = Math.max(0, Math.min(10, score));

  const missing = Array.from(refTokens)
    .filter((t) => !expTokens.has(t))
    .slice(0, 4);

  let verdict: string;
  let feedback: string;
  if (score >= 9) {
    verdict = "A'lo";
    feedback = "Tushuntirishingiz asosiy g'oyalarni o'z so'zlaringiz bilan to'liq qamradi.";
  } else if (score >= 7) {
    verdict = 'Yaxshi';
    feedback = "Asosiy nuqtalar bor \u2014 yetishmagan tushunchalarni ham qo'shing.";
  } else if (score >= 5) {
    verdict = 'Qoniqarli';
    feedback = "Yuzaki tushuntirish \u2014 chuqurroq bayon qiling va misol keltiring.";
  } else {
    verdict = 'Qoniqarsiz';
    feedback = "Asosiy g'oyalar yetishmayapti. Referensni qayta o'qing va o'z so'zingiz bilan yozing.";
  }

  const strengths: string[] = [];
  if (wordCount >= 30) strengths.push('Yetarli darajada batafsil bayon');
  if (coverage >= 0.5) strengths.push('Asosiy tushunchalarni qamradi');

  return { score, verdict, feedback, missing, strengths, source: 'local' as const };
}
